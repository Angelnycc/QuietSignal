import { expect, test } from 'bun:test'
import { disclosurePolicy, policy } from '../correlation/defaults'
import { buildEvidenceBriefs, type DisclosurePolicy } from '../correlation/evidence'
import { correlate, type Snapshot } from '../correlation/model'
import { services, serviceKinds, type ServiceKind } from '../correlation/service-rules'
import { comparison, fixture } from '../demo/fixtures'

const now = 1_800_000_000_000
const release = (s: Snapshot, grants: DisclosurePolicy = disclosurePolicy) =>
  buildEvidenceBriefs(s, policy, grants, 'demo-alpha', now)

const incomplete: Record<ServiceKind, Record<string, boolean | number | string>[]> = {
  'admin-grant': [{ standardToAdmin: false }, { grantedAnotherRole: false }],
  'mail-forwarding': [{ unfamiliarDevice: false }, { externalForwardingEnabled: false }],
  'file-encryption': [{ encryptedFileCount: 99 }, { folderCount: 2 }, { folderCount: 241 }],
  'domain-change': [
    { confirmingResolvers: 1 },
    { recordChanged: false },
    { hostApproval: 'approved' },
    { changeApproval: 'approved' },
  ],
  'cloud-key': [{ secretsRead: 9 }, { newRegion: false }],
  'wallet-transfer': [{ newSpenderGranted: false }, { transferBySameSpender: false }],
  'ai-access': [{ broadReadGranted: false }, { restrictedDocumentsRead: 49 }],
}
for (const kind of serviceKinds) {
  const rule = services[kind]
  const span = kind === 'file-encryption' ? 300000 : 600000
  function withThird(patch: Record<string, unknown>) {
    const s = fixture(kind, now)
    Object.assign(s.observations[2]!, patch)
    return s
  }
  test(kind + ' only releases approved labels and the minimum count', () => {
    const s = fixture(kind, now)
    const result = release(s)
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      kind,
      rule: rule.rule,
      synthetic: true,
      corroboration: { organizationsAtLeast: 3, sequenceOrganizationsAtLeast: 3 },
    })
    expect(result[0]!.supplier).toEqual({ name: rule.name })
    expect(result[0]!.indicator).toEqual({ kind: 'service-activity', value: rule.area })
    const serialized = JSON.stringify(result)
    for (const key of Object.keys(s.observations[0]!))
      if (key !== 'kind') expect(serialized).not.toContain('"' + key + '"')
    for (const secret of ['demo-alpha', 'collector-alpha', 'demo-event-', rule.id])
      expect(serialized).not.toContain(secret)
    for (const key of [
      'walletAddress',
      'documentName',
      'employeeEmail',
      'secretValue',
      'destination',
      'softwareVersion',
    ]) {
      expect(() => release(withThird({ [key]: 'private' }))).toThrow()
    }
  })
  test(kind + ' requires all facts, including confirmed absence of authorization', () => {
    const s = fixture(kind, now)
    expect(release(fixture(comparison(kind).other, now))).toEqual([])
    const approvals = Object.keys(s.observations[0]!).filter((k) => k.endsWith('Approval'))
    expect(approvals.length).toBeGreaterThan(0)
    for (const key of approvals) expect(release(withThird({ [key]: 'unknown' }))).toEqual([])
    for (const patch of incomplete[kind]) expect(release(withThird(patch))).toEqual([])
    expect(release(withThird({ startedAtMs: now - 60000 - span }))).toHaveLength(1)
    for (const startedAtMs of [now - 60000 - span - 1, now - 60000, now - 59999])
      expect(release(withThird({ startedAtMs }))).toEqual([])
    expect(release(withThird({ endedAtMs: now + 1 }))).toEqual([])
    expect(
      release(
        withThird({ startedAtMs: now - policy.windowMs, endedAtMs: now - policy.windowMs + 100 })
      )
    ).toEqual([])
  })
  test(
    kind + ' must have consent, independent members, matching service and a specific grant',
    () => {
      const s = fixture(kind, now)
      const { approvedServices, ...oldPolicy } = disclosurePolicy
      expect(release(s, oldPolicy)).toEqual([])
      expect(
        release(s, {
          ...oldPolicy,
          approvedServices: approvedServices!.filter((entry) => entry !== kind),
        })
      ).toEqual([])
      expect(
        release(s, { ...oldPolicy, approvedServices: [kind], suppliers: [], approvedDomains: [] })
      ).toHaveLength(1)
      expect(correlate(withThird({ supplierId: 'other' }), policy, now).privateFindings).toEqual([])
      const other = fixture(kind, now)
      for (const e of other.observations) e.supplierId = 'other'
      expect(release(other)).toEqual([])
      s.members[2]!.shareEvidenceWithConsortium = false
      expect(release(s)).toEqual([])
      s.members[2]!.shareEvidenceWithConsortium = true
      s.observations.pop()
      s.observations.push({ ...s.observations[0]!, eventId: 'replay-as-new' })
      expect(release(s)).toEqual([])
    }
  )
}
test('service thresholds include the exact boundary', () => {
  for (const [kind, values] of [
    ['file-encryption', { encryptedFileCount: 100, folderCount: 3 }],
    ['cloud-key', { secretsRead: 10 }],
    ['ai-access', { restrictedDocumentsRead: 50 }],
  ] as const) {
    const s = fixture(kind, now)
    Object.assign(s.observations[2]!, values)
    expect(release(s)).toHaveLength(1)
  }
})
