import { test, expect } from 'bun:test'
import { handleMonitor, checkPage, collect, type Store } from '../intelligence/monitor'
import { assessment, readHistory, sites, statusUrl, type Cycle } from '../correlation/health'
const page =
  '<title>QuietSignal</title><article id="dashboard"></article><script id="demo-proof"></script></html><script async></script>'
function mock(body = page, code = 200, headers = { 'Content-Type': 'text/html; charset=UTF-8' }) {
  const calls: string[] = []
  const request = (async (url: string, options: RequestInit) => {
    calls.push(url)
    if (options.redirect !== 'manual' || options.credentials !== 'omit' || !options.signal)
      throw Error()
    return new Response(body, { status: code, headers })
  }) as unknown as typeof fetch
  return { request, calls }
}
function memory() {
  let value: Cycle[] | null = null
  const store: Store = {
    load: async () => value,
    save: async (rows) => {
      value = rows
    },
  }
  return store
}
const now = 1800000000000
test('only the two project pages are requested and bodies stay out of history', async () => {
  const m = mock()
  const history = await collect(memory(), 'schedule', now, m.request)
  expect(m.calls).toEqual([sites.main, sites.mirror])
  expect(assessment(history, 'main', now)).toBe('healthy')
  expect(JSON.stringify(history)).not.toContain('dashboard')
  expect(assessment(history, 'main', now + 600000)).toBe('stale')
  expect(assessment([], 'mirror', now)).toBe('waiting')
  expect(() => readHistory([{ ...history[0], raw: 'bad' }], now)).toThrow()
  expect(() => readHistory([{ ...history[0], at: now + 31000 }], now)).toThrow()
  expect(() => readHistory([...history, ...history], now)).toThrow()
})
test('HTTP errors, redirects, partial responses and missing markers are distinct', async () => {
  for (const [body, code, state] of [
    ['', 302, 'redirect'],
    [page, 500, 'http'],
    ['maintenance', 200, 'unexpected'],
    [page + 'x'.repeat(860000), 200, 'unexpected'],
  ] as const) {
    const m = mock(body, code)
    expect((await checkPage('mirror', m.request)).state).toBe(state)
    expect(m.calls).toEqual([sites.mirror])
  }
  expect(
    (await checkPage('main', mock(page, 200, { 'Content-Type': 'text/plain' }).request)).state
  ).toBe('unexpected')
  expect(
    (
      await checkPage('main', (async () => {
        throw Error('private')
      }) as unknown as typeof fetch)
    ).state
  ).toBe('unreachable')
})
test('monitor distinguishes a one-off failure, a persistent issue, gaps and recovery', async () => {
  const store = memory()
  const bad = mock('', 503),
    good = mock()
  let log = await collect(store, 'schedule', now, bad.request)
  expect(assessment(log, 'main', now)).toBe('review')
  log = await collect(store, 'schedule', now + 300000, bad.request)
  expect(assessment(log, 'main', now + 300000)).toBe('repeated')
  log = await collect(store, 'schedule', now + 1200000, bad.request)
  expect(assessment(log, 'main', now + 1200000)).toBe('review')
  for (let i = 5; i < 35; i++)
    log = await collect(store, 'schedule', now + i * 300000, good.request)
  expect(log).toHaveLength(24)
  expect(assessment(log, 'main', now + 34 * 300000)).toBe('healthy')
})
test('an authenticated scheduler takes priority and the backup resumes after a missed tick', async () => {
  const store = memory()
  const m = mock()
  await collect(store, 'authorized', now, m.request)
  await collect(store, 'authorized', now + 100, m.request)
  await collect(store, 'schedule', now + 120000, m.request)
  expect(m.calls).toHaveLength(2)
  const rows = await collect(store, 'schedule', now + 420000, m.request)
  expect(rows[0]?.via).toBe('schedule')
  expect(m.calls).toHaveLength(4)
  expect((await collect(store, 'authorized', now + 600000, m.request))[0]?.via).toBe('authorized')
})
test('public reads cannot initiate checks or inject a target or any stored fields', async () => {
  const token = 'x'.repeat(45)
  const deny = () => {
    throw Error('store must not be opened')
  }
  for (const [method, authorization, code, query] of [
    ['GET', '', 400, '?url=elsewhere'],
    ['PUT', '', 405, ''],
    ['POST', '', 403, ''],
    ['POST', 'Bearer ' + token.slice(1) + 'z', 403, ''],
  ] as const) {
    const res = await handleMonitor(
      new Request(statusUrl + query, { method, headers: { authorization } }),
      deny,
      token
    )
    expect(res.status).toBe(code)
  }
  expect(
    (
      await handleMonitor(
        new Request(statusUrl, {
          method: 'POST',
          headers: { authorization: 'Bearer ' + token },
          body: 'anything',
        }),
        deny,
        token
      )
    ).status
  ).toBe(400)
  expect((await handleMonitor(new Request(statusUrl, { method: 'POST' }), deny)).status).toBe(403)
  const store = memory()
  expect(await (await handleMonitor(new Request(statusUrl), () => store)).json()).toEqual([])
  const snapshot = await collect(store, 'authorized', Date.now(), mock().request)
  const r = await handleMonitor(
    new Request(statusUrl, { method: 'POST', headers: { authorization: 'Bearer ' + token } }),
    () => store,
    token
  )
  expect(await r.json()).toEqual(snapshot)
  const blocked = await handleMonitor(new Request(statusUrl), () => ({
    ...store,
    load: async () => [{ raw: 'private' }],
  }))
  expect(blocked.status).toBe(503)
  expect(await blocked.text()).not.toContain('private')
})
