import type { Scenario } from '../demo/fixtures'

// These are teaching stories, never inputs to the release decision. Only the
// approved output of the matching fixture can supply the example download.
type Case = {
  id: Scenario
  link: string
  label: string
  title: string
  story: string
  observations: [update: string | null, connection: string, launch: string | null]
  reason: string
  action: string
  context: string
  source: string
  href: string
}
export const examples: Case[] = [
  {
    id: 'correlated',
    link: 'suspicious-update',
    label: 'A suspicious update',
    title: 'Three companies flag the same update',
    story:
      'An online store uses MaintenanceTool to keep its checkout servers up to date. It usually runs in the background. After an update, it opens a command window that nobody asked for. Did other customers see one too?',
    observations: [
      'A store, a hospital and a digital wallet provider each install version 4.2.1.',
      'A minute later, the tool contacts an address it hasn’t used before.',
      'A minute after connecting, the tool opens an unexpected command window at each company.',
    ],
    reason:
      'Three companies reported MaintenanceTool 4.2.1 contacting the same new address in the last 30 minutes. At least two must also report an update before the connection and an unexpected program launch within 10 minutes of the update. All three did, in just two minutes each.',
    action: '',
    context:
      'The SolarWinds incident showed how a single software supplier could put many organizations at risk. This fictional case illustrates why teams might compare observations. The product, timing and sharing rules are invented.',
    source: 'Read the U.S. Government Accountability Office report on SolarWinds',
    href: 'https://www.gao.gov/products/gao-22-104746',
  },
  {
    id: 'duplicate-reports',
    link: 'repeated-alerts',
    label: '50 alerts at one store',
    title: 'One retailer gets 50 alerts',
    story:
      'A retailer installs MaintenanceTool 4.2.1 across its stores. Its security team receives 50 alerts, all from locations the retailer owns.',
    observations: [
      'The retailer installs version 4.2.1 in its stores.',
      'The tool contacts a new address a minute later.',
      'The tool starts an unexpected program a minute after connecting.',
    ],
    reason:
      'All 50 alerts count as one company. QuietSignal needs three different companies to report the same version contacting the same address within 30 minutes. Repeated alerts at one retailer can’t tell us whether other companies are affected.',
    action:
      'Check which stores installed version 4.2.1. Ask the supplier whether the update was supposed to start that program. The retailer can investigate without waiting for another company.',
    context:
      'CrowdStrike documented how one faulty update caused Windows systems to crash in July 2024. One rollout can affect many devices. The retailer and its 50 alerts are fictional.',
    source: 'Read CrowdStrike’s review of the July 2024 update',
    href: 'https://www.crowdstrike.com/en-us/blog/falcon-content-update-preliminary-post-incident-report/',
  },
  {
    id: 'benign-overlap',
    link: 'cloud-address',
    label: 'A new cloud address',
    title: 'Three companies see a new cloud address',
    story:
      'In the last 30 minutes, three companies saw MaintenanceTool 4.2.1 contact the same unfamiliar internet address. The supplier may have added a server during routine maintenance. What else did the companies see?',
    observations: [null, 'All three companies report the same new address.', null],
    reason:
      'The connection is the only event anyone reported. To issue a brief, QuietSignal needs at least two companies to report an update before the connection and an unexpected program launch afterward. At each company, the program must start within 10 minutes of the update.',
    action:
      'Check the supplier’s list of new server addresses. If the address isn’t listed, ask the supplier about it and check your own logs for a recent update or an unexpected program.',
    context:
      'Microsoft publishes changes to the addresses used by Microsoft 365. A new address can be part of routine maintenance. The service in this story is fictional.',
    source: 'See how Microsoft announces new service addresses',
    href: 'https://learn.microsoft.com/en-us/microsoft-365/enterprise/urls-and-ip-address-ranges?view=o365-worldwide',
  },
  {
    id: 'expired',
    link: 'late-reports',
    label: 'Reports arrive late',
    title: 'An outage delays the reports',
    story:
      'Three companies saw MaintenanceTool 4.2.1 connect to a new address and start an unexpected program. A network outage delayed their reports. By the time QuietSignal receives them, even the most recent event is 33 minutes old.',
    observations: [
      '35 minutes ago, the companies installed version 4.2.1.',
      '34 minutes ago, the tool contacted a new address.',
      '33 minutes ago, it started an unexpected program.',
    ],
    reason:
      'QuietSignal counts events from the last 30 minutes, measured from when they happened. The reports arrived just now, but the program started three minutes before that window opened.',
    action:
      'Review the activity from 35 to 33 minutes ago. Then check for fresh connections to the same address since service returned. A late report can still matter to your team.',
    context:
      'Microsoft documents how Azure Monitor can hold data during a connection outage and send it afterward. The outage and the 33-minute delay in this example are fictional.',
    source: 'Read about delayed reports in Azure Monitor',
    href: 'https://learn.microsoft.com/en-us/azure/azure-monitor/agents/agent-settings',
  },
  {
    id: 'revoked-member',
    link: 'partner-leaves',
    label: 'A partner leaves',
    title: 'A partner leaves before the brief is ready',
    story:
      'A store, a hospital and a wallet provider each see MaintenanceTool 4.2.1 contact a new address and start an unexpected program. The wallet provider leaves the sharing group before QuietSignal reviews the reports.',
    observations: [
      'A store, a hospital and a digital wallet provider each install version 4.2.1.',
      'The tool contacts the same new address at each company.',
      'Within two minutes of the update, the tool starts an unexpected program.',
    ],
    reason:
      'Only two current members can contribute. QuietSignal excludes the former partner’s report, leaving the store and the hospital one company short of the three needed to create a brief.',
    action:
      'Confirm which partners still have access. Your team can review its own logs now. Removing a partner prevents future access but cannot recall reports it already downloaded.',
    context:
      'Microsoft’s guidance on reviewing guest access describes removing outside partners when a collaboration ends. This example applies that idea to a fictional sharing group.',
    source: 'Read Microsoft’s guidance on reviewing partner access',
    href: 'https://learn.microsoft.com/en-us/entra/id-governance/access-reviews-external-users',
  },
]
