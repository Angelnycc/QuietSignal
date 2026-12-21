import { expect, test } from 'bun:test'
import { generateKeyPairSync, sign } from 'node:crypto'
import {
  apply,
  brief,
  compare,
  create,
  day,
  example,
  importRows,
  question,
  restore,
  totals,
  verifyReply,
} from '../intelligence/review'
const t = 1800000000,
  iso = new Date(t * 1000).toISOString().replace('.000Z', 'Z')
const review = () => create('edge', '159.0.0.9', 3, 'Confidential-Company', t)
const csv = 'slot,version,checked_utc\n'
function signature(q: string) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const msg = [q, t, 'meets', publicKey.export({ format: 'jwk' }).x].join(':')
  return msg + ':' + sign(null, Buffer.from(msg), privateKey).toString('base64url')
}
test('version comparisons are numeric, strict and scoped to supported applications', () => {
  expect(compare('159.0.0.10', '159.0.0.9')).toBe('meets')
  expect(compare('159.0.0.9', '159.0.0.10')).toBe('below')
  for (const s of ['12.0', '159.0.0.009', '2.2.2.1234567', '13.1.0.0 beta', '*'])
    expect(compare(s, '2.3.4.5')).toBe('unknown')
  for (const n of [0, 2.1, 251]) expect(() => create('edge', '2.3.4.5', n, 'x')).toThrow()
  expect(() => create('unknown' as never, '2.3.4.5', 1, 'x')).toThrow()
})
test('recheck changes only that slot and the total stays fixed even when readings expire', () => {
  const r = example(t)
  expect(totals(r, t)).toMatchObject({ meets: 7, below: 2, unknown: 1, stale: 1, missing: 1 })
  apply(r, 1, { outcome: 'meets', at: t }, t)
  expect(totals(r, t).meets).toBe(8)
  expect(totals(r, t + day)).toMatchObject({ meets: 0, stale: 11, missing: 1 })
  expect(brief(r, t)).toContain('FICTIONAL EXAMPLE')
})
test('CSV input is atomic, rejects duplicates, malformed and stale data, never keeps exact versions', () => {
  const r = review(),
    row = '1,159.0.0.555,' + iso
  for (const s of [
    row + '\n' + row,
    row + '\n2,=formula,' + iso,
    '4,1.0.0.2,' + iso,
    '0,1.0.0.2,' + iso,
    '1,unknown,today',
    row + ',extra',
  ])
    expect(() => importRows(r, csv + s, t)).toThrow()
  expect(() => importRows(r, csv + row, t - 1)).toThrow()
  expect(() => importRows(r, csv + row, t + day)).toThrow()
  expect(totals(r, t).missing).toBe(3)
  const next = importRows(r, csv + row + '\n2,unknown,' + iso, t)
  expect(totals(next, t)).toMatchObject({ meets: 1, unknown: 1, missing: 1 })
  expect(JSON.stringify(next)).not.toContain('159.0.0.555')
  expect(() => importRows(next, csv + row, t)).toThrow()
})
test('signed replies are scoped to the request and expire, tampering and replay fail', async () => {
  const r = review(),
    q = question(r, r.slots[0]!),
    token = signature(q)
  const result = await verifyReply(token, q, t)
  expect(result.code.length).toBe(24)
  expect(result.evidence.outcome).toBe('meets')
  for (const [changed, request, time] of [
    [token.replace(':meets:', ':below:'), q, t],
    [token, q, t + day],
    [token, question(r, r.slots[1]!), t],
    [token, q, t - 1],
    [token + '=', q, t],
  ] as const)
    await expect(verifyReply(changed, request, time)).rejects.toThrow()
  apply(r, 0, result.evidence, t)
  await expect(verifyReply(token, question(r, r.slots[0]!), t)).rejects.toThrow()
  const restored = await restore(JSON.stringify(r), t + day)
  expect(totals(restored, t + day).stale).toBe(1)
  const text = brief(r, t)
  for (const secret of [r.label, q, token, r.slots[0]!.nonce, 'QS1:'])
    expect(text).not.toContain(secret)
  expect(text).toContain('1 current signed')
  r.slots[0]!.record!.outcome = 'below'
  await expect(restore(JSON.stringify(r), t)).rejects.toThrow()
})
test('workspace rejects reused slot codes, embedded identifiers and a sample marked as a sample', async () => {
  const r = review()
  for (const x of [
    example(t),
    { ...r, slots: [r.slots[0], r.slots[0]] },
    { ...r, hostname: 'test' },
    { ...r, previous: { at: t, meets: 4 } },
    { ...r, slots: [{ ...r.slots[0], record: { at: t, outcome: 'meets', address: 'foo' } }] },
  ])
    await expect(restore(JSON.stringify(x), t)).rejects.toThrow()
})
