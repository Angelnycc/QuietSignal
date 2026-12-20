import { expect, test } from 'bun:test'
import { policy, disclosurePolicy } from '../correlation/defaults'
import { correlate, type Snapshot, type Observation } from '../correlation/model'
import { buildEvidenceBriefs } from '../correlation/evidence'
import { fixture, pairs } from '../demo/fixtures'
import { demoData } from '../demo/website'
import { payload, verifyReceipt } from '../intelligence/proof'
import { fetchPublicCatalog } from '../intelligence/fetch-public'
import { publicSource } from '../intelligence/catalog'
import serve from '../netlify/functions/kev-catalog.mjs'

const now = 1_800_000_000_000
const briefs = (snapshot: Snapshot) =>
  buildEvidenceBriefs(snapshot, policy, disclosurePolicy, 'demo-alpha', now)
const fixtures = ['approval-burst', 'regular-checkins', 'unusual-upload'] as const
for (const kind of fixtures) {
  test(kind + ' needs three current, consenting companies and an approved signal', () => {
    const sample = fixture(kind, now)
    const one = briefs(sample)
    expect(one).toHaveLength(1)
    expect(one[0]!.kind).toBe(kind)
    expect(one[0]!.corroboration.sequenceOrganizationsAtLeast).toBe(3)
    for (const privateAttribute of [
      'organizationId',
      'typicalMB',
      'sentMB',
      'deniedAtMs',
      'connectionAtMs',
      'priorConnectionsAtMs',
      'collectorId',
      'eventId',
      'demo-charlie',
    ])
      expect(JSON.stringify(one)).not.toContain(privateAttribute)
    sample.members[2]!.shareEvidenceWithConsortium = false
    expect(briefs(sample)).toEqual([])
    sample.members[2]!.shareEvidenceWithConsortium = true
    sample.observations[2]!.softwareVersion = 'unrelated'
    expect(briefs(sample)).toEqual([])
    const legacy = {
      ...disclosurePolicy,
      suppliers: disclosurePolicy.suppliers.map(({ signals, ...other }) => other),
    }
    expect(buildEvidenceBriefs(fixture(kind, now), policy, legacy, 'demo-alpha', now)).toEqual([])
    const wrongDomain = fixture(kind, now)
    for (const event of wrongDomain.observations)
      event.destination = 'relay.supplier-incident.example'
    expect(briefs(wrongDomain)).toEqual([])
    expect(briefs({ ...fixture(kind, now - policy.windowMs), createdAtMs: now })).toEqual([])
  })
  test(kind + ' ignores one company reporting repeatedly and rejects extra fields', () => {
    const snapshot = fixture(kind, now)
    snapshot.observations = Array.from({ length: 50 }, (_, i) => ({
      ...snapshot.observations[0]!,
      eventId: 'repeat-' + i,
    }))
    expect(briefs(snapshot)).toEqual([])
    expect(() =>
      correlate(
        { ...snapshot, observations: [{ ...snapshot.observations[0], fileName: 'private' }] },
        policy,
        now
      )
    ).toThrow()
  })
}
function matches(kind: (typeof fixtures)[number], patch: Record<string, unknown>) {
  const snapshot: Snapshot = fixture(kind, now)
  snapshot.observations[2] = { ...snapshot.observations[2]!, ...patch } as Observation
  return briefs(snapshot).length
}
test('a known device, too few denials, out-of-order or stale prompts do not support a brief', () => {
  const t = now - 60_000
  expect(matches('approval-burst', { unfamiliarDevice: false })).toBe(0)
  expect(matches('approval-burst', { deniedAtMs: [1, 2, 3, 4].map((n) => t - 5000 + n) })).toBe(0)
  expect(matches('approval-burst', { deniedAtMs: [t - 9, t - 7, t - 7, t - 5, t - 1] })).toBe(0)
  expect(matches('approval-burst', { deniedAtMs: [t - 600_001, t - 7, t - 5, t - 3, t - 1] })).toBe(
    0
  )
  expect(matches('approval-burst', { deniedAtMs: [t - 600_000, t - 7, t - 5, t - 3, t - 1] })).toBe(
    1
  )
})
test('regular connections need six samples at a new destination within the allowed cadence', () => {
  const prior = (gap: number) => [5, 4, 3, 2, 1].map((i) => now - 60_000 - i * gap)
  for (const gap of [55_000, 65_000])
    expect(matches('regular-checkins', { priorConnectionsAtMs: prior(gap) })).toBe(1)
  for (const gap of [54_999, 65_001])
    expect(matches('regular-checkins', { priorConnectionsAtMs: prior(gap) })).toBe(0)
  expect(matches('regular-checkins', { priorConnectionsAtMs: prior(60000).slice(1) })).toBe(0)
  expect(matches('regular-checkins', { newDestination: false })).toBe(0)
})
test('uploads must clear both limits and go to a new address', () => {
  expect(matches('unusual-upload', { sentMB: 500, typicalMB: 100 })).toBe(1)
  expect(matches('unusual-upload', { sentMB: 499, typicalMB: 1 })).toBe(0)
  expect(matches('unusual-upload', { sentMB: 500, typicalMB: 101 })).toBe(0)
  expect(matches('unusual-upload', { newDestination: false })).toBe(0)
  expect(matches('unusual-upload', { transferStartedAtMs: now - 660001 })).toBe(0)
})
test('different rules for the same domain and software cannot combine into a finding', () => {
  const sample = fixture('correlated', now)
  const all = fixtures.flatMap((kind) =>
    fixture(kind, now).observations.map((event) => ({
      ...event,
      eventId: kind + event.eventId,
      destination: 'same.example',
      supplierId: 'one',
      softwareVersion: 'x',
    }))
  )
  sample.observations = [all[0]!, all[4]!, all[8]!]
  expect(correlate(sample, policy, now).privateFindings).toHaveLength(0)
  sample.observations = all
  expect(correlate(sample, policy, now).privateFindings).toHaveLength(3)
})
test('every allowed case has its own signature and withheld cases have none', async () => {
  const { outputs, proof } = demoData(now)
  expect(new Set(Object.values(proof.signatures)).size).toBe(11)
  for (const [yes, no] of pairs) {
    expect(proof.signatures[no]).toBeUndefined()
    expect(outputs[no]!.evidenceBriefs).toHaveLength(0)
    const document = JSON.stringify({
      ...payload(outputs[yes]!.evidenceBriefs),
      signature: proof.signatures[yes],
    })
    expect((await verifyReceipt(document, proof.key, now)).expired).toBe(false)
    await expect(
      verifyReceipt(document.replace('"check":"', '"check":"edited '), proof.key, now)
    ).rejects.toThrow()
  }
})
test('the refresh service accepts only a fixed public GET and drops extraneous source fields', async () => {
  for (const req of [
    new Request('https://test.example/?q=data'),
    new Request('https://test.example', { method: 'POST' }),
  ])
    expect((await serve(req)).status).toBe(400)
  const result = await fetchPublicCatalog((async (url: unknown, init: RequestInit) => {
    expect(url).toBe(publicSource)
    expect(init.redirect).toBe('error')
    return Response.json({
      catalogVersion: '2026.12.01',
      dateReleased: '2026-12-01T16:00:00Z',
      count: 1,
      vulnerabilities: [
        {
          cveID: 'CVE-2026-12345',
          vendorProject: 'Example',
          product: 'Tool',
          dateAdded: '2026-11-30',
          notes: 'ignore-me',
        },
      ],
    })
  }) as typeof fetch)
  expect(JSON.stringify(result)).not.toContain('ignore-me')
  expect(result.rows).toEqual([['CVE-2026-12345', 'Example', 'Tool', '2026-11-30']])
})
