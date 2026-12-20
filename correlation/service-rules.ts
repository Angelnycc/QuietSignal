// Closed public vocabulary. A service grant binds one rule to one approved
// shared dependency. These are fictional services, never reporter-supplied text.
export const serviceKinds = [
  'admin-grant',
  'mail-forwarding',
  'file-encryption',
  'domain-change',
  'cloud-key',
  'wallet-transfer',
  'ai-access',
] as const
export type ServiceKind = (typeof serviceKinds)[number]
export const services = {
  'admin-grant': {
    id: 'demo-directory',
    name: 'Northpass Directory',
    area: 'Administrator roles',
    title: 'Unexpected admin access',
    pattern: ['standard-to-admin', 'no-approved-change', 'another-role-granted'],
    rule: 'A regular account gains administrator rights without an approved change, then grants a role to another account within 10 minutes.',
    check:
      'Compare both role changes with approved requests. Ask the account owner through a separate channel whether they made the changes. Review any other access granted during that session.',
  },
  'mail-forwarding': {
    id: 'demo-mail',
    name: 'LetterBay Mail',
    area: 'Mailbox forwarding rules',
    title: 'Employee mail forwarding',
    pattern: ['unfamiliar-device', 'external-forwarding-enabled', 'recipient-not-approved'],
    rule: 'Within 10 minutes of a sign-in from an unfamiliar device, the same mailbox starts forwarding mail to an unapproved external recipient.',
    check:
      'Review the mailbox rule and its creation time. Contact the employee outside that mailbox and confirm the recipient with the mail administrator. Check which messages the rule could have forwarded.',
  },
  'file-encryption': {
    id: 'demo-drive',
    name: 'CedarDrive',
    area: 'Shared file activity',
    title: 'Possible ransomware',
    pattern: [
      '100-encryption-like-rewrites',
      'three-or-more-folders',
      'within-five-minutes',
      'no-approved-job',
    ],
    rule: 'In five minutes or less, one program rewrites at least 100 files across three or more folders. The changes look like encryption and the team confirms no approved job explains them.',
    check:
      'Alert incident response immediately if files are still changing. Identify the process and affected folders, check the maintenance schedule and verify the last known good backup. Follow your organization’s containment plan.',
  },
  'domain-change': {
    id: 'demo-dns',
    name: 'Waymark DNS',
    area: 'Website routing records',
    title: 'Website routing change',
    pattern: [
      'website-address-changed',
      'unapproved-host',
      'two-independent-lookups',
      'no-approved-change',
    ],
    rule: 'A website record changes without an approved request. Within 10 minutes, two separate lookup services confirm that the site points to an unapproved host.',
    check:
      'Compare the new website address with the approved hosting list. Review the domain provider’s change history and confirm any planned move with the site owner through a trusted channel.',
  },
  'cloud-key': {
    id: 'demo-vault',
    name: 'Nimbus Vault',
    area: 'Cloud key activity',
    title: 'Unusual cloud key use',
    pattern: ['new-region-for-key', 'ten-or-more-distinct-secrets-read', 'no-approved-job'],
    rule: 'A cloud access key is used from a region new to that key. Within 10 minutes it reads at least 10 distinct stored secrets outside the scope of any approved job.',
    check:
      'Ask the service owner to confirm the job and region. Review which secrets the key accessed and check for other use. If unauthorized, follow the team’s credential response plan. Never paste a key or secret into a report.',
  },
  'wallet-transfer': {
    id: 'demo-wallet',
    name: 'Quarry Wallet',
    area: 'Token spending permissions',
    title: 'Unapproved wallet transfer',
    pattern: ['new-spender-allowed', 'same-spender-moved-tokens', 'no-matching-payment-approval'],
    rule: 'A wallet grants a new app spending permission. Within 10 minutes that same app moves tokens from the wallet without a matching approved payment.',
    check:
      'Compare the spending permission and completed transfer with your payment approvals. Confirm the recipient with the treasury team through a trusted channel. Review remaining permissions in your usual wallet tools.',
  },
  'ai-access': {
    id: 'demo-assistant',
    name: 'Folio Assistant',
    area: 'AI app permissions and document access',
    title: 'AI app reads restricted files',
    pattern: [
      'broad-read-permission-added',
      'fifty-distinct-restricted-documents-read',
      'outside-approved-scope',
    ],
    rule: 'An AI app gains broad read access. Within 10 minutes, it reads at least 50 different restricted documents outside its approved work.',
    check:
      'Check who granted the app access and which document collections it read. Compare those collections with the approved project. Ask the data owner to review unnecessary permissions. Keep document contents out of the brief.',
  },
} as const satisfies Record<
  ServiceKind,
  {
    id: string
    name: string
    area: string
    title: string
    pattern: readonly string[]
    rule: string
    check: string
  }
>
export function isServiceKind(kind: string): kind is ServiceKind {
  return serviceKinds.some((entry) => entry === kind)
}
