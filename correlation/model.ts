import { z } from 'zod'

const timestamp = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
const id = z.string().min(1).max(128)
export const policySchema = z
  .object({
    version: id,
    minimumOrganizations: z.number().int().min(3).max(100),
    minimumSequenceOrganizations: z.number().int().min(2).max(100),
    windowMs: z.number().int().min(1000).max(86_400_000),
    maxSequenceSpanMs: z.number().int().min(1000).max(3_600_000),
    maxSnapshotAgeMs: z.number().int().min(1000).max(300_000),
    alertTtlMs: z.number().int().min(1000).max(3_600_000),
  })
  .strict()
  .refine(
    (p) => p.minimumSequenceOrganizations <= p.minimumOrganizations,
    'Sequence threshold exceeds organization threshold'
  )

const common = {
  eventId: id,
  organizationId: id,
  collectorId: id,
  supplierId: id,
  softwareVersion: id,
  destination: z.string().min(1).max(253),
  connectionAtMs: timestamp,
}
export const alertKinds = [
  'post-update-process-chain',
  'approval-burst',
  'regular-checkins',
  'unusual-upload',
] as const
export type AlertKind = (typeof alertKinds)[number]
export const observationSchema = z.discriminatedUnion('kind', [
  z.object({ ...common, kind: z.literal('new-destination') }).strict(),
  // A collector summarizes one local session, device or transfer per record.
  // No user identifiers, filenames, addresses beyond the domain, or log text.
  z
    .object({
      ...common,
      kind: z.literal('approval-burst'),
      deniedAtMs: z.array(timestamp).min(1).max(20),
      unfamiliarDevice: z.boolean(),
    })
    .strict(),
  z
    .object({
      ...common,
      kind: z.literal('regular-checkins'),
      priorConnectionsAtMs: z.array(timestamp).min(1).max(5),
      newDestination: z.boolean(),
    })
    .strict(),
  z
    .object({
      ...common,
      kind: z.literal('unusual-upload'),
      transferStartedAtMs: timestamp,
      sentMB: z.number().int().min(0).max(1_000_000_000),
      typicalMB: z.number().int().positive().max(1_000_000_000),
      newDestination: z.boolean(),
    })
    .strict(),
  z
    .object({
      ...common,
      kind: z.literal('post-update-process-chain'),
      updateAtMs: timestamp,
      childProcessAtMs: timestamp,
    })
    .strict(),
])
export const snapshotSchema = z
  .object({
    createdAtMs: timestamp,
    // This roster represents a trusted enrollment authority in the mock source.
    members: z
      .array(
        z
          .object({
            organizationId: id,
            active: z.boolean(),
            shareEvidenceWithConsortium: z.boolean(),
            validFromMs: timestamp,
            expiresAtMs: timestamp,
            collectorIds: z.array(id).max(20),
          })
          .strict()
      )
      .max(100),
    observations: z.array(observationSchema).max(1000),
  })
  .strict()
export type Policy = z.infer<typeof policySchema>
export type Snapshot = z.infer<typeof snapshotSchema>
export type Observation = z.infer<typeof observationSchema>
export function observationTimes(event: Observation): number[] {
  switch (event.kind) {
    case 'post-update-process-chain':
      return [event.updateAtMs, event.connectionAtMs, event.childProcessAtMs]
    case 'approval-burst':
      return [...event.deniedAtMs, event.connectionAtMs]
    case 'regular-checkins':
      return [...event.priorConnectionsAtMs, event.connectionAtMs]
    case 'unusual-upload':
      return [event.transferStartedAtMs, event.connectionAtMs]
    case 'new-destination':
      return [event.connectionAtMs]
  }
}
export function validSequence(event: Observation, times: number[], policy: Policy) {
  return (
    times[times.length - 1]! - times[0]! <= policy.maxSequenceSpanMs &&
    times.every(
      (t, i) =>
        !i || (event.kind === 'post-update-process-chain' ? t >= times[i - 1]! : t > times[i - 1]!)
    )
  )
}
// Distinguish valid but insufficient reports from invalid timing. A bare
// connection may support ONLY the original update rule.
function qualifies(event: Observation, times: number[]): boolean {
  switch (event.kind) {
    case 'approval-burst':
      return event.unfamiliarDevice && event.deniedAtMs.length >= 5
    case 'regular-checkins':
      return (
        event.newDestination &&
        times.length === 6 &&
        times.every((t, i) => !i || Math.abs(t - times[i - 1]! - 60_000) <= 5_000)
      )
    case 'unusual-upload':
      return event.newDestination && event.sentMB >= 500 && event.sentMB >= 5 * event.typicalMB
    default:
      return true
  }
}
export interface PrivateFinding {
  kind: AlertKind
  supplierId: string
  softwareVersion: string
  destination: string
  organizationCount: number
  sequenceOrganizationCount: number
  evidenceExpiresAtMs: number
}
export interface PublicSummary {
  mode: 'local-simulation'
  policyVersion: string
  evaluatedAtMs: number
  validUntilMs: number
  status: 'corroborated-pattern' | 'no-corroborated-pattern'
}

