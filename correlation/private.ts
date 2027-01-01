import { policy } from './policy'
import { descriptions } from './evidence'
import {
  approvalState,
  matchesActivity,
  normalizeDomain,
  observationSchema,
  observationTimes,
  validSequence,
  type Observation,
} from './model'
import { isServiceKind, services } from './service-rules'

export interface PrivateBrief {
  scope: 'private'
  kind: Observation['kind']
  status: 'investigate' | 'verify-approval' | 'review-connection' | 'review-partial'
  title: string
  check: string
  supplierId: string
  softwareVersion: string | null
  destination: string | null
  firstAtMs: number
  lastAtMs: number
  eventCount: number
  historical: boolean
}

export function consistentCounts(event: Observation) {
  return (
    event.kind !== 'file-encryption' ||
    (event.folderCount <= event.encryptedFileCount &&
      (event.folderCount === 0) === (event.encryptedFileCount === 0))
  )
}

// Preserve less complete evidence for local review. These predicates never
// contribute to a network finding and never assert a successful attack.
function partial(e: Observation) {
  switch (e.kind) {
    case 'admin-grant':
      return e.standardToAdmin
    case 'mail-forwarding':
      return e.externalForwardingEnabled
    case 'file-encryption':
      return e.encryptedFileCount > 0 && e.folderCount > 0
    case 'domain-change':
      return e.recordChanged
    case 'cloud-key':
      return e.secretsRead > 0
    case 'wallet-transfer':
      return e.newSpenderGranted || e.transferBySameSpender
    case 'ai-access':
      return e.broadReadGranted || e.restrictedDocumentsRead > 0
    case 'approval-burst':
      return e.unfamiliarDevice && e.deniedAtMs.length > 0
    case 'unusual-upload':
      return e.newDestination && e.sentMB > 0 && e.sentMB >= 5 * e.typicalMB
    case 'regular-checkins':
      return e.newDestination && e.priorConnectionsAtMs.length >= 2
    default:
      return false
  }
}

function guidance(
  kind: Observation['kind'],
  unknown: boolean
): Pick<PrivateBrief, 'title' | 'status' | 'check'> {
  if (kind === 'new-destination')
    return {
      status: 'review-connection' as const,
      title: 'New connection only',
      check:
        'Confirm this destination with the supplier. Look for a preceding update and an unexpected program in your own records. A new address alone can be routine.',
    }
  const rule = isServiceKind(kind) ? services[kind] : descriptions[kind]
  if (unknown)
    return {
      status: 'verify-approval' as const,
      title: isServiceKind(kind) ? services[kind].area : rule.title,
      check: 'Authorization is unresolved. Check approval records. ' + rule.check,
    }
  return { status: 'investigate' as const, title: rule.title, check: rule.check }
}

/**
 * Read-only projection for ONE trusted company context. Callers authenticate
 * sources and bind the organization before invoking this. Never use this as
 * a release decision. A private supplier label or domain is untrusted data.
 * Historical evidence remains visible after the shared comparison window.
 */
export function privateBriefs(
  input: unknown,
  organizationId: string,
  nowMs: number
): PrivateBrief[] {
  if (
    typeof organizationId !== 'string' ||
    !organizationId.trim() ||
    organizationId.length > 128 ||
    !Number.isSafeInteger(nowMs) ||
    nowMs < 0 ||
    nowMs > 8_640_000_000_000_000
  )
    throw new Error('Invalid private review context')
  const parsed = observationSchema.array().max(1000).safeParse(input)
  if (!parsed.success) throw new Error('Invalid private observations')
  const seen = new Map<string, string>()
  const groups = new Map<string, PrivateBrief>()
  for (const event of parsed.data) {
    if (event.organizationId !== organizationId) throw new Error('Mixed organization input')
    const eventKey = JSON.stringify([event.collectorId, event.eventId])
    const fingerprint = JSON.stringify(event)
    if (seen.has(eventKey)) {
      if (seen.get(eventKey) !== fingerprint) throw new Error('Conflicting event identity')
      continue
    }
    seen.set(eventKey, fingerprint)
    const times = observationTimes(event)
    if (times.some((t) => t > nowMs) || !validSequence(event, times, policy))
      throw new Error('Invalid observation timing')
    const destination = 'destination' in event ? normalizeDomain(event.destination) : null
    if ('destination' in event && !destination) throw new Error('Invalid observation domain')
    const approval = approvalState(event)
    const full = matchesActivity(event, times)
    if (!consistentCounts(event)) throw Error('Inconsistent counts')
    if (approval === 'approved' || (!full && !partial(event))) continue
    const softwareVersion = 'softwareVersion' in event ? event.softwareVersion : null
    const firstAtMs = times[0]!
    const lastAtMs = times[times.length - 1]!
    const historical = firstAtMs <= nowMs - policy.windowMs
    const action = guidance(event.kind, approval === 'unknown')
    if (!full && approval !== 'unknown') {
      action.status = 'review-partial'
      action.check = 'Partial signal. Confirm timing and scope with the source. ' + action.check
    }
    const key = JSON.stringify([
      event.kind,
      event.supplierId,
      softwareVersion,
      destination,
      action.status,
      historical,
    ])
    const previous = groups.get(key)
    if (previous) {
      previous.eventCount++
      previous.firstAtMs = Math.min(previous.firstAtMs, firstAtMs)
      previous.lastAtMs = Math.max(previous.lastAtMs, lastAtMs)
    } else {
      groups.set(key, {
        scope: 'private',
        kind: event.kind,
        ...action,
        supplierId: event.supplierId,
        softwareVersion,
        destination,
        firstAtMs,
        lastAtMs,
        eventCount: 1,
        historical,
      })
    }
  }
  return [...groups.values()].sort(
    (a, b) => Number(a.historical) - Number(b.historical) || b.lastAtMs - a.lastAtMs
  )
}
