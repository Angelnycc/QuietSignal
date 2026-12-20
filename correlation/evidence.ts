import { z } from 'zod'
import {
  correlate,
  networkKinds,
  type AlertKind,
  normalizeDomain,
  policySchema,
  snapshotSchema,
  type PrivateFinding,
} from './model'

import { services, serviceKinds, isServiceKind } from './service-rules'

const id = z.string().min(1).max(128)
const approvedDomain = z
  .string()
  .refine((value) => normalizeDomain(value) !== null, 'Invalid approved domain')
export const disclosurePolicySchema = z
  .object({
    version: id,
    // Trusted policy configuration, not report-supplied names or destinations.
    recipients: z.array(id).max(100),
    suppliers: z
      .array(
        z
          .object({
            id,
            // Legacy policies stay limited to update reports. New permissions
            // also bind the signal to the specific approved supplier domain.
            signals: z
              .array(z.object({ kind: z.enum(networkKinds), domain: approvedDomain }).strict())
              .max(100)
              .optional(),
            displayName: z.string().min(1).max(100),
            approvedVersions: z.array(z.string().min(1).max(64)).min(1).max(100),
          })
          .strict()
      )
      .max(100),
    // An older saved policy cannot implicitly release a new rule.
    approvedServices: z.array(z.enum(serviceKinds)).max(serviceKinds.length).optional(),
    approvedDomains: z.array(approvedDomain).max(100),
    timeBucketMs: z.number().int().min(900_000).max(3_600_000),
  })
  .strict()
export type DisclosurePolicy = z.infer<typeof disclosurePolicySchema>

// The narrative is selected by the engine, never taken from an event.
export const descriptions = {
  'post-update-process-chain': {
    title: 'Suspicious software update',
    pattern: ['software-update', 'new-outbound-destination', 'unusual-child-process'],
    check:
      'Look for an update, a connection to this address and an unexpected program starting within 10 minutes of the update. Confirm the program with the supplier.',
  },
  'approval-burst': {
    title: 'Repeated sign-in prompts',
    pattern: ['five-or-more-denials', 'approval-on-unfamiliar-device', 'within-ten-minutes'],
    check:
      'Find five or more denied prompts followed by an approval from an unfamiliar device within 10 minutes. Ask the account owner through a separate channel whether they signed in.',
  },
  'regular-checkins': {
    title: 'Regular network check-ins',
    pattern: ['new-destination', 'six-connections', 'gaps-of-55-to-65-seconds'],
    check:
      'Look for six connections to this new address spaced 55 to 65 seconds apart. Check scheduled health checks and monitoring jobs before escalating.',
  },
  'unusual-upload': {
    title: 'Unusually large upload',
    pattern: [
      'new-destination',
      'at-least-500-MB',
      'at-least-five-times-normal-within-ten-minutes',
    ],
    check:
      'Check for uploads of at least 500 MB and five times the usual volume to this new address within 10 minutes. Confirm the destination and backup schedule with the data owner.',
  },
} as const
export interface EvidenceBrief {
  kind: AlertKind
  title: string
  rule?: string
  check: string
  synthetic: true
  disclosurePolicyVersion: string
  correlationPolicyVersion: string
  supplier: { name: string; version?: string }
  indicator: { kind: 'domain' | 'service-activity'; value: string }
  pattern: readonly string[]
  correlationWindow: { startMs: number; endMs: number; precision: 'coarse-search-window' }
  corroboration: { organizationsAtLeast: number; sequenceOrganizationsAtLeast: number }
  provenance: 'synthetic-fixture-source; authenticity-not-verified'
  assessment: 'investigation-lead; maliciousness-not-established'
  expiresAtMs: number
}

