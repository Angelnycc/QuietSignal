import { test, expect } from 'bun:test'
import { publicSource, readProjection } from '../intelligence/catalog'
import { readFeedInfo } from '../intelligence/feed-info'
import { cveSourceUrl, deltaSource, publicJson, epssSource } from '../intelligence/fetch-public'
import { refreshFeeds, serveFeed, type FeedStore } from '../intelligence/feeds'
import data from '../intelligence/snapshot.json'

const base = readProjection(data)
const release = Date.parse(base.released)
const now = release + 600000
const url = 'https://quietsignal.netlify.app/.netlify/functions/kev-catalog'
const id = 'CVE-2026-1234567890'
const extra = [id, 'Example', 'Browser', base.released.slice(0, 10)] as const
const tag = '"' + 'ab'.repeat(32) + '"'

function raw(add = false) {
  const list = add ? [extra, ...base.rows] : base.rows
  return {
    catalogVersion: base.version + (add ? '.1' : ''),
    dateReleased: add ? new Date(release + 300000).toISOString() : base.released,
    count: list.length,
    vulnerabilities: list.map(([cveID, vendorProject, product, dateAdded]) => ({
      cveID,
      vendorProject,
      product,
      dateAdded,
      notes: 'private',
    })),
  }
}
function fixture() {
  let value: Parameters<FeedStore['save']>[0] | null = null
  const store: FeedStore = {
    load: async () => value,
    save: async (next) => {
      value = next
    },
  }
  const calls: string[] = []
  const settings = {
    kev: 200,
    delta: 200,
    record: 200,
    add: false,
    updated: false,
    score: '0.456789',
  }
  const request = (async (u: string, opts: RequestInit) => {
    calls.push(u)
    expect(opts.credentials).toBe('omit')
    expect(opts.referrerPolicy).toBe('no-referrer')
    expect(opts.redirect).toBe('error')
    expect(opts.signal).toBeTruthy()
    if (u.startsWith(epssSource)) {
      return Response.json({
        status: 'OK',
        total: 1,
        data: [{ cve: base.rows[0]![0], date: base.released.slice(0, 10), epss: settings.score }],
      })
    }
    if (u === publicSource) {
      if (settings.kev === 304) {
        expect(new Headers(opts.headers).get('if-none-match')).toBe(tag)
        return new Response(null, { status: 304 })
      }
      return Response.json(raw(settings.add), { status: settings.kev, headers: { ETag: tag } })
    }
    if (u === deltaSource)
      return Response.json(
        {
          fetchTime: new Date(now).toISOString(),
          new: settings.updated ? [] : [{ cveId: id, githubLink: 'https://private.example/logs' }],
          updated: settings.updated ? [{ cveId: id }] : [],
        },
        { status: settings.delta }
      )
    const cveId = u.split('/').pop()!.replace('.json', '')
    return Response.json(
      {
        cveMetadata: { state: 'PUBLISHED', cveId, datePublished: new Date(release).toISOString() },
        containers: {
          cna: { affected: [{ vendor: 'Example', product: 'Browser' }], title: 'private' },
        },
      },
      { status: settings.record }
    )
  }) as unknown as typeof fetch
  return { store, request, calls, settings, current: () => value! }
}
test('scheduled sampling uses only fixed sources, omits narrative and distinguishes two timelines', async () => {
  const f = fixture()
  await refreshFeeds(f.store, now, f.request)
  const first = f.current()
  expect(f.calls).toHaveLength(7)
  expect(f.calls).toContain(cveSourceUrl(id))
  expect(
    f.calls.every(
      (call) => call.startsWith('https://raw.githubusercontent.com/') || call.startsWith(epssSource)
    )
  ).toBe(true)
  expect(first.info.disclosures).toEqual([
    { id, vendor: 'Example', product: 'Browser', published: new Date(release).toISOString() },
  ])
  expect(Object.keys(first.info.published)).toHaveLength(3)
  expect(first.info.checkedAt).toBe(now)
  expect(first.info.disclosuresCheckedAt).toBe(now)
  await refreshFeeds(f.store, now + 3000, f.request)
  expect(f.calls).toHaveLength(7)
  const read = await serveFeed(new Request(url), () => f.store, now, f.request)
  expect(read.status).toBe(200)
  expect(f.calls).toHaveLength(7)
  const out = await read.text()
  expect(out).not.toContain('private')
  expect(out).not.toContain('deltaAt')
  expect(out).not.toContain('tag"')
  expect(readFeedInfo(JSON.parse(out), base, now)).toEqual(first.info)
  f.settings.add = true
  await refreshFeeds(f.store, now + 120000, f.request)
  const next = f.current()
  expect(next.info.firstSeen[id]).toBe(now + 120000)
  expect(next.info.published[id]).toBe(new Date(release).toISOString())
  expect(next.info.firstSeen[base.rows[0]![0]]).toBe(now)
  expect(next.info.disclosures).toEqual([])
  f.settings.add = false
  f.settings.delta = 503
  await refreshFeeds(f.store, now + 240000, f.request)
  expect(f.current()).toEqual(next)
})
test('304 confirmation, partial source failure, delayed checks and outages preserve accurate freshness', async () => {
  const f = fixture()
  await refreshFeeds(f.store, now, f.request)
  f.settings.kev = 304
  f.settings.delta = 503
  await refreshFeeds(f.store, now + 120000, f.request)
  expect(f.current().info.checkedAt).toBe(now + 120000)
  expect(f.current().info.disclosuresCheckedAt).toBe(now)
  f.settings.kev = 503
  f.settings.delta = 200
  f.settings.updated = true
  await refreshFeeds(f.store, now + 240000, f.request)
  expect(f.current().info.checkedAt).toBe(now + 120000)
  expect(f.current().info.disclosuresCheckedAt).toBe(now + 240000)
  expect(f.current().info.disclosures).toEqual([])
  const read = async () => {
    const res = await serveFeed(new Request(url), () => f.store, now + 600000, f.request)
    return readFeedInfo(await res.json(), base, now + 600000)!
  }
  expect((await read()).checkedAt).toBe(now + 120000)
  f.settings.kev = 200
  expect((await read()).checkedAt).toBe(now + 600000)
  expect(f.current().info.checkedAt).toBe(now + 120000)
})
test('unavailable or malformed sources cannot fabricate successful updates', async () => {
  const f = fixture()
  f.settings.kev = 503
  f.settings.record = 503
  await expect(refreshFeeds(f.store, now, f.request)).rejects.toThrow()
  expect((await serveFeed(new Request(url), () => f.store, now, f.request)).status).toBe(503)
  f.settings.kev = 200
  await refreshFeeds(f.store, now, f.request)
  const info = f.current().info
  expect(info.disclosuresCheckedAt).toBeNull()
  expect(readFeedInfo(base, base, now)).toBeUndefined()
  for (const invalid of [
    { checkedAt: now + 600000 },
    { firstSeen: { [base.rows[0]![0]]: now + 100 } },
    { published: { [base.rows[0]![0]]: 'bad' } },
    { disclosures: [{ id: 'bad' }] },
  ]) {
    expect(() => readFeedInfo({ info: { ...info, ...invalid } }, base, now)).toThrow()
  }
  expect(() => cveSourceUrl('../elsewhere')).toThrow()
  expect(cveSourceUrl('CVE-2026-0123')).toEndWith('/2026/0xxx/CVE-2026-0123.json')
  const huge = (async () => new Response('x'.repeat(524289))) as unknown as typeof fetch
  await expect(publicJson('record', huge, AbortSignal.timeout(1000), id)).rejects.toThrow(
    'too large'
  )
})
test('public requests cannot choose a supplier endpoint or trigger a write', async () => {
  const deny = () => {
    throw Error('unreachable')
  }
  for (const req of [new Request(url + '?vendor=x'), new Request(url, { method: 'POST' })])
    expect((await serveFeed(req, deny, now, deny as unknown as typeof fetch)).status).toBe(400)
  const f = fixture()
  const res = await serveFeed(new Request(url), () => f.store, now, f.request)
  expect(f.calls).toEqual([publicSource])
  expect(f.current()).toBeNull()
  expect(readFeedInfo(await res.json(), base, now)?.firstSeen).toEqual({})
})

