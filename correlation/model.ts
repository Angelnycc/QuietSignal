import { z } from 'zod'
import { serviceKinds } from './service-rules'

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

const origin = {
  eventId: id,
  organizationId: id,
  collectorId: id,
  supplierId: id,
}
const service = { ...origin, startedAtMs: timestamp, endedAtMs: timestamp }
const approval = z.enum(['approved', 'unapproved', 'unknown'])
const count = z.number().int().min(0).max(1_000_000_000)
const common = {
  ...origin,
  softwareVersion: id,
  destination: z.string().min(1).max(253),
  connectionAtMs: timestamp,
}
export const networkKinds = [
  'post-update-process-chain',
  'approval-burst',
  'regular-checkins',
  'unusual-upload',
] as const
export const alertKinds = [...networkKinds, ...serviceKinds] as const
export type AlertKind = (typeof alertKinds)[number]
export const observationSchema = z.discriminatedUnion('kind', [
  // Counts refer to distinct resources measured inside a single customer's
  // boundary. The collector establishes same-session and same-actor linkage.
  z
    .object({
      ...service,
      kind: z.literal('admin-grant'),
      standardToAdmin: z.boolean(),
      changeApproval: approval,
      grantedAnotherRole: z.boolean(),
    })
    .strict(),
  z
    .object({
      ...service,
      kind: z.literal('mail-forwarding'),
      unfamiliarDevice: z.boolean(),
      externalForwardingEnabled: z.boolean(),
      recipientApproval: approval,
    })
    .strict(),
  z
    .object({
      ...service,
      kind: z.literal('file-encryption'),
      encryptedFileCount: count,
      folderCount: count,
      jobApproval: approval,
    })
    .strict(),
  z
    .object({
      ...service,
      kind: z.literal('domain-change'),
      recordChanged: z.boolean(),
      hostApproval: approval,
      confirmingResolvers: count,
      changeApproval: approval,
    })
    .strict(),
  z
    .object({
      ...service,
      kind: z.literal('cloud-key'),
      newRegion: z.boolean(),
      secretsRead: count,
      jobApproval: approval,
    })
    .strict(),
  z
    .object({
      ...service,
      kind: z.literal('wallet-transfer'),
      newSpenderGranted: z.boolean(),
      transferBySameSpender: z.boolean(),
      paymentApproval: approval,
    })
    .strict(),
  z
    .object({
      ...service,
      kind: z.literal('ai-access'),
      broadReadGranted: z.boolean(),
      restrictedDocumentsRead: count,
      workApproval: approval,
    })
    .strict(),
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
  if ('startedAtMs' in event) return [event.startedAtMs, event.endedAtMs]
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
  const limit = event.kind === 'file-encryption' ? 300_000 : 600_000
  const maxSpan =
    'startedAtMs' in event ? Math.min(policy.maxSequenceSpanMs, limit) : policy.maxSequenceSpanMs
  return (
    times[times.length - 1]! - times[0]! <= maxSpan &&
    times.every(
      (t, i) =>
        !i || (event.kind === 'post-update-process-chain' ? t >= times[i - 1]! : t > times[i - 1]!)
    )
  )
}
// Distinguish valid but insufficient reports from invalid timing. A bare
// connection may support ONLY the original update rule.
export function approvalState(event: Observation): 'approved' | 'unapproved' | 'unknown' | null {
  switch (event.kind) {
    case 'admin-grant':
      return event.changeApproval
    case 'mail-forwarding':
      return event.recipientApproval
    case 'file-encryption':
    case 'cloud-key':
      return event.jobApproval
    case 'wallet-transfer':
      return event.paymentApproval
    case 'ai-access':
      return event.workApproval
    case 'domain-change':
      // Both authorizations are required. Mixed evidence needs local review.
      return event.hostApproval === event.changeApproval ? event.hostApproval : 'unknown'
    default:
      return null
  }
}

// Activity alone is insufficient for a shared finding. Keep authorization
// separate so an unresolved approval can generate a *private* follow-up.
function qualifies(event: Observation, times: number[]): boolean {
  const approval = approvalState(event)
  return (approval === null || approval === 'unapproved') && matchesActivity(event, times)
}

export function matchesActivity(event: Observation, times: number[]): boolean {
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
    case 'admin-grant':
      return event.standardToAdmin && event.grantedAnotherRole
    case 'mail-forwarding':
      return event.unfamiliarDevice && event.externalForwardingEnabled
    case 'file-encryption':
      return (
        event.encryptedFileCount >= 100 &&
        event.folderCount >= 3 &&
        event.folderCount <= event.encryptedFileCount
      )
    case 'domain-change':
      return event.recordChanged && event.confirmingResolvers >= 2
    case 'cloud-key':
      return event.newRegion && event.secretsRead >= 10
    case 'wallet-transfer':
      return event.newSpenderGranted && event.transferBySameSpender
    case 'ai-access':
      return event.broadReadGranted && event.restrictedDocumentsRead >= 50
    case 'new-destination':
    case 'post-update-process-chain':
      return true
  }
}
export interface PrivateFinding {
  kind: AlertKind
  supplierId: string
  softwareVersion: string | null
  destination: string | null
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
    softwareVersion: string | null
    destination: string | null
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
    // Service activity has no network destination or software version.
    // A malformed network observation must never fall back to service matching.
    const destination = 'destination' in event ? normalizeDomain(event.destination) : null
    if ('destination' in event && !destination) continue
    const softwareVersion = 'softwareVersion' in event ? event.softwareVersion : null
    const key = JSON.stringify([kind, event.supplierId, softwareVersion, destination])
    const group = groups.get(key) ?? {
      kind,
      supplierId: event.supplierId,
      softwareVersion,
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