/** Internal release decision. Source identity is never part of the delivered brief. */
export function evaluateEvidenceReleases(
  snapshotInput: unknown,
  correlationPolicyInput: unknown,
  disclosurePolicyInput: unknown,
  recipientOrganizationId: string,
  nowMs: number
): Array<{ finding: PrivateFinding; brief: EvidenceBrief }> {
  const snapshot = snapshotSchema.parse(snapshotInput)
  const correlationPolicy = policySchema.parse(correlationPolicyInput)
  const disclosure = disclosurePolicySchema.parse(disclosurePolicyInput)
  const recipient = snapshot.members.find((m) => m.organizationId === recipientOrganizationId)
  if (
    !recipient?.active ||
    nowMs < recipient.validFromMs ||
    nowMs >= recipient.expiresAtMs ||
    !disclosure.recipients.includes(recipientOrganizationId)
  ) {
    throw new Error('Recipient is not eligible for evidence sharing')
  }
  if (new Set(disclosure.suppliers.map((s) => s.id)).size !== disclosure.suppliers.length) {
    throw new Error('Disclosure policy contains duplicate supplier identities')
  }
  const domains = new Set(disclosure.approvedDomains.map((d) => normalizeDomain(d)!))
  const suppliers = new Map(disclosure.suppliers.map((s) => [s.id, s]))
  const sharingMembers = new Set(
    snapshot.members.filter((m) => m.shareEvidenceWithConsortium).map((m) => m.organizationId)
  )
  // Recompute corroboration from consented, approved evidence. Suppressed
  // contributors or indicators must not prop up a released brief's threshold.
  const approvedSnapshot = {
    ...snapshot,
    observations: snapshot.observations.filter((event) => {
      if (!sharingMembers.has(event.organizationId)) return false
      if ('startedAtMs' in event) {
        return (
          disclosure.approvedServices?.includes(event.kind) === true &&
          services[event.kind].id === event.supplierId
        )
      }
      const supplier = suppliers.get(event.supplierId)
      const domain = normalizeDomain(event.destination)
      return (
        supplier &&
        supplier.approvedVersions.includes(event.softwareVersion) &&
        domain &&
        domains.has(domain) &&
        (supplier.signals === undefined
          ? event.kind === 'new-destination' || event.kind === 'post-update-process-chain'
          : supplier.signals.some(
              (signal) =>
                signal.kind ===
                  (event.kind === 'new-destination' ? 'post-update-process-chain' : event.kind) &&
                normalizeDomain(signal.domain) === domain
            ))
      )
    }),
  }
  // Validate the full snapshot first, so filtering cannot conceal conflicting
  // event identifiers or an invalid enrollment roster.
  correlate(snapshot, correlationPolicy, nowMs)
  const result = correlate(approvedSnapshot, correlationPolicy, nowMs)
  return result.privateFindings.map((finding) => {
    const detail = isServiceKind(finding.kind) ? services[finding.kind] : descriptions[finding.kind]
    let supplier: EvidenceBrief['supplier']
    let indicator: EvidenceBrief['indicator']
    if ('area' in detail) {
      supplier = { name: detail.name }
      indicator = { kind: 'service-activity', value: detail.area }
    } else {
      if (!finding.destination || !finding.softwareVersion)
        throw new Error('Network evidence incomplete')
      supplier = {
        name: suppliers.get(finding.supplierId)!.displayName,
        version: finding.softwareVersion,
      }
      indicator = { kind: 'domain', value: finding.destination }
    }
    return {
      finding,
      brief: {
        synthetic: true,
        disclosurePolicyVersion: disclosure.version,
        correlationPolicyVersion: correlationPolicy.version,
        supplier,
        indicator,
        ...('rule' in detail ? { rule: detail.rule } : {}),
        kind: finding.kind,
        title: detail.title,
        pattern: detail.pattern,
        check: detail.check,
        // This is a coarse search interval containing the evaluation window,
        // not a claim about exact first/last event times.
        correlationWindow: {
          startMs:
            Math.floor((nowMs - correlationPolicy.windowMs) / disclosure.timeBucketMs) *
            disclosure.timeBucketMs,
          endMs: Math.ceil(nowMs / disclosure.timeBucketMs) * disclosure.timeBucketMs,
          precision: 'coarse-search-window',
        },
        corroboration: {
          organizationsAtLeast: correlationPolicy.minimumOrganizations,
          sequenceOrganizationsAtLeast:
            finding.kind === 'post-update-process-chain'
              ? correlationPolicy.minimumSequenceOrganizations
              : correlationPolicy.minimumOrganizations,
        },
        provenance: 'synthetic-fixture-source; authenticity-not-verified',
        assessment: 'investigation-lead; maliciousness-not-established',
        expiresAtMs: Math.min(
          nowMs + correlationPolicy.alertTtlMs,
          snapshot.createdAtMs + correlationPolicy.maxSnapshotAgeMs,
          finding.evidenceExpiresAtMs,
          recipient.expiresAtMs
        ),
      },
    }
  })
}

/** Public projection: internal finding identities and exact counts stay inside processing. */
export function buildEvidenceBriefs(
  snapshotInput: unknown,
  correlationPolicyInput: unknown,
  disclosurePolicyInput: unknown,
  recipientOrganizationId: string,
  nowMs: number
): EvidenceBrief[] {
  return evaluateEvidenceReleases(
    snapshotInput,
    correlationPolicyInput,
    disclosurePolicyInput,
    recipientOrganizationId,
    nowMs
  ).map((release) => release.brief)
}
