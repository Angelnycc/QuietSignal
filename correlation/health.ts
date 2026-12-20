// Only these public, first-party pages may be contacted. No visitor input.
export const sites = {
  main: 'https://quietsignal.netlify.app/',
  mirror: 'https://angelnycc.github.io/QuietSignal/',
} as const
export type Site = keyof typeof sites
const outcomes = ['ok', 'redirect', 'http', 'unexpected', 'timeout', 'unreachable'] as const
export type Outcome = (typeof outcomes)[number]
export type Result = { state: Outcome; code: number; elapsedMs: number }
export type Cycle = { at: number; via: 'schedule' | 'authorized'; main: Result; mirror: Result }
export const historySize = 24
export const staleAfter = 10 * 60_000
export const statusUrl = 'https://quietsignal.netlify.app/.netlify/functions/monitor-status'
function record(x: unknown, keys: string): x is Record<string, unknown> {
  return (
    !!x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).sort().join(',') === keys
  )
}
const natural = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
function result(x: unknown): x is Result {
  if (
    !record(x, 'code,elapsedMs,state') ||
    !natural(x.code) ||
    !natural(x.elapsedMs) ||
    x.elapsedMs > 60000 ||
    !outcomes.some((state) => state === x.state)
  )
    return false
  if (x.state === 'timeout' || x.state === 'unreachable') return x.code === 0
  if (x.state === 'ok' || x.state === 'unexpected') return x.code === 200
  if (x.state === 'redirect') return x.code >= 300 && x.code < 400
  return x.code >= 100 && x.code < 600 && x.code !== 200 && (x.code < 300 || x.code >= 400)
}
export function readHistory(input: unknown, now: number): Cycle[] {
  if (!Array.isArray(input) || input.length > historySize || !natural(now))
    throw Error('Invalid monitor history')
  let prev = now + 30_001
  for (const row of input) {
    if (
      !record(row, 'at,main,mirror,via') ||
      !natural(row.at) ||
      row.at >= prev ||
      !['schedule', 'authorized'].some((v) => v === row.via) ||
      !result(row.main) ||
      !result(row.mirror)
    )
      throw Error('Invalid monitor cycle')
    prev = row.at
  }
  return input as Cycle[]
}
export function assessment(history: Cycle[], site: Site, now: number) {
  const latest = history[0],
    earlier = history[1]
  if (!latest) return 'waiting'
  if (now - latest.at >= staleAfter) return 'stale'
  if (latest[site].state === 'ok') return 'healthy'
  return earlier && earlier[site].state !== 'ok' && latest.at - earlier.at < staleAfter
    ? 'repeated'
    : 'review'
}
