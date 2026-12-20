import { services, type ServiceKind } from '../correlation/service-rules'
import { comparison } from '../demo/fixtures'
import type { Case } from './cases'

type Story = {
  kind: ServiceKind
  title: string
  story: string
  headings: [string, string, string]
  first: string
  second: string
  concern: string
  approved: string
  comparisonStory: string
  withheld: string
  safeTitle: string
  difference: string
  followUp: string
  context: string
  source: string
  href: string
}

const stories: Story[] = [
  {
    kind: 'admin-grant',
    comparisonStory:
      'A hospital needs overnight coverage. A help desk worker gets administrator rights at the start of the shift and gives a colleague a new role four minutes later.',
    withheld: 'employee names, account IDs and copies of access requests',
    title: 'A new administrator gives someone else access',
    story:
      'A help desk account at a hospital normally resets passwords. Today it gains administrator rights in Northpass Directory. Four minutes later it gives a second account a new role.',
    headings: ['New privileges', 'Second account', 'Approval check'],
    first: 'An ordinary account becomes an administrator.',
    second: 'Four minutes later, it gives another account a role.',
    concern: 'The access team confirms that nobody approved the promotion.',
    approved: 'The access team finds a signed request covering the temporary promotion.',
    safeTitle: 'The help desk was covering an approved shift',
    difference:
      'Each organization confirms that its access team approved the promotion. The speed of the second change alone doesn’t establish misuse.',
    followUp:
      'Check that the temporary role expires at the end of the shift and that the second account received only the access it needed.',
    context:
      'Microsoft documents how to review changes to administrator roles and who made them. The accounts and timing here are fictional.',
    source: 'See Microsoft’s guide to role changes',
    href: 'https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/pim-how-to-use-audit-log',
  },
  {
    kind: 'mail-forwarding',
    comparisonStory:
      'An employee signs in from a replacement laptop and sets up a rule to send incoming invoices to a company archive hosted outside the business.',
    withheld: 'employee identities, email addresses, subject lines and message contents',
    title: 'A copy of every invoice starts leaving the company',
    story:
      'A retailer’s accounts team gets a sign-in notice for an unfamiliar device. Four minutes later, a new mailbox rule sends a copy of incoming invoices to an outside address. The employee might have lost control of the account.',
    headings: ['New device', 'Mail forwarding', 'Recipient check'],
    first: 'An unfamiliar device signs in to an employee mailbox.',
    second: 'Four minutes later, the mailbox begins forwarding mail outside the company.',
    concern: 'The mail team confirms the recipient is outside its approved list.',
    approved: 'The mail team confirms the recipient is its approved invoice archive.',
    safeTitle: 'The invoices are going to an approved archive',
    difference:
      'All three mail teams verify that forwarding goes to an authorized archive. The unfamiliar sign-ins still deserve a local check.',
    followUp:
      'Ask each employee about the device through a separate channel and check that only the intended messages reach the archive.',
    context:
      'Microsoft explains how external forwarding can expose messages and how analysts assess suspicious rules. These events do not identify who controlled the mailbox.',
    source: 'Read Microsoft’s guide to suspicious forwarding',
    href: 'https://learn.microsoft.com/en-us/defender-xdr/alert-grading-playbook-inbox-forwarding-rules',
  },
  {
    kind: 'file-encryption',
    comparisonStory:
      'A hospital is upgrading how it protects scheduling files. Its storage tool rewrites the same 240 files in six folders in four minutes. The team checks the maintenance plan.',
    withheld: 'patient names, device names, folder paths and file contents',
    title: '240 files change in four minutes',
    story:
      'A hospital team suddenly can’t open scheduling files on a shared drive. The changes look like encryption. A planned security upgrade can look similar, so the team checks what was scheduled.',
    headings: ['Files changed', 'Spread', 'Scheduled work'],
    first: 'One process rewrites 240 files in a way that looks like encryption.',
    second: 'The changes reach six folders in four minutes.',
    concern: 'The storage team confirms that no approved job covers those changes.',
    approved: 'The storage team confirms the process matches a planned encryption job.',
    safeTitle: 'A planned upgrade explains the file changes',
    difference:
      'All three storage teams match the process and folders to approved work. The rapid changes meet the size and time limits, but the approved jobs explain them.',
    followUp:
      'Confirm the job stayed within the approved folders and that the team can open the files. Investigate any unexpected failures immediately.',
    context:
      'CISA’s ransomware guidance describes how file access can be disrupted. The counts and time limits here are examples. A real incident may involve fewer files or different warning signs.',
    source: 'Read CISA’s ransomware guide',
    href: 'https://www.cisa.gov/sites/default/files/2025-03/StopRansomware-Guide%20508.pdf',
  },
  {
    kind: 'domain-change',
    comparisonStory:
      'A retailer moves checkout to a new hosting provider. Customers keep using the same web address, but their browsers now reach a different server.',
    withheld: 'customer domains, server addresses and administrator identities',
    title: 'The checkout website points to a different server',
    story:
      'A store’s web address still looks right in the browser, but its routing record now directs visitors to a different server. The team checks the Domain Name System (DNS), the directory that connects a website name to a server.',
    headings: ['Record changed', 'Two lookups', 'Hosting check'],
    first: 'The website’s routing record changes in Waymark DNS.',
    second: 'Within four minutes, two separate lookup services see the change.',
    concern: 'The new host is unapproved. The site owner confirms there was no authorized move.',
    approved: 'The new host and the timing match a move the site owner approved.',
    safeTitle: 'A planned hosting move explains the new server',
    difference:
      'Each site owner confirms the hosting change was authorized and the new server is approved. Two lookups confirm the destination. The change request explains why it changed.',
    followUp:
      'Compare the live address with the migration plan and confirm the checkout page is running on the intended host.',
    context:
      'CISA describes how unauthorized changes to DNS records can redirect traffic. This case compares changes at the same provider. Each company keeps its website and server addresses private.',
    source: 'Read CISA’s guidance on DNS tampering',
    href: 'https://www.cisa.gov/sites/default/files/publications/CISAInsights-Cyber-MitigateDNSInfrastructureTampering_S508C.pdf',
  },
  {
    kind: 'cloud-key',
    comparisonStory:
      'A payment service moves a scheduled job to a second region. The job uses an existing key to read 18 stored secrets before replacing them.',
    withheld: 'access keys, account numbers, secret names and secret values',
    title: 'A cloud key reads 18 stored secrets from a new region',
    story:
      'A payment service uses a cloud access key to read stored secrets such as database passwords. For the first time, the key appears in another cloud region and reads 18 different secrets in four minutes. The team checks for a scheduled job.',
    headings: ['Unfamiliar region', 'Access pattern', 'Job check'],
    first: 'An existing access key appears in a cloud region it has never used.',
    second: 'The same key reads 18 different stored secrets in four minutes.',
    concern: 'The service owner confirms that no job was approved for this access.',
    approved: 'The service owner matches the reads to an approved job replacing old credentials.',
    safeTitle: 'A planned credential replacement explains the reads',
    difference:
      'Each team confirms the access matches a planned job to replace stored credentials. A new region and a burst of reads still need review when the job doesn’t explain them.',
    followUp:
      'Check that the time, region and set of secrets match the job’s approved scope. Investigate access beyond that scope.',
    context:
      'Amazon Web Services describes detecting unusual access to managed secrets. The numbers, service and regions in this exercise are fictional. No key or secret value is collected.',
    source: 'See how AWS monitors access to stored secrets',
    href: 'https://docs.aws.amazon.com/secretsmanager/latest/userguide/monitoring-guardduty.html',
  },
  {
    kind: 'wallet-transfer',
    comparisonStory:
      'A treasury team lets a new app spend tokens. Four minutes later the app pays a supplier. The team checks the amount and recipient against its payment records.',
    withheld: 'wallet addresses, token balances, transaction IDs and payment amounts',
    title: 'A newly authorized app moves funds without an approved payment',
    story:
      'A treasury wallet lets an app spend tokens. Four minutes later, the app moves funds. The app has permission to spend. Did the treasury team approve this particular payment?',
    headings: ['Permission', 'Funds moved', 'Payment check'],
    first: 'A wallet grants a new app permission to spend tokens.',
    second: 'Four minutes later that same app transfers tokens from the wallet.',
    concern: 'Treasury confirms the transfer does not match an approved payment.',
    approved: 'Treasury matches the transfer to an approved payment for a supplier.',
    safeTitle: 'The transfer matches an approved supplier payment',
    difference:
      'All three treasury teams verify their payments. The new permission still deserves a review, even though the transfers were expected.',
    followUp:
      'Review the spending limit and whether the app still needs permission. This demo never connects to a wallet, requests a signature or moves funds.',
    context:
      'MetaMask explains how spending permissions let apps use tokens. A spending permission and an organization’s internal payment approval are separate decisions. The sample uses no wallet addresses or balances.',
    source: 'Read MetaMask’s explanation of spending permissions',
    href: 'https://support.metamask.com/manage-crypto/portfolio/spending-caps-portfolio',
  },
  {
    kind: 'ai-access',
    comparisonStory:
      'A support team asks its assistant to make training documents searchable. The assistant gains wider access and opens 80 restricted documents while preparing the search.',
    withheld: 'document names, prompts, file contents and user identities',
    title: 'An AI assistant opens 80 restricted documents',
    story:
      'A support team connects an AI assistant to a document library to answer product questions. After receiving broader permissions, it starts reading restricted files. The team checks which collections the project allows.',
    headings: ['Broader access', 'Documents read', 'Project scope'],
    first: 'The app gains permission to read across the document library.',
    second: 'It reads 80 distinct restricted documents in four minutes.',
    concern: 'The project owner confirms the documents were outside the approved work.',
    approved:
      'The project owner confirms the assistant was asked to make those documents searchable.',
    safeTitle: 'The team approved this search project',
    difference:
      'Each team confirms the restricted documents were approved for this project. Permission to read files and permission to use them for a given project are separate checks.',
    followUp:
      'Review who can search these documents and whether the assistant still needs broad access. Remove unnecessary access through your normal review process.',
    context:
      'Microsoft explains how sharing and permissions affect what agents can access. Reading a document does not prove that its contents reached another person. The demo uses counts, never document text or prompts.',
    source: 'Read Microsoft’s guidance on sharing content with agents',
    href: 'https://learn.microsoft.com/en-us/microsoft-agent-365/share',
  },
]
export const serviceExamples: Case[] = stories.flatMap((story): Case[] => {
  const service = services[story.kind]
  const { other } = comparison(story.kind)
  const base = {
    headings: story.headings,
    context: story.context,
    source: story.source,
    href: story.href,
    withheld: story.withheld,
  }
  return [
    {
      ...base,
      id: story.kind,
      link: story.kind,
      label: service.title,
      title: story.title,
      story: story.story,
      observations: [story.first, story.second, story.concern],
      reason:
        'Three companies using ' +
        service.name +
        ' each reported this pattern in the last 30 minutes. ' +
        service.rule +
        ' The companies could still be seeing separate incidents.',
      action: '',
    },
    {
      ...base,
      id: other,
      link: other,
      label: story.safeTitle,
      title: story.safeTitle,
      story:
        story.comparisonStory +
        ' Three companies using ' +
        service.name +
        ' reported similar activity within 30 minutes.',
      observations: [story.first, story.second, story.approved],
      reason: story.difference,
      action: story.followUp,
    },
  ]
})

// A fictional business process and its connection to the shared service.
// These relationships do not come from a visitor's software inventory.
export const useCases: Record<ServiceKind, [string, string, string]> = {
  'admin-grant': ['Store administration', 'Staff account management', 'Wallet support console'],
  'mail-forwarding': ['Invoice mailbox', 'Scheduling inbox', 'Support mailbox'],
  'file-encryption': ['Order exports', 'Staff rosters', 'Reconciliation files'],
  'domain-change': ['Checkout site', 'Scheduling portal', 'Wallet website'],
  'cloud-key': ['Payments service', 'Appointment reminders', 'Balance service'],
  'wallet-transfer': ['Token refunds', 'Donation wallet', 'Treasury wallet'],
  'ai-access': ['Product support', 'Staff policy search', 'Help center search'],
}
