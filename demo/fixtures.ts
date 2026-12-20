import type { Snapshot, Observation } from '../correlation/model'

export const scenarios = [
  'approval-burst',
  'regular-checkins',
  'unusual-upload',
  'correlated',
  'duplicate-reports',
  'benign-overlap',
  'expired',
  'revoked-member',
] as const
export type Scenario = (typeof scenarios)[number]

// Every positive example has one comparison case governed by the same rule.
export const pairs = [
  ['approval-burst', 'revoked-member'],
  ['regular-checkins', 'expired'],
  ['unusual-upload', 'duplicate-reports'],
  ['correlated', 'benign-overlap'],
] as const
export function comparison(scenario: Scenario) {
  const match = pairs.find(([yes, no]) => scenario === yes || scenario === no)!
  return { rule: match[0], other: scenario === match[0] ? match[1] : match[0] }
}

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
    const common = {
      organizationId: m.organizationId,
      collectorId: m.collectorIds[0]!,
      eventId: 'demo-event-' + i,
      connectionAtMs: minuteAgo,
    }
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
