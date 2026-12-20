import { describe, expect, test } from 'bun:test'
import { demoData, inline } from '../demo/website'
import { verifyReceipt, payload } from '../intelligence/proof'
import { catalog, declaredIssues, publication, readProjection } from '../intelligence/catalog'

const now = 1800000000000
const { outputs, proof } = demoData(now)
const example = {
  ...payload(outputs.correlated!.evidenceBriefs),
  signature: proof.signatures.correlated,
}
const document = JSON.stringify(example)
describe('signed fictional evidence', () => {
  test('checks the externally supplied key and reports expiration separately', async () => {
    const current = await verifyReceipt(document, proof.key, now)
    expect(current.expired).toBe(false)
    expect((await verifyReceipt(document, proof.key, current.expiresAtMs)).expired).toBe(true)
  })
  test('does not accept an unrelated build key', async () => {
    await expect(verifyReceipt(document, demoData(now).proof.key, now)).rejects.toThrow()
  })
  test('rejects edits, duplicate keys, unsigned fields and lookalike formats', async () => {
    for (const changed of [
      document.replace('4.2.1', '4.2.2'),
      document.replace('true', 'false'),
      document.replace('synthetic-brief/1', 'synthetic-brief/2'),
      JSON.stringify({ ...example, key: proof.key }),
      JSON.stringify({ ...example, evidenceBriefs: [] }),
      '{"format":"duplicate",' + document.slice(1),
      document.slice(0, -1),
      JSON.stringify({ ...example, signature: 'garbage' }),
      'x'.repeat(65537),
    ])
      await expect(verifyReceipt(changed, proof.key, now)).rejects.toThrow()
  })
  test('private inputs, key material and unrelated records are excluded', () => {
    expect(Object.keys(proof).sort()).toEqual(['key', 'signatures'])
    for (const forbidden of [
      'organizationId',
      'collectorId',
      'eventId',
      'accessToken',
      'privateKey',
      'demo-alpha',
    ])
      expect(document).not.toContain(forbidden)
  })
})
const raw = {
  catalogVersion: '2026.01.01',
  dateReleased: '2026-01-01T14:00:00Z',
  count: 1,
  vulnerabilities: [
    {
      cveID: 'CVE-2025-10000',
      vendorProject: 'Example',
      product: 'Widget',
      dateAdded: '2025-12-30',
      notes: 'ignored',
    },
  ],
}
const first = catalog(raw)
describe('public bulletin', () => {
  test('strips narrative and escapes inline delimiters', () => {
    expect(readProjection(first)).toEqual(first)
    expect(JSON.stringify(first)).not.toContain('ignored')
    const label = '</script><script>alert(1)</script>'
    const safe = inline({ label })
    expect(safe).not.toContain('<')
    expect(JSON.parse(safe).label).toBe(label)
  })
  test('rejects truncated, duplicate or invalid entries', () => {
    for (const input of [
      null,
      {},
      { ...raw, count: 2 },
      { ...raw, count: 2, vulnerabilities: [...raw.vulnerabilities, ...raw.vulnerabilities] },
      ...[
        { dateAdded: '2026-02-29' },
        { dateAdded: '2026-01-02' },
        { cveID: 'arbitrary' },
        { product: 'bad\nvalue' },
      ].map((change) => ({ ...raw, vulnerabilities: [{ ...raw.vulnerabilities[0], ...change }] })),
    ])
      expect(() => catalog(input)).toThrow()
  })
  test('flags new and corrected entries once, rejects rollback, conflicting data, large removals and future dates', () => {
    const second = catalog({
      ...raw,
      catalogVersion: '2026.01.02',
      dateReleased: '2026-01-02T14:00:00Z',
      count: 2,
      vulnerabilities: [
        { ...raw.vulnerabilities[0], product: 'Edited' },
        { ...raw.vulnerabilities[0], cveID: 'CVE-2025-10001' },
      ],
    })
    expect(publication(first, second, now)).toHaveLength(2)
    expect(publication(second, second, now)).toEqual([])
    expect(() => publication(second, first, now)).toThrow()
    expect(() => publication(second, { ...second, version: '2026.01.02.1' }, now)).toThrow()
    expect(() => publication(second, { ...second, rows: first.rows }, now)).toThrow()
    expect(() => publication(first, second, Date.parse(first.released))).toThrow()
  })
  test('matches explicit declarations once, never guesses from names or infers affected status', () => {
    expect(declaredIssues({}, first)).toBeNull()
    expect(declaredIssues({ vulnerabilities: [{ id: 'Widget' }] }, first)).toEqual([])
    const row = { id: 'CVE-2025-10000', analysis: { state: 'not_affected' } }
    expect(declaredIssues({ vulnerabilities: [row, row] }, first)).toEqual(first.rows)
  })
})
