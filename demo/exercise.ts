import { privateBriefs } from '../correlation/private'
import { buildEvidenceBriefs } from '../correlation/evidence'
import { policy, disclosurePolicy } from '../correlation/defaults'
import { observationSchema, type Snapshot } from '../correlation/model'
import { comparison, fixture, type Scenario } from './fixtures'

// Build-time only. The page receives decision labels and checks for invented
// cases, never the test enrollment, observations or private records themselves.
export function exercise(scenario: Scenario, now: number) {
  const snapshot = fixture(scenario, now)
  const actor = snapshot.members[0]!.organizationId
  const evaluate = (sample: Snapshot) => {
    const own = sample.observations.filter((o) => o.organizationId === actor)
    const result = privateBriefs(own, actor, now)[0]
    const release = [1, 2, 3].map((n) => {
      const included = new Set(sample.members.slice(0, n).map((m) => m.organizationId))
      const observations = sample.observations.filter((o) => included.has(o.organizationId))
      return (
        buildEvidenceBriefs({ ...sample, observations }, policy, disclosurePolicy, actor, now)
          .length === 1
      )
    })
    return {
      local: result
        ? {
            status: result.status,
            title: result.title,
            check: result.check,
            historical: result.historical,
          }
        : null,
      release,
    }
  }
  const pending =
    comparison(scenario).rule === scenario && 'startedAtMs' in snapshot.observations[0]!
      ? evaluate({
          ...snapshot,
          observations: snapshot.observations.map((o) =>
            observationSchema.parse(
              Object.fromEntries(
                Object.entries(o).map(([key, value]) => [
                  key,
                  key.endsWith('Approval') ? 'unknown' : value,
                ])
              )
            )
          ),
        })
      : null
  return { standard: evaluate(snapshot), pending }
}