test('FIRST daily public batch is constrained, advisory only, and retains dated scores on failure', async () => {
  const f = fixture()
  await refreshFeeds(f.store, now, f.request)
  const key = base.rows[0]![0]
  const data = f.current().info.epss?.[key]
  expect(data).toEqual({ score: 0.456789, date: base.released.slice(0, 10) })
  expect(f.calls.find((url) => url.startsWith(epssSource))).toBe(
    epssSource + [...base.rows.slice(0, 30).map((row) => row[0]), id].join(',')
  )
  await refreshFeeds(f.store, now + 600000, f.request)
  expect(f.calls.filter((url) => url.startsWith(epssSource))).toHaveLength(1)
  f.settings.score = '1.4'
  await refreshFeeds(f.store, now + 86400000, f.request)
  expect(f.current().info.checkedAt).toBe(now + 86400000)
  expect(f.current().info.epss?.[key]).toEqual(data)
  expect(f.calls.filter((url) => url.startsWith(epssSource))).toHaveLength(2)
  await expect(
    publicJson('epss', f.request, AbortSignal.timeout(1000), id + '&other=true')
  ).rejects.toThrow()
  await expect(
    publicJson('epss', f.request, AbortSignal.timeout(1000), Array(61).fill(id).join(','))
  ).rejects.toThrow()
})

