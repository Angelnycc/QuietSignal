import {
  sites,
  readHistory,
  historySize,
  type Site,
  type Cycle,
  type Outcome,
  type Result,
} from '../correlation/health'
import { timingSafeEqual } from 'node:crypto'

export type Store = { load: () => Promise<unknown>; save: (data: Cycle[]) => Promise<void> }
const limit = 850_000

// A normal HTTPS availability check. Redirects, response bodies, and HTTP
// headers never enter storage. Expected text is a smoke test, not an integrity proof.
export async function checkPage(site: Site, request: typeof fetch = fetch): Promise<Result> {
  const start = Date.now()
  const status = (state: Outcome, code = 0) => ({
    state,
    code,
    elapsedMs: Math.min(60000, Math.max(0, Date.now() - start)),
  })
  const signal = AbortSignal.timeout(6000)
  try {
    const url = sites[site]
    const res = await request(url, {
      method: 'GET',
      redirect: 'manual',
      credentials: 'omit',
      cache: 'no-store',
      signal,
    })
    const code = res.status
    if (code !== 200) {
      await res.body?.cancel()
      return status(code >= 300 && code < 400 ? 'redirect' : 'http', code)
    }
    if (
      !res.body ||
      !/^text\/html(?:;|$)/i.test(res.headers.get('content-type') || '') ||
      Number(res.headers.get('content-length')) > limit
    ) {
      await res.body?.cancel()
      return status('unexpected', code)
    }
    const reader = res.body.getReader()
    let bytes = 0,
      page = ''
    const decoder = new TextDecoder()
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytes += chunk.value.length
      if (bytes > limit) {
        await reader.cancel()
        return status('unexpected', code)
      }
      page += decoder.decode(chunk.value, { stream: true })
    }
    page += decoder.decode()
    const ok =
      page.includes('<title>QuietSignal') &&
      page.includes('id="dashboard"') &&
      page.includes('id="demo-proof"') &&
      page.includes('</html>')
    return status(ok ? 'ok' : 'unexpected', code)
  } catch {
    return status(signal.aborted ? 'timeout' : 'unreachable')
  }
}

export async function history(store: Store, now: number) {
  const raw = await store.load()
  return raw === null ? [] : readHistory(raw, now)
}
export async function collect(
  store: Store,
  via: Cycle['via'],
  now = Date.now(),
  request: typeof fetch = fetch
) {
  const prior = await history(store, now)
  const last = prior[0]
  // CRE ticks on 0/5/10. The independent backup checks two minutes later.
  if (last) {
    const gap = now - last.at
    if (
      (last.via === via && gap < 240_000) ||
      (last.via === 'authorized' && via === 'schedule' && gap < 390_000) ||
      (last.via === 'schedule' && via === 'authorized' && gap < 120_000)
    )
      return prior
  }
  const [main, mirror] = await Promise.all([
    checkPage('main', request),
    checkPage('mirror', request),
  ])
  const data = [{ at: now, via, main, mirror }, ...prior].slice(0, historySize)
  await store.save(readHistory(data, now))
  return data
}

export async function handleMonitor(req: Request, connect: () => Store, secret?: string) {
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Access-Control-Allow-Origin': 'https://angelnycc.github.io',
  }
  const respond = (status: number, value: unknown = null) =>
    new Response(JSON.stringify(value), { headers, status })
  if (new URL(req.url).search) return respond(400)
  if (req.method !== 'GET' && req.method !== 'POST') return respond(405)
  if (req.method === 'POST') {
    const auth = req.headers.get('authorization') || ''
    if (
      !secret ||
      !/^[A-Za-z0-9_-]{43,128}$/.test(secret) ||
      !/^Bearer [A-Za-z0-9_-]{43,128}$/.test(auth) ||
      auth.length !== secret.length + 7 ||
      !timingSafeEqual(Buffer.from(auth.slice(7)), Buffer.from(secret))
    )
      return respond(403)
    if ((await req.body?.getReader().read())?.value?.length) return respond(400)
  }
  try {
    const store = connect()
    return respond(
      200,
      req.method === 'GET' ? await history(store, Date.now()) : await collect(store, 'authorized')
    )
  } catch {
    return respond(503)
  }
}
