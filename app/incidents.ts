import { correlate, type Observation, type PrivateFinding } from '../correlation/model'
import { privateBriefs, consistentCounts } from '../correlation/private'
import { disclosurePolicySchema, evaluateEvidenceReleases } from '../correlation/evidence'
import { policy } from '../correlation/defaults'
import { PilotStore, sessionPrincipal, type SessionRow } from './store'

// Keep v1 IDs and reviews for audit only. Fresh consented evidence for the
// same pattern in the same run cannot inherit the old review or first-seen time.
function incidentIdentity(finding: PrivateFinding) {
  const identity = ['admission-consent/v2', finding.supplierId]
  if (finding.destination === null || finding.softwareVersion === null)
    return [...identity, finding.kind]
  const base = [...identity, finding.softwareVersion, finding.destination]
  return finding.kind === 'post-update-process-chain' ? base : [...base, finding.kind]
}

/** Incident identity and delivery projection; HTTP authentication stays in PilotApi. */
export class IncidentService {
  constructor(private readonly store: PilotStore) {}

  disclosure() {
    return disclosurePolicySchema.parse(JSON.parse(this.store.meta('disclosure')!))
  }

  refresh(now: number) {
    const run = this.store.meta('active_run')
    if (!run) return
    for (const finding of correlate(this.store.snapshot(now), policy, now).privateFindings) {
      this.store.incident(run, incidentIdentity(finding), now)
    }
  }

  // This projection only consumes the caller's admitted observations. It must
  // never depend on shared incident creation, participation or recipient grants.
  own(session: SessionRow, now: number) {
    const id = session.organization_id
    if (session.role !== 'participant' || !id) throw new Error('Participant required')
    const member = this.store.member(id)
    if (!member?.active || member.valid_from > now || member.expires_at <= now)
      throw new Error('Inactive participant')
    const activeRun = this.store.meta('active_run')
    const rows = this.store.db
      .query(
        'SELECT o.payload, c.active FROM observations o JOIN collectors c ON c.id=o.collector_id AND c.organization_id=o.organization_id WHERE o.run_id=? AND o.organization_id=? ORDER BY o.received_at,o.collector_id,o.event_id LIMIT 1001'
      )
      .all(activeRun, id) as { payload: string; active: number }[]
    if (rows.length > 1000) throw new Error('Snapshot capacity exceeded')
    // Before v2, an observation could have impossible file and folder counts.
    const observations = rows
      .filter((r) => r.active)
      .map((r) => JSON.parse(r.payload) as Observation)
      .filter(consistentCounts)
    return {
      schemaVersion: 'quietsignal-private/v1',
      scope: 'private',
      synthetic: true,
      asOfMs: now,
      activeRun,
      observations: observations.length,
      excluded: rows.length - observations.length,
      briefs: privateBriefs(observations, id, now),
    }
  }

  visible(session: SessionRow, now: number) {
    const disclosure = this.disclosure()
    const snapshot = this.store.snapshot(now)
    const recipients =
      session.role === 'participant' ? [session.organization_id!] : disclosure.recipients
    // An operator preview uses a currently eligible recipient's release rules.
    const recipient = recipients.find(
      (id) =>
        disclosure.recipients.includes(id) &&
        snapshot.members.some(
          (m) => m.organizationId === id && m.active && m.validFromMs <= now && m.expiresAtMs > now
        )
    )
    if (!recipient) return []
    const releases = evaluateEvidenceReleases(snapshot, policy, disclosure, recipient, now)
    const run = this.store.meta('active_run') ?? ''
    return releases.flatMap(({ finding, brief }) => {
      const incident = this.store.findIncident(run, incidentIdentity(finding))
      if (!incident) return []
      const review = this.store.db
        .query('SELECT reviewed_at FROM reviews WHERE incident_id=? AND principal=?')
        .get(incident.id, sessionPrincipal(session)) as { reviewed_at: number } | null
      return [
        {
          id: incident.id,
          firstRecognizedAtMs: incident.first_seen,
          reviewStatus: review ? 'acknowledged' : 'new',
          collectorVerification:
            'Ed25519 registered-key signatures checked on admission; event truth is not established',
          reviewedAtMs: review?.reviewed_at ?? null,
          operatorPreview: session.role === 'operator',
          brief,
        },
      ]
    })
  }
}
