import { catalog, cvePattern, publication, readProjection, type Catalog } from './catalog'
import {
  asForecast,
  forecastTargets,
  type Forecasts,
  displayLabel,
  publicTime,
  readFeedInfo,
  type FeedInfo,
  type Disclosure,
} from './feed-info'
import { publicJson, readTag } from './fetch-public'
import baseline from './snapshot.json'

// The only writer is the Netlify scheduled function. Persist one internally
// consistent snapshot. No organization input, user query or external URL is stored.
export interface FeedStore {
  load(): Promise<unknown>
  save(snapshot: FeedSnapshot): Promise<void>
}
interface FeedSnapshot extends Catalog {
  info: FeedInfo
  tag: string
  deltaAt: number
  nextScoresAt: number
}
const floor = readProjection(baseline)
const day = 86400000

function readSaved(raw: unknown, now: number): FeedSnapshot {
  const feed = readProjection(raw)
  publication(floor, feed, now)
  const info = readFeedInfo(raw, feed, now)
  const { tag, deltaAt } = raw as FeedSnapshot
  if (!info || !Number.isSafeInteger(deltaAt) || deltaAt < 0 || deltaAt > now + 300000)
    throw Error('Invalid stored feed')
  const nextScoresAt = (raw as FeedSnapshot).nextScoresAt ?? 0
  if (!Number.isSafeInteger(nextScoresAt) || nextScoresAt < 0 || nextScoresAt > now + day + 300000)
    throw Error('Invalid schedule')
  return { ...feed, info, tag: readTag(tag), deltaAt, nextScoresAt }
}

function unchangedOrNew(current: Catalog, next: Catalog, now: number) {
  // Do not compare optional metadata or internal tags to an upstream edition.
  publication(
    { version: current.version, released: current.released, rows: current.rows },
    next,
    now
  )
  return next
}

async function checkCatalog(
  old: FeedSnapshot | null,
  now: number,
  request: typeof fetch,
  signal: AbortSignal
) {
  const result = await publicJson('catalog', request, signal, '', old?.tag)
  if (result.body === undefined && old)
    return { version: old.version, released: old.released, rows: old.rows, tag: old.tag }
  const next = catalog(result.body)
  return { ...unchangedOrNew(old ?? floor, next, now), tag: result.tag }
}

interface Delta {
  fetchTime: string
  new: { cveId: string }[]
  updated: { cveId: string }[]
}
async function latestDelta(now: number, prior: number, request: typeof fetch, signal: AbortSignal) {
  const raw = (await publicJson('delta', request, signal)).body as Delta
  const stamp = Date.parse(publicTime(raw.fetchTime, now))
  if (stamp < prior || stamp < now - day) throw Error('Stale delta')
  const ids = (records: Delta['new']) => {
    if (!Array.isArray(records) || records.length > 5000) throw Error('Invalid delta')
    return records.map(({ cveId }) => {
      if (typeof cveId !== 'string' || !cvePattern.test(cveId)) throw Error('Invalid delta entry')
      return cveId
    })
  }
  return { stamp, added: ids(raw.new), revised: new Set(ids(raw.updated)) }
}

async function readRecord(id: string, now: number, request: typeof fetch, signal: AbortSignal) {
  const raw = (await publicJson('record', request, signal, id)).body as {
    cveMetadata: { cveId: string; state: string; datePublished: string }
    containers: { cna: { affected: { vendor: string; product: string }[] } }
  }
  const meta = raw.cveMetadata
  if (meta.cveId !== id || meta.state !== 'PUBLISHED') throw Error('Unavailable CVE')
  const published = publicTime(meta.datePublished, now)
  const affected = raw.containers?.cna?.affected
  const item = Array.isArray(affected) ? affected[0] : undefined
  return {
    id,
    published,
    vendor: displayLabel(item?.vendor ?? 'Unspecified'),
    product: displayLabel(item?.product ?? 'Unspecified'),
  }
}

