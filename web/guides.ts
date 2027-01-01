import { services, type ServiceKind } from '../correlation/service-rules'

// Static reading guides. The interactive examples use the signed fixture data.
const eligibility =
  '<p>Each active company counts once. It must agree to share when it reports and still agree at review. Only authorized recipients can read the shared brief.</p>'

function serviceRule(kind: ServiceKind) {
  const service = services[kind]
  return `<h2>When companies get a shared warning</h2>
    <p>At least three companies using ${service.name} must each see this pattern in the last 30 minutes. ${service.rule}</p>
    ${eligibility}`
}

export const caseGuides = [
  {
    hash: 'sign-in-prompts',
    slug: 'repeated-sign-in-prompts',
    title: 'Repeated sign-in prompts',
    description:
      'A hospital employee denies five sign-in requests. Five minutes after the first denial, someone approves a sign-in from an unfamiliar device.',
    body: `<h2>Whose device got in?</h2>
      <p>A replacement phone could explain the unfamiliar device. Repeated prompts can also wear someone down until they tap approve. The approval alone cannot tell you who signed in.</p>
      <h2>What to check now</h2>
      <p>Call the employee on a known number. Compare the time and device they describe with the successful sign-in. If they deny it, alert the account team and review what the session accessed.</p>
      <h2>When companies get a shared warning</h2>
      <p>At least three companies must see the same Gatehouse version and sign-in domain involved in the last 30 minutes. At each company, one account denies at least five prompts before an unfamiliar device gains access within 10 minutes of the first denial.</p>
      ${eligibility}`,
  },
  {
    hash: 'network-check-ins',
    slug: 'regular-network-check-ins',
    title: 'Regular network check-ins',
    description:
      'A checkout server keeps contacting a new domain every minute, even when the store has no shoppers. What started the connections?',
    body: `<h2>What runs on that schedule?</h2>
      <p>A service that checks whether checkout is online could explain the steady timing. A program waiting for instructions might follow the same schedule. Timing alone reveals little about the messages.</p>
      <h2>What to check now</h2>
      <p>Identify the program making the connections. Compare its schedule and destination with the checks your operations team configured. If reporting went offline, look for fresh connections after it resumed.</p>
      <h2>When companies get a shared warning</h2>
      <p>At least three companies must each see six connections from the same RelayDesk version to the same new domain in the last 30 minutes. Every gap must be 55 to 65 seconds. The clock uses connection times, so delayed reports can fall outside the window.</p>
      ${eligibility}`,
  },
  {
    hash: 'large-upload',
    slug: 'unusually-large-upload',
    title: 'Unusually large upload',
    description:
      'A file service normally sends 100 MB in eight minutes. Today it sends 800 MB in that time to a domain the team has never seen.',
    body: `<h2>Did a backup move?</h2>
      <p>A new backup destination could explain both the address and the volume. The amount sent cannot tell you which files left or who received them.</p>
      <h2>What to check now</h2>
      <p>Find the job that started the transfer. Confirm the destination with its owner and compare the volume with earlier runs of the same length. Review the file list locally if the job was unexpected.</p>
      <h2>When companies get a shared warning</h2>
      <p>At least three companies must each see the same HarborSync version send data to the same new domain in the last 30 minutes. Each upload must reach both 500 MB and five times the usual volume in 10 minutes or less. Fifty alerts at one store still represent one company.</p>
      ${eligibility}`,
  },
  {
    hash: 'suspicious-update',
    slug: 'suspicious-software-update',
    title: 'Suspicious software update',
    description:
      'A store updates its checkout software. A minute later the updater contacts a new domain. Another minute passes and a command window opens unexpectedly.',
    body: `<h2>What if only your store sees it?</h2>
      <p>Your team gets a private investigation brief from that sequence, even with sharing off. An installer might run a setup script or contact a new supplier server. The sequence alone cannot establish that the update was malicious.</p>
      <h2>What to check now</h2>
      <p>Compare the installed version and launch times with the rollout plan. Check which program the updater started. Ask the supplier through a trusted channel whether that version should contact the domain and launch that program.</p>
      <h2>When companies get a shared warning</h2>
      <p>At least three companies must see the same MaintenanceTool version contact the same new domain in the last 30 minutes. At least two must see the update, connection and unexpected program launch in that order within 10 minutes of the update. The third can report the matching connection alone.</p>
      ${eligibility}`,
  },
  {
    hash: 'admin-grant',
    slug: 'unexpected-admin-access',
    title: 'Unexpected administrator access',
    description:
      'A help desk account gains administrator rights. Four minutes later it gives a second account a new role. Who approved those changes?',
    body: `<h2>Was someone covering a shift?</h2>
      <p>An approved overnight assignment might explain the promotion. Even a valid promotion leaves a second question. Did the other account need its new access?</p>
      <h2>What to check now</h2>
      <p>Find the request for each change. Confirm the roles, time limits and recipients with the access team. Reach the account owner separately and review any additional grants made in that session.</p>
      ${serviceRule('admin-grant')}`,
  },
  {
    hash: 'mail-forwarding',
    slug: 'external-mail-forwarding',
    title: 'External mail forwarding',
    description:
      'An unfamiliar device signs in to an invoice mailbox. Four minutes later a new rule starts forwarding incoming mail outside the company.',
    body: `<h2>Is this an approved archive?</h2>
      <p>A replacement laptop and a newly configured invoice archive could explain both events. A forwarding rule alone cannot identify the person who created it or tell you which messages reached the recipient.</p>
      <h2>What to check now</h2>
      <p>Contact the employee outside that mailbox. Check the exact recipient against the mail team’s approved list. Review when the rule took effect, which messages it selected and what the delivery records show.</p>
      ${serviceRule('mail-forwarding')}`,
  },
  {
    hash: 'file-encryption',
    slug: 'possible-ransomware',
    title: 'Possible ransomware',
    description:
      'Hospital staff lose access to scheduling files. One program has rewritten 240 files across six folders in four minutes. The changes look like encryption.',
    body: `<h2>What to check immediately</h2>
      <p>If changes are continuing, alert incident response and follow the team’s containment plan. Identify the program and affected folders. Check the last known good backup. Even a small number of inaccessible files can warrant urgent action.</p>
      <h2>Could a planned job explain it?</h2>
      <p>Compare the program, folders and timing with the encryption schedule. A scheduled upgrade can produce similar changes. The count alone cannot establish ransomware, and an approved job still needs review if staff cannot open their files.</p>
      ${serviceRule('file-encryption')}`,
  },
  {
    hash: 'domain-change',
    slug: 'website-routing-change',
    title: 'Website routing change',
    description:
      'Customers type the usual checkout address, but two lookup services now point them to a different server. Did the store move?',
    body: `<h2>Who changed the destination?</h2>
      <p>The Domain Name System (DNS) connects a website name to a server. A planned hosting move can change that connection. Two lookups can confirm where the name points. Neither can tell you who authorized the change.</p>
      <h2>What to check now</h2>
      <p>Review the DNS provider’s change history. Compare the destination and time with the hosting plan. Confirm both with the site owner through a known channel. If the records disagree, keep the change under review.</p>
      ${serviceRule('domain-change')}`,
  },
  {
    hash: 'cloud-key',
    slug: 'unusual-cloud-key-use',
    title: 'Unusual cloud key use',
    description:
      'A payment service’s access key appears in a new cloud region and reads 18 different stored secrets in four minutes.',
    body: `<h2>Was a scheduled job moved?</h2>
      <p>A job that replaces old credentials may read stored passwords before updating them. An unfamiliar region raises a question about the job’s location. It cannot establish that someone stole the key.</p>
      <h2>What to check now</h2>
      <p>Ask the service owner which job ran, where and when. Compare the records it accessed with the approved list. Look for other activity by the same key. Keep key and secret values out of the report.</p>
      ${serviceRule('cloud-key')}`,
  },
  {
    hash: 'wallet-transfer',
    slug: 'unapproved-wallet-transfer',
    title: 'Unapproved wallet transfer',
    description:
      'A treasury wallet gives a new app permission to spend tokens. Four minutes later the app moves funds. Did treasury approve this payment?',
    body: `<h2>What did the permission cover?</h2>
      <p>A spending permission allows an app to move tokens. It cannot establish who approved a particular invoice. The transfer could be a scheduled supplier payment.</p>
      <h2>What to check now</h2>
      <p>Match the recipient, amount and timing against treasury’s payment record. Confirm the recipient through a trusted channel. Review the app’s remaining spending allowance in your usual wallet tools, even if the payment checks out.</p>
      ${serviceRule('wallet-transfer')}`,
  },
  {
    hash: 'ai-access',
    slug: 'ai-access-to-restricted-documents',
    title: 'AI access to restricted documents',
    description:
      'A support assistant gains wider access to a document library. In four minutes it opens 80 restricted documents. Which collections did the project need?',
    body: `<h2>Was the assistant building a search index?</h2>
      <p>A team may have approved those documents for a training search tool. Reading a document alone cannot establish that another user saw its contents.</p>
      <h2>What to check now</h2>
      <p>Check who granted the permission. Compare the collections the assistant read with the project owner’s approved list. Confirm who can search the resulting index and whether the assistant still needs that access. Keep document text and prompts private.</p>
      ${serviceRule('ai-access')}`,
  },
]
