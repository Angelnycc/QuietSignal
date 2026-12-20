import { serviceExamples } from './service-cases'
import type { Scenario } from '../demo/fixtures'

// These are teaching stories, never inputs to the release decision. Only the
// approved output of the matching fixture can supply the example download.
export type Case = {
  id: Scenario
  link: string
  label: string
  title: string
  story: string
  withheld?: string
  headings?: [string, string, string]
  observations: [string | null, string, string | null]
  reason: string
  action: string
  context: string
  source: string
  href: string
}
export const examples: Case[] = [
  {
    id: 'approval-burst',
    link: 'sign-in-prompts',
    label: 'Repeated sign-in prompts',
    title: 'Five sign-in requests denied. The sixth gets through.',
    story:
      'A hospital employee gets a string of phone prompts to approve a sign-in they didn’t start. Five are denied. Then the sign-in service lets an unfamiliar device in. Did the employee sign in, or did someone else get access?',
    headings: ['Repeated requests', 'Approval', 'Unfamiliar device'],
    observations: [
      'At each company, one account rejects five requests from Gatehouse 3.8.1.',
      'Five minutes after the first denial, the next request is approved.',
      'The approval lets in a device the account hasn’t used before.',
    ],
    reason:
      'Three companies using Gatehouse 3.8.1 reported this at the same sign-in service in the last 30 minutes. At each company, at least five denials were followed by an approval on an unfamiliar device within 10 minutes. Someone could be trying to wear users down with repeated prompts.',
    action: '',
    context:
      'Microsoft describes how repeated sign-in prompts can pressure someone into approving a request. A user switching phones could also explain the unfamiliar device. The counts, software and timing here are fictional.',
    source: 'Read Microsoft’s explanation of sign-in fatigue',
    href: 'https://learn.microsoft.com/en-us/security/zero-trust/sfi/phishing-resistant-mfa',
  },
  {
    id: 'regular-checkins',
    link: 'network-check-ins',
    label: 'Regular network check-ins',
    title: 'Why is a server calling out every minute?',
    story:
      'An online store sees its checkout server contact a new internet address every minute, even when no one is shopping. It could be a routine health check or a program quietly checking in for instructions.',
    headings: ['New address', 'Regular timing', 'Other companies'],
    observations: [
      'RelayDesk 2.6.3 opens a connection to an address the store hasn’t seen before.',
      'It connects six times in five minutes. Each gap lasts exactly one minute.',
      'A hospital and a wallet provider see the same timing, software version and address.',
    ],
    reason:
      'Three companies saw six connections to the same new address from RelayDesk 2.6.3 in the last 30 minutes. Every gap was between 55 and 65 seconds. That regular timing is worth checking even if nobody installed an update.',
    action: '',
    context:
      'Microsoft Sentinel looks for recurring gaps between network connections, often called beaconing. A steady rhythm alone cannot establish that someone is watching a network. Our six-connection rule is an example.',
    source: 'Read how Microsoft Sentinel spots recurring connections',
    href: 'https://learn.microsoft.com/en-us/azure/sentinel/anomalies-reference',
  },
  {
    id: 'unusual-upload',
    link: 'large-upload',
    label: 'Unusually large upload',
    title: 'Eight times the usual data goes to a new address',
    story:
      'A wallet provider’s file service normally sends about 100 megabytes in eight minutes. Today it sends 800 to an address it has never used. Was a backup moved, or did someone copy data out?',
    headings: ['Usual traffic', 'Sudden jump', 'New destination'],
    observations: [
      'Each company normally sends 100 MB in a comparable eight-minute period.',
      'The three companies report 800, 900 and 1,000 MB in eight minutes.',
      'All three transfers come from HarborSync 5.1.0 and go to the same new address.',
    ],
    reason:
      'Three companies reported these uploads in the last 30 minutes. Each sent at least 500 MB and at least five times its usual volume within 10 minutes to the same new address. QuietSignal can flag the transfer without inspecting a single file.',
    action: '',
    context:
      'Microsoft documents why a spike in data sent to a previously unseen address deserves review. The sample volumes and thresholds here illustrate one possible rule. A scheduled backup may be legitimate.',
    source: 'Read Microsoft’s examples of unusual data transfers',
    href: 'https://learn.microsoft.com/en-us/azure/sentinel/fusion-scenario-reference',
  },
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
    title: 'Fifty upload alerts come from one store',
    story:
      'A store sees HarborSync 5.1.0 send 800 MB to a new address in eight minutes. Its security tools report that transfer 50 times. Should every company using HarborSync get a warning?',
    headings: ['Usual traffic', 'One upload', 'Repeated alerts'],
    observations: [
      'The store normally sends 100 MB in eight minutes.',
      'This upload is eight times as large and goes to an unfamiliar address.',
      'All 50 reports describe one transfer at the same store.',
    ],
    reason:
      'All 50 alerts count as one company. A shared brief requires at least three companies to report unusually large uploads from the same version to the same new address in the last 30 minutes.',
    action:
      'Review the store’s file transfer history now. Check whether the destination is an approved backup service. You can investigate one company’s alert without waiting for the others.',
    context:
      'Microsoft’s incident management guidance explains how related alerts can belong to one incident. The retailer and the 50 reports here are fictional.',
    source: 'Read about grouping related security alerts',
    href: 'https://learn.microsoft.com/en-us/defender-xdr/incident-queue',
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
    title: 'A network outage delays the reports',
    story:
      'Three companies see RelayDesk 2.6.3 contact the same new address every minute. An outage prevents their monitoring services from sending the reports to QuietSignal until now.',
    headings: ['First connection', 'Steady rhythm', 'Last connection'],
    observations: [
      'The first connection happened 38 minutes ago at each company.',
      'Each company recorded six connections spaced one minute apart.',
      'The last connection happened 33 minutes ago.',
    ],
    reason:
      'QuietSignal counts events from the last 30 minutes, measured from when they happened. Even the most recent connection falls outside that period. A delayed report can’t turn an old connection into a new one.',
    action:
      'Check the connections from 38 to 33 minutes ago against scheduled jobs. Look for any new connections since reporting resumed.',
    context:
      'Microsoft documents how Azure Monitor can hold data during a connection outage and send it afterward. The outage and the 33-minute delay in this example are fictional.',
    source: 'Read about delayed reports in Azure Monitor',
    href: 'https://learn.microsoft.com/en-us/azure/azure-monitor/agents/agent-settings',
  },
  {
    id: 'revoked-member',
    link: 'partner-leaves',
    label: 'A partner leaves',
    title: 'A partner leaves before the sign-in brief is ready',
    story:
      'A store, a hospital and a wallet provider each report repeated sign-in prompts in Gatehouse 3.8.1. The wallet provider leaves the sharing group before QuietSignal reviews its report.',
    headings: ['Repeated requests', 'Approval', 'Membership check'],
    observations: [
      'At each company, one account denies five sign-in requests.',
      'Within five minutes, an unfamiliar device gets access.',
      'The wallet provider is no longer a member. Its report can’t count.',
    ],
    reason:
      'Only two current members can contribute. QuietSignal needs three to report the suspicious sign-ins at the same service in the last 30 minutes before it can create a brief.',
    action:
      'Ask the people whose accounts were used if they approved the sign-ins. Review access for former partners. Removing access can’t recall a brief someone already downloaded.',
    context:
      'Microsoft’s guidance on reviewing guest access describes removing outside partners when a collaboration ends. This example applies that idea to a fictional sharing group.',
    source: 'Read Microsoft’s guidance on reviewing partner access',
    href: 'https://learn.microsoft.com/en-us/entra/id-governance/access-reviews-external-users',
  },
  ...serviceExamples,
]
