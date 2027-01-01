import { serviceKinds } from './service-rules'
import type { DisclosurePolicy } from './evidence'

export { policy } from './policy'
// Explicit operator-approved synthetic release policy. This does not classify
// arbitrary domains as public or grant access to real users.
export const disclosurePolicy: DisclosurePolicy = {
  version: 'synthetic-evidence-sharing-v3',
  recipients: ['demo-alpha', 'demo-bravo', 'demo-charlie'],
  approvedServices: [...serviceKinds],
  suppliers: [
    {
      id: 'demo-maintenance-vendor',
      displayName: 'Demo MaintenanceTool',
      approvedVersions: ['4.2.1'],
    },
    {
      id: 'demo-login',
      displayName: 'Demo Gatehouse',
      approvedVersions: ['3.8.1'],
      signals: [{ kind: 'approval-burst', domain: 'login.gatehouse.example' }],
    },
    {
      id: 'demo-monitor',
      displayName: 'Demo RelayDesk',
      approvedVersions: ['2.6.3'],
      signals: [{ kind: 'regular-checkins', domain: 'pulse.relaydesk.example' }],
    },
    {
      id: 'demo-files',
      displayName: 'Demo HarborSync',
      approvedVersions: ['5.1.0'],
      signals: [{ kind: 'unusual-upload', domain: 'vault.harborsync.example' }],
    },
  ],
  approvedDomains: [
    'relay.supplier-incident.example',
    'login.gatehouse.example',
    'pulse.relaydesk.example',
    'vault.harborsync.example',
  ],
  timeBucketMs: 900_000,
}
