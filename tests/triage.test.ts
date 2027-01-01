import { expect, test } from 'bun:test'
import { format, inputs, maxBytes, parseBatch, sample, triage } from '../intelligence/triage'
import { inputSchema } from '../scripts/agent-contract'
import { fixture, pairs } from '../demo/fixtures'
const now = 1_800_000_000_000
const [update, action, browser] = sample(now).items
const assess = (...items: unknown[]) => triage({ format, items }, now)
const results = (...items: unknown[]) => assess(...items).results.map((r) => r.decision)
const activity = (event: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(event).filter(
      ([key]) => !['organizationId', 'collectorId', 'eventId'].includes(key)
    )
  )
test('all rule types work with a single local row and match the advertised schema', () => {
  const clauses = inputSchema.properties.items.items.oneOf
  expect(clauses.length).toBe(inputs.length)
  expect(clauses.length).toBe(14)
  for (const [scenario] of pairs) {
    const row = activity(fixture(scenario, now).observations[0]!)
    expect(results(row)).toEqual(['investigate'])
    expect(results({ ...row, organizationId: 'extra' })).toEqual(['invalid'])
  }
  expect(results(activity(fixture('benign-overlap', now).observations[0]!))).toEqual([
    'review-connection',
  ])
})
test('one malformed item never drops valid neighbors or echoes private text', () => {
  const report = assess(
    update,
    { ...action, extra: 'LEAK' },
    browser,
    null,
    { kind: '__proto__' },
    { ...update, supplierId: 'x@private.example' }
  )
  expect(report).toMatchObject({
    authorization: false,
    shared: false,
    scope: 'private',
    followUp: 6,
    incomplete: true,
  })
  expect(report.results.map((x) => x.decision)).toEqual([
    'investigate',
    'invalid',
    'update-required',
    'invalid',
    'invalid',
    'invalid',
  ])
  expect(JSON.stringify(report)).not.toMatch(/LEAK|relay\.supplier|private\.example|maintenance/)
  expect(report.results[2]!.row).toBe(3)
})
test('version evidence expires after 24 hours and a reading never certifies a device', () => {
  expect(
    results(
      { ...browser, installed: null },
      { ...browser, checkedAtMs: null },
      { ...browser, checkedAtMs: now - 86400000 },
      { ...browser, checkedAtMs: now + 1 },
      { ...browser, installed: '151.1.1.1' }
    )
  ).toEqual(['check-required', 'check-required', 'check-required', 'invalid', 'meets-minimum'])
})
test('uncertain approval, completed actions and expired decisions are distinct', () => {
  const ok = { ...action, approval: 'yes', withinScope: 'yes' }
  expect(
    results(
      action,
      { ...action, stage: 'executed' },
      ok,
      { ...ok, delegated: 'no' },
      { ...ok, atMs: now - 1800000 },
      { ...ok, atMs: now + 1 }
    )
  ).toEqual(['hold', 'investigate', 'recorded', 'hold', 'hold', 'invalid'])
  expect(assess(ok)).toMatchObject({ authorization: false, shared: false, followUp: 0 })
})
test('partial evidence is reviewed and history stays private', () => {
  const files = activity(fixture('file-encryption', now).observations[0]!)
  const partial = { ...files, encryptedFileCount: 12 }
  expect(
    results(
      partial,
      { ...partial, folderCount: 14 },
      { ...partial, encryptedFileCount: 0, folderCount: 0 }
    )
  ).toEqual(['review-partial', 'invalid', 'no-match'])
  const old = assess(activity(fixture('expired', now).observations[0]!))
  expect(old.results[0]!.historical).toBe(true)
})
test('bound the document, require UTF-8 and reject unknown envelope fields', () => {
  for (const items of [[], Array(251).fill(update)]) expect(() => assess(...items)).toThrow()
  expect(() => triage({ ...sample(now), customer: 'no' })).toThrow()
  expect(() => parseBatch(new Uint8Array([255]))).toThrow()
  expect(() => parseBatch(new Uint8Array(maxBytes + 1))).toThrow()
})
test('NDJSON isolates errors, recovers after an oversized line and handles an unterminated last row', async () => {
  const text = JSON.stringify(sample())
  const child = Bun.spawn([process.execPath, 'scripts/triage.ts', '--stream'], {
    stdin: new Blob([text + '\ninvalid\n' + 'x'.repeat(maxBytes + 1) + '\n' + text]),
    stdout: 'pipe',
    stderr: 'pipe',
  })
  const out = (await new Response(child.stdout).text())
    .trim()
    .split('\n')
    .map((row) => JSON.parse(row))
  expect(await child.exited).toBe(2)
  expect(out.map((o) => o.format)).toEqual([
    'quietsignal.results.v1',
    'quietsignal.error.v1',
    'quietsignal.error.v1',
    'quietsignal.results.v1',
  ])
  expect(out[0].results.map((x: { decision: string }) => x.decision)).toEqual([
    'investigate',
    'hold',
    'update-required',
  ])
  expect(await new Response(child.stderr).text()).toBe('')
})
