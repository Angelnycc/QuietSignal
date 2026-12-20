import type { Snapshot, Observation } from '../correlation/model'

import { isServiceKind, services, type ServiceKind } from '../correlation/service-rules'

const networkCases = [
  'approval-burst',
  'regular-checkins',
  'unusual-upload',
  'correlated',
  'duplicate-reports',
  'benign-overlap',
  'expired',
  'revoked-member',
] as const
const serviceCases = [
  'admin-grant',
  'approved-admin',
  'mail-forwarding',
  'approved-mail',
  'file-encryption',
  'planned-encryption',
  'domain-change',
  'verified-move',
  'cloud-key',
  'approved-rotation',
  'wallet-transfer',
  'approved-payment',
  'ai-access',
  'approved-index',
] as const
export const scenarios = [...networkCases, ...serviceCases] as const
export type Scenario = (typeof scenarios)[number]

// Every positive example has one comparison case governed by the same rule.
export const pairs = [
  ['approval-burst', 'revoked-member'],
  ['regular-checkins', 'expired'],
  ['unusual-upload', 'duplicate-reports'],
  ['correlated', 'benign-overlap'],
  ['admin-grant', 'approved-admin'],
  ['mail-forwarding', 'approved-mail'],
  ['file-encryption', 'planned-encryption'],
  ['domain-change', 'verified-move'],
  ['cloud-key', 'approved-rotation'],
  ['wallet-transfer', 'approved-payment'],
  ['ai-access', 'approved-index'],
] as const
export function comparison(scenario: Scenario) {
  const match = pairs.find(([yes, no]) => scenario === yes || scenario === no)!
  return { rule: match[0], other: scenario === match[0] ? match[1] : match[0] }
}

type NetworkSnapshot = Omit<Snapshot, 'observations'> & {
  observations: Extract<Observation, { destination: string }>[]
}
function serviceReport(
  rule: ServiceKind,
  scenario: Scenario,
  now: number,
  source: Pick<Observation, 'organizationId' | 'collectorId' | 'eventId'>
): Observation {
  const approval = scenario === rule ? 'unapproved' : 'approved'
  const shared = {
    ...source,
    supplierId: services[rule].id,
    startedAtMs: now - 300_000,
    endedAtMs: now - 60_000,
  }
  switch (rule) {
    case 'admin-grant':
      return {
        ...shared,
        kind: rule,
        standardToAdmin: true,
        grantedAnotherRole: true,
        changeApproval: approval,
      }
    case 'mail-forwarding':
      return {
        ...shared,
        kind: rule,
        unfamiliarDevice: true,
        externalForwardingEnabled: true,
        recipientApproval: approval,
      }
    case 'file-encryption':
      return {
        ...shared,
        kind: rule,
        encryptedFileCount: 240,
        folderCount: 6,
        jobApproval: approval,
      }
    case 'domain-change':
      return {
        ...shared,
        kind: rule,
        recordChanged: true,
        hostApproval: approval,
        changeApproval: approval,
        confirmingResolvers: 2,
      }
    case 'cloud-key':
      return { ...shared, kind: rule, newRegion: true, secretsRead: 18, jobApproval: approval }
    case 'wallet-transfer':
      return {
        ...shared,
        kind: rule,
        newSpenderGranted: true,
        transferBySameSpender: true,
        paymentApproval: approval,
      }
    case 'ai-access':
      return {
        ...shared,
        kind: rule,
        broadReadGranted: true,
        restrictedDocumentsRead: 80,
        workApproval: approval,
      }
  }
}
export function fixture(scenario: (typeof networkCases)[number], nowMs: number): NetworkSnapshot
export function fixture(scenario: Scenario, nowMs: number): Snapshot
export function fixture(scenario: Scenario, nowMs: number): Snapshot {
  const members = ['alpha', 'bravo', 'charlie'].map((id) => ({
    organizationId: `demo-${id}`,
    active: true,
    shareEvidenceWithConsortium: true,
    validFromMs: nowMs - 86_400_000,
    expiresAtMs: nowMs + 86_400_000,
    collectorIds: [`collector-${id}`],
  }))
  const { rule } = comparison(scenario)
  const clock = scenario === 'expired' ? nowMs - 32 * 60_000 : nowMs
  const minuteAgo = clock - 60_000
  const observations: Observation[] = members.map((m, i) => {
    const source = {
      organizationId: m.organizationId,
      collectorId: m.collectorIds[0]!,
      eventId: 'demo-event-' + i,
    }
    if (isServiceKind(rule)) return serviceReport(rule, scenario, nowMs, source)
    const common = { ...source, connectionAtMs: minuteAgo }
    const earlier = [6, 5, 4, 3, 2].map((t) => clock - t * 60_000)
    switch (rule) {
      case 'approval-burst':
        return {
          ...common,
          kind: rule,
          supplierId: 'demo-login',
          softwareVersion: '3.8.1',
          destination: 'login.gatehouse.example',
          deniedAtMs: earlier,
          unfamiliarDevice: true,
        }
      case 'regular-checkins':
        return {
          ...common,
          kind: rule,
          supplierId: 'demo-monitor',
          softwareVersion: '2.6.3',
          destination: 'pulse.relaydesk.example',
          priorConnectionsAtMs: earlier,
          newDestination: true,
        }
      case 'unusual-upload':
        return {
          ...common,
          kind: rule,
          supplierId: 'demo-files',
          softwareVersion: '5.1.0',
          destination: 'vault.harborsync.example',
          transferStartedAtMs: clock - 9 * 60_000,
          newDestination: true,
          sentMB: 800 + i * 100,
          typicalMB: 100,
        }
      case 'correlated': {
        const connection = {
          ...common,
          supplierId: 'demo-maintenance-vendor',
          softwareVersion: '4.2.1',
          destination: 'relay.supplier-incident.example',
          connectionAtMs: nowMs - 120_000,
        }
        if (scenario === 'benign-overlap') return { ...connection, kind: 'new-destination' }
        return {
          ...connection,
          kind: 'post-update-process-chain',
          updateAtMs: nowMs - 180_000,
          childProcessAtMs: nowMs - 60_000,
        }
      }
    }
  })
  const snapshot: Snapshot = { createdAtMs: nowMs, members, observations }
  if (scenario === 'duplicate-reports') {
    snapshot.observations = Array.from({ length: 50 }, (_, i) => ({
      ...observations[0]!,
      eventId: 'repetition-' + i,
    }))
  } else if (scenario === 'revoked-member') snapshot.members[2]!.active = false
  return snapshot
}