export function normalizeDomain(input: string): string | null {
  const domain = input.toLowerCase().replace(/\.$/, '')
  const labels = domain.split('.')
  if (domain.length > 253 || labels.length < 2) return null
  return labels.every((l) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l)) ? domain : null
}

export function correlate(
  input: unknown,
  policyInput: unknown,
  nowMs: number
): {
  summary: PublicSummary
  privateFindings: PrivateFinding[]
} {
  timestamp.parse(nowMs)
  const policy = policySchema.parse(policyInput)
  const snapshot = snapshotSchema.parse(input)
  if (snapshot.createdAtMs > nowMs || nowMs - snapshot.createdAtMs > policy.maxSnapshotAgeMs) {
    throw new Error('Snapshot is stale or from the future')
  }
  const members = new Map(snapshot.members.map((m) => [m.organizationId, m]))
  if (members.size !== snapshot.members.length) throw new Error('Duplicate enrollment identity')
  const collectors = snapshot.members.flatMap((m) => m.collectorIds)
  if (new Set(collectors).size !== collectors.length)
    throw new Error('Duplicate collector enrollment')
  const events = new Map<string, Observation>()
  for (const event of snapshot.observations) {
    const key = JSON.stringify([event.organizationId, event.collectorId, event.eventId])
    const previous = events.get(key)
    if (previous && JSON.stringify(previous) !== JSON.stringify(event)) {
      throw new Error('Conflicting evidence identity')
    }
    events.set(key, event)
  }
  type Group = {
    kind: AlertKind
    supplierId: string
    softwareVersion: string
    destination: string
    organizations: Map<string, number>
    sequences: Map<string, number>
  }
  const groups = new Map<string, Group>()
  for (const event of events.values()) {
    const member = members.get(event.organizationId)
    if (
      !member?.active ||
      nowMs < member.validFromMs ||
      nowMs >= member.expiresAtMs ||
      !member.collectorIds.includes(event.collectorId)
    )
      continue
    const times = observationTimes(event)
    if (
      times.some(
        (t) =>
          t <= nowMs - policy.windowMs ||
          t > snapshot.createdAtMs ||
          t < member.validFromMs ||
          t >= member.expiresAtMs
      )
    )
      continue
    if (!validSequence(event, times, policy) || !qualifies(event, times)) continue
    const kind = event.kind === 'new-destination' ? 'post-update-process-chain' : event.kind
    const destination = normalizeDomain(event.destination)
    if (!destination) continue
    const key = JSON.stringify([kind, event.supplierId, event.softwareVersion, destination])
    const group = groups.get(key) ?? {
      kind,
      supplierId: event.supplierId,
      softwareVersion: event.softwareVersion,
      destination,
      organizations: new Map<string, number>(),
      sequences: new Map<string, number>(),
    }
    const expiry = Math.min(Math.min(...times) + policy.windowMs, member.expiresAtMs)
    group.organizations.set(
      event.organizationId,
      Math.max(group.organizations.get(event.organizationId) ?? 0, expiry)
    )
    if (event.kind !== 'new-destination') {
      group.sequences.set(
        event.organizationId,
        Math.max(group.sequences.get(event.organizationId) ?? 0, expiry)
      )
    }
    groups.set(key, group)
  }
  const findings: PrivateFinding[] = []
  const thresholdExpiry = (values: Map<string, number>, count: number) =>
    [...values.values()].sort((a, b) => b - a)[count - 1]!
  for (const group of groups.values()) {
    if (
      group.organizations.size < policy.minimumOrganizations ||
      group.sequences.size < policy.minimumSequenceOrganizations
    )
      continue
    findings.push({
      kind: group.kind,
      supplierId: group.supplierId,
      softwareVersion: group.softwareVersion,
      destination: group.destination,
      organizationCount: group.organizations.size,
      sequenceOrganizationCount: group.sequences.size,
      evidenceExpiresAtMs: Math.min(
        thresholdExpiry(group.organizations, policy.minimumOrganizations),
        thresholdExpiry(group.sequences, policy.minimumSequenceOrganizations)
      ),
    })
  }
  findings.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
  return {
    summary: {
      mode: 'local-simulation',
      policyVersion: policy.version,
      evaluatedAtMs: nowMs,
      validUntilMs: Math.min(
        nowMs + policy.alertTtlMs,
        snapshot.createdAtMs + policy.maxSnapshotAgeMs,
        ...findings.map((f) => f.evidenceExpiresAtMs)
      ),
      status: findings.length ? 'corroborated-pattern' : 'no-corroborated-pattern',
    },
    privateFindings: findings,
  }
}
