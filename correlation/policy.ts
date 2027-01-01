import type { Policy } from './model'

export const policy: Policy = {
  version: 'supplier-patterns-v3',
  minimumOrganizations: 3,
  minimumSequenceOrganizations: 2,
  windowMs: 1_800_000,
  maxSequenceSpanMs: 600_000,
  maxSnapshotAgeMs: 60_000,
  alertTtlMs: 300_000,
}
