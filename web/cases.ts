import type { Scenario } from '../demo/fixtures'

// These are teaching stories, never inputs to the release decision. Only the
// approved output of the matching fixture can supply the example download.
type Case = {
  id: Scenario
  label: string
  title: string
  story: string
  reason: string
  action: string
  context: string
  source: string
  href: string
}
export const examples: Case[] = [
  {
    id: 'correlated',
    label: 'A suspicious update',
    title: 'An update starts a program nobody expected',
    story:
      'An online store installs MaintenanceTool 4.2.1. Minutes later, the tool contacts a new address and starts an unfamiliar program. A hospital and a digital wallet provider report the same pattern.',
    reason:
      'Three companies reported the same version and address in the last 30 minutes. At least two saw all three steps. With permission to share, QuietSignal creates one brief for your team.',
    action: '',
    context:
      'The SolarWinds incident showed how a single software supplier could put many organizations at risk. This fictional case illustrates why teams might compare observations. The product, timing and sharing rules are invented.',
    source: 'Read the U.S. Government Accountability Office report on SolarWinds',
    href: 'https://www.gao.gov/products/gao-22-104746',
  },
  {
    id: 'duplicate-reports',
    label: '50 alerts at one store',
    title: 'One retailer gets 50 alerts after an update',
    story:
      'A retailer rolls out the same update across its stores. Its security team gets 50 reports in minutes. They all come from the same company.',
    reason:
      'The 50 reports count as one company. Two other companies would need to independently report a match before QuietSignal could create a brief.',
    action:
      'Check which stores received the update and compare their behavior with the supplier’s release notes. Your team can investigate now, even without a shared warning.',
    context:
      'CrowdStrike documented how one faulty update caused Windows systems to crash in July 2024. One rollout can affect many devices. The retailer and its 50 alerts are fictional.',
    source: 'Read CrowdStrike’s review of the July 2024 update',
    href: 'https://www.crowdstrike.com/en-us/blog/falcon-content-update-preliminary-post-incident-report/',
  },
  {
    id: 'benign-overlap',
    label: 'A new cloud address',
    title: 'Three companies notice an unfamiliar address',
    story:
      'A cloud service starts using a new address. Three customers see their software connect to it. None reports an unexpected program starting.',
    reason:
      'The address matches, but no company saw all three steps. At least two companies must see the full sequence before QuietSignal can create a brief.',
    action:
      'Check the supplier’s list of planned changes. If it does not explain the address, ask the supplier and review your own activity.',
    context:
      'Microsoft publishes changes to the addresses used by Microsoft 365. A new address can be part of routine maintenance. The service in this story is fictional.',
    source: 'See how Microsoft announces new service addresses',
    href: 'https://learn.microsoft.com/en-us/microsoft-365/enterprise/urls-and-ip-address-ranges?view=o365-worldwide',
  },
  {
    id: 'expired',
    label: 'Reports arrive late',
    title: 'A delayed batch looks like a new incident',
    story:
      'A network outage delays reports from three companies. When the connection returns, the newest event in the batch is already 33 minutes old.',
    reason:
      'QuietSignal looks at when events happened. These events fall outside the last 30 minutes, so they cannot trigger a new brief.',
    action:
      'Review the earlier activity in your own records. Check whether the behavior continued after the connection returned.',
    context:
      'Microsoft documents how Azure Monitor can hold data during a connection outage and send it afterward. The outage and the 33-minute delay in this example are fictional.',
    source: 'Read about delayed reports in Azure Monitor',
    href: 'https://learn.microsoft.com/en-us/azure/azure-monitor/agents/agent-settings',
  },
  {
    id: 'revoked-member',
    label: 'A partner leaves',
    title: 'One of three partners is no longer a member',
    story:
      'Three partners reported the same activity. Before QuietSignal checks whether to share it, one partner’s agreement ends and the group removes its access.',
    reason:
      'Only two current members remain. Without a third eligible company, QuietSignal cannot create a new brief.',
    action:
      'Review the reports your team owns and confirm the current membership list. Removing access cannot recall a copy that someone already downloaded.',
    context:
      'Microsoft’s guidance on reviewing guest access describes removing outside partners when a collaboration ends. This example applies that idea to a fictional sharing group.',
    source: 'Read Microsoft’s guidance on reviewing partner access',
    href: 'https://learn.microsoft.com/en-us/entra/id-governance/access-reviews-external-users',
  },
]