test('an unavailable EPSS source cannot suppress catalog updates or trigger a retry loop', async () => {
  const f = fixture()
  let called = 0
  const outage = (async (url: string, opts: RequestInit) => {
    if (url.startsWith(epssSource)) {
      called++
      throw Error('Offline')
    }
    return f.request(url, opts)
  }) as unknown as typeof fetch
  await refreshFeeds(f.store, now, outage)
  expect(f.current().info.epss).toEqual({})
  expect(f.current().info.disclosures[0]?.id).toBe(id)
  f.settings.add = true
  await refreshFeeds(f.store, now + 4 * 3600000, outage)
  expect(f.current().info.firstSeen[id]).toBe(now + 4 * 3600000)
  expect(called).toBe(1)
  await refreshFeeds(f.store, now + 86400000, outage)
  expect(called).toBe(2)
})

test('stale disclosures and forecasts disappear even if every remote source is down', async () => {
  const f = fixture()
  await refreshFeeds(f.store, now, f.request)
  const stored = f.current()
  f.settings.kev = 503
  const at = now + 2 * 86400000
  const res = await serveFeed(new Request(url), () => f.store, at, f.request)
  const info = readFeedInfo(await res.json(), base, at)!
  expect(info.checkedAt).toEqual(now)
  expect(info.disclosuresCheckedAt).toEqual(now)
  expect(info.disclosures).toEqual([])
  expect(info.epss).toEqual({})
  expect(stored.info.disclosures[0]?.id).toBe(id)
})

test('only current in-scope estimates reach the browser, without unsupported fields', async () => {
  const f = fixture()
  await refreshFeeds(f.store, now, f.request)
  const fresh = { score: 0, date: new Date(now).toISOString().slice(0, 10) }
  const out = {
    ...f.current().info,
    epss: {
      [id]: { ...fresh, url: 'https://outside.example' },
      [base.rows[0]![0]]: { ...fresh, score: 2 },
      [base.rows[1]![0]]: { ...fresh, date: '9999-01-01' },
      [base.rows[2]![0]]: { ...fresh, date: 'bad' },
      [base.rows[30]![0]]: fresh,
      'CVE-2026-1234567891': fresh,
    },
  }
  expect(readFeedInfo({ info: out }, base, now)!.epss).toEqual({ [id]: fresh })
})