// One small daily batch from public data only. Never score an uploaded
// inventory or a user-selected watchlist. Failed batches wait for the next day.
async function scores(
  ids: string[],
  prior: FeedSnapshot | null,
  now: number,
  request: typeof fetch,
  signal: AbortSignal
) {
  const epss: Forecasts = {}
  for (const id of ids) {
    const entry = prior?.info.epss?.[id]
    if (entry) epss[id] = entry
  }
  if (prior && prior.nextScoresAt > now) return { epss, nextScoresAt: prior.nextScoresAt }
  const retry = { epss, nextScoresAt: now + day }
  try {
    const stop = AbortSignal.any([signal, AbortSignal.timeout(2500)])
    const result = (await publicJson('epss', request, stop, ids.join(','))).body as {
      status: string
      total: number
      data: Array<{ cve: string; epss: string; date: string }>
    }
    if (
      result.status !== 'OK' ||
      !Array.isArray(result.data) ||
      result.total !== result.data.length ||
      !result.total ||
      result.total > ids.length
    )
      return retry
    const updates: Forecasts = {}
    for (const row of result.data) {
      if (
        !ids.includes(row.cve) ||
        updates[row.cve] ||
        typeof row.epss !== 'string' ||
        !/^(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(row.epss)
      )
        return retry
      const value = asForecast(Number(row.epss), row.date, now)
      const old = epss[row.cve]
      if (old && (value.date < old.date || (value.date === old.date && value.score !== old.score)))
        return retry
      updates[row.cve] = value
    }
    return { epss: { ...epss, ...updates }, nextScoresAt: now + day }
  } catch {
    return retry
  }
}

export async function refreshFeeds(
  store: FeedStore,
  now = Date.now(),
  request: typeof fetch = fetch
) {
  const start = await store.load()
  const prior = start === null ? null : readSaved(start, now)
  if (prior && prior.info.checkedAt >= now - 60000) return
  const signal = AbortSignal.timeout(13000)
  const [kev, delta] = await Promise.all([
    checkCatalog(prior, now, request, signal).catch(() => null),
    latestDelta(now, prior?.deltaAt ?? 0, request, signal).catch(() => null),
  ])
  const feed = kev ?? prior
  if (!feed) throw Error('No validated KEV edition')
  if (!kev && !delta) return
  const checkedAt = kev ? now : prior!.info.checkedAt
  const firstSeen: Record<string, number> = {}
  const published: Record<string, string> = {}
  const recent = new Map<string, Disclosure>()
  const listed = new Set(feed.rows.map((row) => row[0]))
  for (const item of prior?.info.disclosures ?? []) {
    if (listed.has(item.id)) published[item.id] = item.published
    else if (Date.parse(item.published) >= now - day && !delta?.revised.has(item.id))
      recent.set(item.id, item)
  }
  for (const id of listed) {
    firstSeen[id] = prior?.info.firstSeen[id] ?? checkedAt
    if (prior?.info.published[id]) published[id] = prior.info.published[id]
  }
  // A bounded sample of newly published records. Never follow links within a
  // delta file. Revisions are dropped until their current status is checked.
  const pending = [...new Set(delta?.added ?? [])]
    .filter((id) => !recent.has(id) && !listed.has(id))
    .slice(0, 6)
  const missingDates = feed.rows
    .slice(0, 30)
    .map((row) => row[0])
    .filter((id) => !published[id])
  // Cycle through missing records to avoid blocking all updates on a missing one.
  const startAt = (Math.floor(now / 120000) * 3) % Math.max(1, missingDates.length)
  const dates = [...missingDates.slice(startAt), ...missingDates.slice(0, startAt)].slice(0, 3)
  let accepted = 0
  await Promise.all(
    [...pending, ...dates].map(async (id) => {
      const info = await readRecord(id, now, request, signal).catch(() => null)
      if (!info) return
      if (listed.has(id)) published[id] = info.published
      else {
        accepted++
        if (Date.parse(info.published) >= now - day) recent.set(id, info)
      }
    })
  )
  const disclosures = [...recent.values()]
    .sort((a, b) => Date.parse(b.published) - Date.parse(a.published) || a.id.localeCompare(b.id))
    .slice(0, 30)
  const disclosuresCheckedAt =
    delta && (!pending.length || accepted) ? now : (prior?.info.disclosuresCheckedAt ?? null)
  const { epss, nextScoresAt } = await scores(
    forecastTargets(feed, disclosures),
    prior,
    now,
    request,
    signal
  )
  const next = {
    nextScoresAt,
    version: feed.version,
    released: feed.released,
    rows: feed.rows,
    tag: feed.tag,
    deltaAt: delta?.stamp ?? prior?.deltaAt ?? 0,
    info: { checkedAt, firstSeen, published, disclosures, disclosuresCheckedAt, epss },
  }
  const snapshot = readSaved(next, now)
  await store.save(snapshot)
}

export async function serveFeed(
  req: Request,
  connect: () => FeedStore,
  now = Date.now(),
  request: typeof fetch = fetch
) {
  const headers = {
    'Access-Control-Allow-Origin': 'https://angelnycc.github.io',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  }
  if (req.method !== 'GET' || new URL(req.url).search || req.body)
    return new Response(null, { status: 400, headers })
  let saved: FeedSnapshot | null = null
  try {
    const raw = await connect().load()
    if (raw !== null) saved = readSaved(raw, now)
  } catch {
    // The production scheduler may be unavailable in previews or after an outage.
  }
  let current: (Catalog & { info: FeedInfo }) | null = saved
  if (!saved || now - saved.info.checkedAt > 360000) {
    // Read-only fallback. Never let visitor requests update the stored timeline.
    try {
      const next = await checkCatalog(saved, now, request, AbortSignal.timeout(8500))
      const firstSeen: Record<string, number> = {}
      const published: Record<string, string> = {}
      const ids = new Set(next.rows.map((row) => row[0]))
      for (const id of ids) {
        if (saved?.info.firstSeen[id]) firstSeen[id] = saved.info.firstSeen[id]
        if (saved?.info.published[id]) published[id] = saved.info.published[id]
      }
      const disclosures = saved?.info.disclosures.filter((d) => !ids.has(d.id)) ?? []
      const included = new Set(forecastTargets(next, disclosures))
      current = {
        ...next,
        info: {
          checkedAt: now,
          epss: Object.fromEntries(
            Object.entries(saved?.info.epss ?? {}).filter(([id]) => included.has(id))
          ),
          firstSeen,
          published,
          disclosuresCheckedAt: saved?.info.disclosuresCheckedAt ?? null,
          disclosures,
        },
      }
    } catch {
      // Return the last successful observation with its original time, never fabricate freshness.
    }
  }
  if (!current) return new Response(null, { status: 503, headers })
  const { version, released, rows, info } = current
  return Response.json(
    { version, released, rows, info },
    {
      headers: { ...headers, 'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=30' },
    }
  )
}
