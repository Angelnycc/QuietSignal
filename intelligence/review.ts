// A review asks one question of a known number of slots. No device names or
// inventory are required. No external service or privileged browser API.
export type App = 'chrome' | 'edge'
export const product = { chrome: 'Google Chrome', edge: 'Microsoft Edge' } as const
export const day = 86400
export const nowSec = () => Math.floor(Date.now() / 1000)
export type Outcome = 'meets' | 'below' | 'unknown'
export type State = Outcome | 'missing' | 'stale'
export type Evidence = { at: number; outcome: Outcome; reply?: string; origin?: string }
export type Slot = { nonce: string; issued: number; record?: Evidence }
export type Review = {
  format: 'quietsignal.review.1'
  app: App
  min: string
  label: string
  demo: boolean
  previous?: { at: number; meets: number }
  slots: Slot[]
}
const version = /^(0|[1-9][0-9]{0,5})(\.(0|[1-9][0-9]{0,5})){3}$/
export function valid(v: string) {
  return typeof v === 'string' && version.test(v)
}
export function compare(a: string, b: string): Outcome {
  if (!valid(a) || !valid(b)) return 'unknown'
  const v = a.split('.').map(Number),
    m = b.split('.').map(Number)
  for (let i = 0; i < 4; i++) {
    if (v[i] < m[i]) return 'below'
    if (v[i] > m[i]) return 'meets'
  }
  return 'meets'
}
const hex = (data: Uint8Array) => Array.from(data, (b) => b.toString(16).padStart(2, '0')).join('')
export const fresh = (issued = nowSec()): Slot => ({
  nonce: hex(crypto.getRandomValues(new Uint8Array(16))),
  issued,
})
export function create(app: App, min: string, count: number, label: string, t = nowSec()): Review {
  if ((app !== 'chrome' && app !== 'edge') || !valid(min))
    throw Error('Use four numbers separated by dots for the minimum version.')
  if (!Number.isInteger(count) || count < 1 || count > 250)
    throw Error('Choose 1 to 250 computers.')
  if (
    typeof label !== 'string' ||
    label.length > 44 ||
    /[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/u.test(label)
  )
    throw Error('Use a short label without control characters.')
  return {
    format: 'quietsignal.review.1',
    app,
    min,
    label: label.trim() || 'Private review',
    demo: false,
    slots: Array.from({ length: count }, () => fresh(t)),
  }
}
export function example(t = nowSec()) {
  const review = create('chrome', '150.0.8100.42', 12, 'Harbor Studio', t)
  review.demo = true
  review.previous = { at: t - 14400, meets: 4 }
  const rows = [
    'meets',
    'below',
    'meets',
    'unknown',
    'meets',
    'meets',
    'below',
    'stale',
    'meets',
    'meets',
    'missing',
    'meets',
  ] as const
  rows.forEach((outcome, i) => {
    if (outcome === 'missing') return
    review.slots[i].record = {
      at: outcome === 'stale' ? t - 26 * 3600 : t - 60 * (3 + 7 * i),
      outcome: outcome === 'stale' ? 'meets' : outcome,
    }
  })
  return review
}
export const state = (s: Slot, now: number): State =>
  !s.record ? 'missing' : s.record.at > now || now - s.record.at >= day ? 'stale' : s.record.outcome
export function totals(r: Review, t: number) {
  const counts = { meets: 0, below: 0, unknown: 0, missing: 0, stale: 0, signed: 0, entered: 0 }
  for (const slot of r.slots) {
    const status = state(slot, t)
    counts[status]++
    if (status !== 'missing' && status !== 'stale')
      counts[slot.record?.reply ? 'signed' : 'entered']++
  }
  return counts
}
export function question(r: Review, s: Slot) {
  return ['QS1', r.app, r.min, s.issued, s.nonce].join(':')
}
export function brief(r: Review, t: number): string {
  const c = totals(r, t),
    n = r.slots.length
  const left = c.unknown + c.stale + c.missing
  const result =
    c.meets === n
      ? 'Every listed computer reported meeting the minimum.'
      : 'Follow-up needed on ' + (n - c.meets) + ' of ' + n + ' computers.'
  return [
    r.demo ? 'FICTIONAL EXAMPLE • Training only' : 'QuietSignal • Browser update review',
    product[r.app] + ' • Minimum ' + r.min,
    'As of ' + new Date(t * 1000).toISOString() + ' • 24-hour lookback',
    '',
    result,
    ...(r.previous
      ? [
          'Previous brief on ' +
            new Date(r.previous.at * 1000).toISOString() +
            ' recorded ' +
            r.previous.meets +
            ' of ' +
            n +
            ' at the minimum or above.',
        ]
      : []),
    c.meets +
      ' of ' +
      n +
      (c.meets === 1 ? ' meets the target. ' : ' meet the target. ') +
      c.below +
      ' below target. ' +
      left +
      ' unresolved.',
    'Unresolved breakdown • ' +
      c.unknown +
      ' inconclusive, ' +
      c.stale +
      ' expired, ' +
      c.missing +
      ' missing.',
    r.demo
      ? 'All results and versions in this example are fictional.'
      : c.signed + ' current signed replies and ' + c.entered + ' current operator entries.',
    '',
    ...(c.below
      ? ['Update and relaunch the browser on computers below target. Recheck afterward.']
      : []),
    ...(left ? ['Request fresh readings for every unresolved computer.'] : []),
    ...(c.meets === n ? ['Recheck when the minimum changes or the readings expire.'] : []),
    'Scope covers only the listed computers and this version requirement. A result cannot establish which version is running or rule out compromise.',
    'This summary is unsigned. A signed reply can detect edits. It cannot establish device identity or the truth of a reading.',
  ].join('\n')
}

function decode(data: string, len: number) {
  if (!/^[A-Za-z0-9_-]+$/.test(data)) throw Error('Invalid signature format.')
  const raw = atob(data.replaceAll('-', '+').replaceAll('_', '/'))
  if (
    raw.length !== len ||
    btoa(raw).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '') !== data
  )
    throw Error('Invalid signature length or encoding.')
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}
export async function verifyReply(token: string, expected: string, now: number, archive = false) {
  if (typeof token !== 'string' || token.length > 400 || token.length < 150)
    throw Error('Paste the entire signed reply.')
  const parts = token.split(':')
  if (parts.length !== 9 || parts.slice(0, 5).join(':') !== expected)
    throw Error('This reply belongs to a different or already answered request.')
  const [, , , , , stamp, outcome, pub, sig] = parts
  if (!['meets', 'below', 'unknown'].includes(outcome) || !/^\d{10}$/.test(stamp))
    throw Error('Invalid reply fields.')
  const at = Number(stamp),
    issued = Number(parts[3])
  if (at < issued || at > now || at - issued >= day || (!archive && now - issued >= day))
    throw Error('Expired request or incorrect device clock. Request a fresh check.')
  if (!globalThis.crypto?.subtle)
    throw Error('Use a current browser on HTTPS or a local file for signature checks.')
  const utf = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', decode(pub, 32), 'Ed25519', false, ['verify'])
  if (
    !(await crypto.subtle.verify(
      'Ed25519',
      key,
      decode(sig, 64),
      utf.encode(parts.slice(0, -1).join(':'))
    ))
  )
    throw Error('Invalid signature. No result recorded.')
  const code = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', utf.encode(token)))).slice(
    0,
    24
  )
  return { code, evidence: { at, outcome: outcome as Outcome, reply: token, origin: expected } }
}
export function apply(r: Review, index: number, e: Evidence, t: number) {
  const s = r.slots[index]
  if (!s || !Number.isSafeInteger(e.at) || e.at > t || t - e.at >= day)
    throw Error('Only current checks from the last 24 hours are accepted.')
  if (s.record && s.record.at >= e.at)
    throw Error('A reading must be newer than the last check for that computer.')
  r.slots[index] = { ...fresh(t), record: e }
}
// CSV contract deliberately excludes labels, free text and quoted/multiline fields.
export function importRows(r: Review, input: string, t: number) {
  if (input.length > 32000) throw Error('File too large.')
  const [head, ...lines] = input.trim().split(/\r?\n/)
  if (head !== 'slot,version,checked_utc' || !lines.length || lines.length > r.slots.length)
    throw Error('Use the template with one row per computer and the original headings.')
  const next = { ...r, slots: r.slots.slice() },
    seen = new Set<number>()
  for (const [i, line] of lines.entries()) {
    const fields = line.split(','),
      [id, v, utc] = fields,
      index = Number(id) - 1
    if (
      fields.length !== 3 ||
      !/^[1-9]\d{0,2}$/.test(id) ||
      !r.slots[index] ||
      seen.has(index) ||
      (!valid(v) && v !== 'unknown')
    )
      throw Error(
        'Check row ' +
          (i + 2) +
          '. Each slot must be unique and the version must be four numbers or unknown.'
      )
    const at = Date.parse(utc) / 1000
    if (
      !Number.isSafeInteger(at) ||
      new Date(at * 1000).toISOString().replace('.000Z', 'Z') !== utc
    )
      throw Error('Check the UTC time on row ' + (i + 2) + '. Use YYYY-MM-DDTHH:mm:ssZ.')
    apply(next, index, { at, outcome: compare(v, r.min) }, t)
    seen.add(index)
  }
  return next
}

