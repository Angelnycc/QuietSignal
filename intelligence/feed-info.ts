import { cvePattern, type Catalog } from './catalog'

export interface Disclosure {
  id: string
  vendor: string
  product: string
  published: string
}
export type Forecasts = Record<string, { score: number; date: string }>
const day = 86_400_000

export function forecastTargets(feed: Catalog, disclosures: Disclosure[]) {
  return [...feed.rows.slice(0, 30).map(([id]) => id), ...disclosures.map((d) => d.id)]
}
export interface FeedInfo {
  epss?: Forecasts
  checkedAt: number
  firstSeen: Record<string, number>
  published: Record<string, string>
  disclosuresCheckedAt: number | null
  disclosures: Disclosure[]
}

export function publicTime(value: unknown, upper: number) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value.slice(0, 10) ||
    Date.parse(value) > upper + 300000
  )
    throw Error('Invalid source time')
  return value
}

export function asForecast(score: unknown, date: unknown, now: number) {
  if (
    typeof score !== 'number' ||
    !Number.isFinite(score) ||
    score < 0 ||
    score > 1 ||
    typeof date !== 'string' ||
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    new Date(date).toISOString().slice(0, 10) !== date ||
    Date.parse(date) > now + 300000
  )
    throw Error('Invalid EPSS estimate')
  return { score, date }
}

function clock(value: unknown, upper: number) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0 || value > upper)
    throw Error('Invalid check time')
  return value
}

export function displayLabel(value: unknown) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > 256 ||
    /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/u.test(value)
  )
    throw Error('Invalid product label')
  return value.trim()
}

// Keep the legacy four-column catalog usable, even without optional metadata.
// Reconstruct each record so untrusted extra fields never reach agents or clients.
export function readFeedInfo(raw: unknown, feed: Catalog, now = Date.now()): FeedInfo | undefined {
  const info = (raw as { info?: FeedInfo } | null)?.info
  if (info === undefined) return undefined
  const checkedAt = clock(info.checkedAt, now + 300000)
  const disclosuresCheckedAt =
    info.disclosuresCheckedAt === null ? null : clock(info.disclosuresCheckedAt, now + 300000)
  if (
    Date.parse(feed.released) > checkedAt + 300000 ||
    !Array.isArray(info.disclosures) ||
    info.disclosures.length > 30 ||
    (disclosuresCheckedAt === null && info.disclosures.length)
  )
    throw Error('Invalid feed metadata')
  const firstSeen: Record<string, number> = {}
  const published: Record<string, string> = {}
  const ids = new Set<string>()
  for (const [id] of feed.rows) {
    ids.add(id)
    if (info.firstSeen[id] !== undefined) firstSeen[id] = clock(info.firstSeen[id], checkedAt)
    if (info.published[id] !== undefined)
      published[id] = publicTime(info.published[id], Math.max(checkedAt, disclosuresCheckedAt ?? 0))
  }
  const disclosures = info.disclosures
    .map(({ id, vendor, product, published }) => {
      if (typeof id !== 'string' || !cvePattern.test(id) || ids.has(id))
        throw Error('Invalid disclosure identifier')
      ids.add(id)
      return {
        id,
        vendor: displayLabel(vendor),
        product: displayLabel(product),
        published: publicTime(published, disclosuresCheckedAt!),
      }
    })
    .filter((item) => Date.parse(item.published) >= now - day)
  // Never expose expired forecasts, including during a storage or source outage.
  // Invalid supplementary data must not disable the two primary feeds.
  const epss: Forecasts = {}
  if (info.epss)
    for (const id of forecastTargets(feed, disclosures)) {
      const value = info.epss[id]
      if (!value) continue
      try {
        const safe = asForecast(value.score, value.date, now)
        if (Date.parse(safe.date) + 2 * day > now) epss[id] = safe
      } catch {
        continue
      }
    }
  return { checkedAt, firstSeen, published, disclosuresCheckedAt, disclosures, epss }
}
