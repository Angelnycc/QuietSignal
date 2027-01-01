const repository = 'https://github.com/Angelnycc/QuietSignal'
const source = repository + '/blob/main'

export const trustPages: {
  slug: 'about' | 'privacy' | 'security'
  title: string
  description: string
  body: string
}[] = [
  {
    slug: 'about',
    title: 'About QuietSignal',
    description:
      'QuietSignal helps IT teams decide which supplier warnings to investigate, which computers need an update and what evidence to give a client.',
    body: `
      <h2>From a warning to a decision</h2>
      <p>Suppose a supplier announces a browser flaw. Check the public notice, confirm which versions are affected with the supplier and compare your computers against an approved minimum. Follow up with anyone who hasn’t reported a result. A missing reading stays visible, even when everyone else has updated.</p>
      <h2>What works today</h2>
      <p>Supplier Watch uses real <a href="${source}/docs/sources.md">public vulnerability data</a>. You can review an inventory or compare versions in your browser. The separate Mac and Windows pilot can read selected settings when you run it on an authorized computer. Visiting the site cannot scan your computer or certify compliance.</p>
      <h2>What the examples demonstrate</h2>
      <p>All incident scenarios are fictional. In the <a href="${source}/docs/private-briefs.md">local sharing pilot</a>, a single company can investigate a suspicious update privately. Only a shared warning requires three eligible companies and permission to release the information. The public site does not connect real companies to each other.</p>
      <h2>Project and contact</h2>
      <p><a href="https://github.com/Angelnycc">Angelnycc</a> maintains QuietSignal as an independent cybersecurity research project. <a href="${repository}">Review the source</a> or <a href="${repository}/issues">ask a public question on GitHub</a>. For a sensitive concern, follow the <a href="${source}/SECURITY.md">security reporting policy</a>.</p>`,
  },
  {
    slug: 'privacy',
    title: 'Privacy policy',
    description:
      'The browser tools read the files you select on your device. The downloadable device checker and the local sharing pilot have separate storage and sharing settings.',
    body: `
      <h2>What the website receives</h2>
      <p>Netlify and the GitHub Pages mirror can receive your IP address, browser information, requested path and time when you visit or download a file. The public catalog request contains no inventory, search terms or starred suppliers. Following an external link tells the destination which page you opened.</p>
      <h2>Files and results in your browser</h2>
      <p>The web tools process selected inventories, browser readings, agent records and evidence files locally. You can use the downloaded HTML tools offline with their dated catalog. Keep credentials and raw logs out of imports. Clearing a view or closing a tab leaves your original files, downloads and backups in place.</p>
      <p>Saved private browser reviews are unencrypted. Protect them with restricted storage and delete copies under your retention policy. Review any export before sending it. Even a count and timestamp can identify someone in a small group.</p>
      <h2>The optional device checker</h2>
      <p>The local console keeps settings, results, change history and a signing key in an encrypted file on your computer. Its filename reveals the alias you choose. The folder may sync or be backed up. You can opt into periodic checks and public catalog refreshes. Refreshes contact GitHub. Lock the workspace to stop checks, then stop the terminal process. See <a href="${source}/field/ENGINEERING.md">device storage and deletion instructions</a>.</p>
      <h2>The fictional sharing pilot</h2>
      <p>Use synthetic records only. The local operator can access the plaintext database, including organization and collector IDs, observations and times. A report needs consent when submitted and when shared. Approved recipients see selected details without contributor names, but unusual events may still identify a contributor. Withdrawing consent cannot erase stored records or recall downloads. See the <a href="${source}/docs/private-briefs.md">consent rules</a>.</p>`,
  },
  {
    slug: 'security',
    title: 'Report a security issue',
    description:
      'If you find a problem in QuietSignal, request a private contact before sharing technical details. GitHub issues are public.',
    body: `
      <h2>Ask for a private channel</h2>
      <p><a href="${repository}/issues">Open the QuietSignal issue tracker</a> and choose New issue. A short request is enough. For example, “I’d like to report a security concern privately. How can I reach the maintainer?”</p>
      <p>Leave out screenshots, logs, technical details, customer names and contact information. Wait for a reply and verify that the contact belongs to the project maintainer before sending details. If GitHub offers <strong>Report a vulnerability</strong> on the <a href="${repository}/security">Security tab</a>, you can use that private option directly.</p>
      <h2>What to send privately</h2>
      <p>Include the affected tool and version, what you expected, what happened and the potential impact. Use fictional data for any example. Never send passwords, private keys, access files or actual customer records.</p>
      <h2>Scope and response</h2>
      <p>Test only systems you own or have permission to assess. Reports are reviewed as time permits. For an active incident at your organization, contact your own security team immediately. Read the <a href="${source}/SECURITY.md">disclosure policy</a> and <a href="${source}/docs/security-model.md">pilot security model</a>.</p>`,
  },
]