function only(o: unknown, keys: string) {
  if (
    !o ||
    typeof o !== 'object' ||
    Array.isArray(o) ||
    Object.keys(o).some((k) => !keys.split(' ').includes(k))
  )
    throw Error('Unrecognized review fields.')
}
export async function restore(raw: string, t = nowSec()): Promise<Review> {
  if (raw.length > 220000) throw Error('Review too large.')
  const x = JSON.parse(raw)
  only(x, 'format app min label slots demo previous')
  if (x.format !== 'quietsignal.review.1' || x.demo !== false || !Array.isArray(x.slots))
    throw Error('Use a saved private review.')
  const r = create(x.app, x.min, x.slots.length, x.label, t)
  if (x.previous !== undefined) {
    const p = x.previous
    only(p, 'at meets')
    if (
      !Number.isSafeInteger(p.at) ||
      p.at < 1e9 ||
      p.at > t ||
      !Number.isInteger(p.meets) ||
      p.meets < 0 ||
      p.meets > x.slots.length
    )
      throw Error('Invalid previous summary.')
    r.previous = p
  }
  const ids = new Set<string>()
  for (const [i, s] of x.slots.entries()) {
    only(s, 'nonce issued record')
    if (
      typeof s.nonce !== 'string' ||
      !/^[a-f0-9]{32}$/.test(s.nonce) ||
      ids.has(s.nonce) ||
      !Number.isInteger(s.issued) ||
      s.issued > t ||
      s.issued < 1e9
    )
      throw Error('Invalid or reused request.')
    ids.add(s.nonce)
    const a: Slot = { nonce: s.nonce, issued: s.issued }
    if (s.record !== undefined) {
      const e = s.record
      only(e, 'at outcome reply origin')
      if (
        !Number.isInteger(e.at) ||
        e.at > t ||
        e.at < 1e9 ||
        !['below', 'meets', 'unknown'].includes(e.outcome)
      )
        throw Error('Invalid saved observation.')
      if (e.reply !== undefined) {
        if (typeof e.reply !== 'string' || typeof e.origin !== 'string')
          throw Error('Invalid saved reply.')
        const p = e.origin.split(':')
        if (
          p.length !== 5 ||
          !/^\d{10}$/.test(p[3]) ||
          !/^[a-f0-9]{32}$/.test(p[4]) ||
          ids.has(p[4]) ||
          question(r, { issued: Number(p[3]), nonce: p[4] }) !== e.origin
        )
          throw Error('Invalid saved request.')
        ids.add(p[4])
        const { evidence } = await verifyReply(e.reply, e.origin, t, true)
        if (evidence.at !== e.at || evidence.outcome !== e.outcome)
          throw Error('Saved result differs from the signed reply.')
      } else if (e.origin !== undefined) throw Error('Missing reply.')
      a.record = e
    }
    r.slots[i] = a
  }
  return r
}
