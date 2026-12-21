export {}
type Item = { ID: string; State: string; Versions?: string[] }
type Finding = { ID: string; Product: string; Date: string; Paths: string[][] }
type View = {
  ID: string
  Pin: string
  Session: string
  Notice: string
  Rules: string
  Sample: { At: number; OS: string; Items: Item[] | null }
  History: { At: number; Text: string }[] | null
  Feed: { Digest: string; Count: number; Released: string; Version: string }
  Matches: Finding[]
  Floors: Record<string, string> | null
  Checks: Record<string, string>
  Refreshed: number
  Until: number
  CheckDue: number
  FeedDue: number
  Watching: boolean
  Online: boolean
  Current: boolean
}
declare global {
  interface Window {
    fixture: View
    preview: boolean
  }
}
const root = document.querySelector<HTMLElement>('#root')!,
  status = document.querySelector<HTMLElement>('#status')!
const offline = window.preview,
  launch = location.hash.slice(1)
if (!offline && launch) history.replaceState(null, '', '/')
let example = offline,
  session = '',
  tab = 0,
  create = true,
  busy = false,
  notice = 0,
  limit = 7,
  filter = '',
  active: View | null = null
const esc = (x: unknown) => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const when = (n: number) =>
  new Date(n * 1000).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
const label: Record<string, string> = {
  disk: 'Disk encryption',
  firewall: 'Incoming firewall',
  updates: 'Software updates',
  chrome: 'Google Chrome',
  edge: 'Microsoft Edge',
  windows: 'Windows',
  darwin: 'macOS',
}
const tabs = ['Device', 'Supplier Watch', 'Evidence', 'Network']
const now = () => Math.floor(Date.now() / 1000)
const demo = () => {
  const d = structuredClone(window.fixture)
  d.Current =
    Date.now() - Date.parse(d.Feed.Released) < 604800000 &&
    Date.now() >= Date.parse(d.Feed.Released)
  return d
}
if (offline) {
  active = demo()
  if (location.hash === '#evidence') tab = 2
  if (location.hash === '#suppliers') tab = 1
}
const hosted = offline && location.protocol === 'https:'
function toast(s: string, delay = 6500) {
  clearTimeout(notice)
  status.textContent = s
  if (delay) notice = window.setTimeout(() => (status.textContent = ''), delay)
}
function button(action: string, text: string, kind = '') {
  return `<button type="button" class="${kind}" data-action="${action}">${text}</button>`
}
function tag(text: string, kind = '') {
  return `<span class="tag ${kind}">${esc(text)}</span>`
}
const brand = `<div class="brand"><svg viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="#d2f48a" stroke-width="3.7" stroke-linecap="round"><circle cx="18" cy="19" r="14"/><path d="m24 25 11 11 M11 21V17 M18 25V12 M25 21V17"/></g></svg>QuietSignal</div>`
function diagram() {
  return `<svg class="art" viewBox="0 0 454 232" role="img" aria-label="Read local settings. Match advisories privately. Share one signed result only with your approval.">
 <defs><pattern id="dots" x="3" y="4" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r=".8" fill="#83ac96" opacity=".48"/></pattern></defs>
 <rect x="2" y="4" width="447" height="220" rx="14" fill="#0b3835"/><rect x="12" y="12" width="423" height="205" fill="url(#dots)"/>
 <g fill="none" stroke="#9abc92" stroke-width="1.4"><rect x="26" y="35" width="244" height="150" rx="14" stroke-dasharray="4 4"/><path d="M111 105H169 M236 105H327"/><path d="m155 99 7 6-7 6m155-12 7 6-7 6"/>
 <rect x="50" y="82" width="61" height="41" rx="5" fill="#163f3b" stroke="#f4f6db"/><path d="M44 129H117" stroke-width="3" stroke="#f4f6db"/>
 <g stroke="#d2f48a"><circle cx="202" cy="105" r="35" fill="#113c39"/><path d="m185 108 20-18 15 25-35-7"/><g fill="#d2f48a"><circle cx="185" cy="108" r="5"/><circle cx="205" cy="90" r="5"/><circle cx="220" cy="115" r="5"/></g></g>
 <path d="m72 104 6 6 13-14" stroke-width="3" stroke="#d2f48a"/>
 <path d="M331 77H366L381 92V137H331Z" fill="#fbf9eb" stroke="#fbf9eb"/><path d="M366 77V92H381M341 97H358M341 104H370M341 111H363" stroke="#18403a"/>
 <circle cx="377" cy="131" r="14" fill="#d2f48a" stroke="#123938"/><path d="m370 131 5 5 9-10" stroke="#123938" stroke-width="2.5"/></g>
 <g fill="#ecf6e8" font-size="12" font-family="manrope,sans-serif" font-weight="700" text-anchor="middle"><text x="80" y="160">Device</text><text x="202" y="160">Local match</text><text x="356" y="160">Your choice</text><text x="147" y="57" font-size="10" letter-spacing="1.4" fill="#d2f48a">ON THIS COMPUTER</text></g></svg>`
}
function mast(v: View | null) {
  return `<header><div class="wrap"><div class="mast">${hosted ? '<a class="back-home" href="./#devices" aria-label="Return to QuietSignal">' + brand + '</a>' : brand}<div class="pair">${hosted ? '<a class="back-home" href="./#devices">← Back to site</a>' : '<span class="eyebrow">' + (example ? 'Example workspace' : v ? esc(v.ID) : 'Device desk') + '</span>'}${v && !example ? button('lock', 'Lock') : ''}</div></div>
 ${v ? `<nav aria-label="Workspace" class="nav">${tabs.map((t, i) => `<button data-action="tab${i}" ${i === tab ? 'aria-current="page"' : ''}>${t}</button>`).join('')}</nav>` : ''}</div></header>
 ${example ? `<aside class="banner"><div class="wrap row"><span>${tab === 2 ? '<b>Device file verifier</b> · Check a real file in this browser. The example device cannot sign.' : '<b>Practice workspace</b> · Fictional device, real public advisories. No device is connected.'}</span>${button(offline ? 'setup' : 'exit', offline ? 'Use on my computer →' : 'Back to sign in', 'text')}</div></aside>` : ''}`
}
function login() {
  return `<div class="login"><div><div class="eyebrow">Private by default &nbsp; / &nbsp; Device desk</div><h1>See what changed on this computer.</h1>
 <p>Check disk encryption, firewall settings, available updates and two browsers. Find related public warnings. Choose one result to share with an IT reviewer.</p>${diagram()}</div>
 <section class="card"><div class="eyebrow">Local workspace</div><h2>${create ? 'Start a workspace' : 'Welcome back'}</h2>
 ${
   !launch
     ? '<p>Open the private link from the running terminal. If you lost it, restart the console.</p>'
     : `<p class="note">${create ? 'Use a separate alias and passphrase for every customer. Only this computer is checked.' : 'Enter the alias and passphrase you used on this computer.'}</p>
 <form id="login" autocomplete="off"><label>Workspace alias<input name="ID" required pattern="[a-z0-9][a-z0-9\\-]{1,31}" maxlength="32" placeholder="studio-01" spellcheck="false"></label><p class="note">2–32 lowercase letters, digits or hyphens. Starts with a letter or digit. This alias appears in the filename.</p>
 <label>Passphrase<input required name="Password" type="password" autocomplete="${create ? 'new' : 'current'}-password" minlength="14" maxlength="180"></label>
 ${create ? '<label>Repeat passphrase<input required type="password" autocomplete="new-password" name="Repeat"></label><p class="note">At least 14 characters. Store it securely. There is no reset option.</p>' : ''}
 <button class="gap primary">${create ? 'Create encrypted workspace' : 'Unlock workspace'}</button></form>
 ${button('switch', create ? 'Open an existing workspace' : 'Create a new workspace', 'text')}`
 }
 <div class="gap">${button('example', 'Explore a fictional device →')}</div></section></div>`
}
function describe(r: Item, v: View) {
  const mac = v.Sample.OS === 'darwin',
    os = label[v.Sample.OS] || 'Unsupported system'
  const action: Record<string, string> = {
    disk: mac
      ? 'Open System Settings → Privacy & Security → FileVault. Check the startup disk.'
      : 'Check Device encryption or Manage BitLocker for the system drive.',
    firewall: mac
      ? 'Open System Settings → Network → Firewall. Check whether the change was approved.'
      : 'Check Domain, Private and Public profiles in Windows Security.',
    updates: mac
      ? 'Open System Settings → General → Software Update.'
      : 'Open Settings → Windows Update and check for updates.',
  }
  if (!label[v.Sample.OS] && r.ID in action)
    return ['Unknown', 'Only Windows and macOS are supported.', '']
  if (r.ID === 'chrome' || r.ID === 'edge') {
    const f = v.Floors?.[r.ID]
    const info = r.Versions?.length
      ? `Version ${r.Versions.join(', ')}. `
      : 'No readable version in standard locations. Check About in the browser. '
    return [
      v.Checks[r.ID] === 'below'
        ? 'Below minimum'
        : v.Checks[r.ID] === 'meets'
          ? 'Meets minimum'
          : r.State === 'found'
            ? 'Found'
            : r.State === 'partial'
              ? 'Partial'
              : 'Unknown',
      info +
        (f ? 'Minimum ' + f + '. ' : '') +
        (v.Checks[r.ID] === 'below'
          ? 'Update, relaunch and check again.'
          : r.State === 'partial'
            ? 'A second copy was unreadable.'
            : !f && r.State === 'found'
              ? 'No minimum specified.'
              : ''),
      v.Checks[r.ID] === 'below' ? 'warn' : v.Checks[r.ID] === 'meets' ? 'good' : '',
    ]
  }
  if (r.State === 'unknown')
    return ['Unknown', `${os} did not return a clear answer. ${action[r.ID]}`, '']
  if (r.State === 'review')
    return [
      'Review',
      (
        {
          disk: 'Full protection was not confirmed. ',
          firewall: 'The firewall is off for at least one setting. ',
          updates: 'The local update list contains pending software. Some may be optional. ',
        } as Record<string, string>
      )[r.ID] + action[r.ID],
      'warn',
    ]
  if (r.ID === 'updates')
    return ['None listed', 'The cached list is empty. Check system settings for a fresh list.', '']
  return [
    'Enabled',
    r.ID === 'disk'
      ? mac
        ? 'FileVault reports that it is on.'
        : 'BitLocker reports full encryption and active protection.'
      : mac
        ? 'The macOS application firewall is enabled.'
        : 'All three active firewall profiles report enabled.',
    'good',
  ]
}
function device(v: View) {
  const items = v.Sample.Items || [],
    num = items.filter((r) => describe(r, v)[2] === 'warn').length,
    unknown = items.filter((r) => ['unknown', 'partial'].includes(r.State)).length
  const intro = !items.length
    ? 'Your first check'
    : num === 1
      ? 'One result needs review.'
      : num
        ? num + ' results need review.'
        : unknown
          ? 'Some results are unclear.'
          : 'Review your latest check.'
  return `<div class="hero"><section><div class="eyebrow">${items.length ? esc(label[v.Sample.OS] || 'Unsupported OS') + ' &nbsp; / &nbsp; ' + when(v.Sample.At) : 'Local checks only'}</div><h1>${intro}</h1>
 <p>${items.length ? `${items.length} checks · ${unknown} incomplete. ${example ? 'The firewall was turned off and Chrome is below the studio’s minimum.' : 'See each result and its limits below.'}` : 'Read disk and firewall settings, the cached update list and version details for Chrome and Edge. No settings will change.'}</p>
 <div class="actions">${example ? button('tab1', 'Trace a supplier alert →', 'primary') : button('check', 'Check this computer', 'primary') + button(v.Watching ? 'stop' : 'watch', v.Watching ? 'Stop monitoring' : 'Start 5-minute checks')}</div>
 ${!example && !v.Watching ? '<p class="gap"><label><input id="online" type="checkbox">Also fetch the public CISA catalog hourly during monitoring. GitHub will see this connection.</label></p>' : ''}
 ${v.Watching ? `<p class="gap">Next check around ${when(v.CheckDue)}. ${v.Online ? 'Hourly catalog refresh on.' : 'Public refresh off.'} Locking stops monitoring.</p>` : ''}</section>${diagram()}</div>
 <div class="grid"><div><section class="card"><div class="head"><span class="eyebrow">01 / Settings &amp; software</span><h2>What the device reports</h2><p class="note">${v.Sample.At && now() - v.Sample.At > 900 && !example ? 'Saved results are over 15 minutes old. Run a new check before sharing.' : 'Checks use local system tools. An unreadable result stays unknown.'}</p></div>
 ${
   items
     .map((r) => {
       const [state, desc, color] = describe(r, v)
       return `<div class="entry"><div><h3>${label[r.ID]}</h3><p>${esc(desc)}</p></div>${tag(state, color)}</div>`
     })
     .join('') ||
   '<p>Nothing has been read yet. Only check a device you have permission to assess.</p>'
 }
 ${
   !example
     ? `<details><summary>Set a browser version requirement</summary><p class="note">Use a minimum approved by your IT team or vendor. A public warning alone does not supply a safe version. Leave the field empty to remove a requirement.</p>
 ${['chrome', 'edge'].map((id) => `<form data-floor="${id}"><label>${label[id]} minimum<input name="Value" placeholder="Four numbers separated by dots" maxlength="27" value="${esc(v.Floors?.[id] || '')}"></label><button>Save ${label[id]} rule</button></form>`).join('')}</details>`
     : ''
 }</section></div>
 <div><section class="card tint"><span class="eyebrow">02 / Supplier Watch</span><h2>${v.Matches.length ? 'Follow a dependency' : 'Trace public warnings'}</h2><p>${v.Matches.length ? `The most recent related notice names ${esc(v.Matches[0].Product)}. Check whether the vendor lists your version.` : 'After a check, supported products are compared with a public list of security flaws used in attacks.'}</p>${v.Matches.length ? path(v.Matches[0]) : ''}
 ${button('tab1', 'Open Supplier Watch →', 'text')}</section>
 <section class="card"><div class="head"><span class="eyebrow">03 / Recent changes</span><h2>Since the first check</h2><p class="note">Up to 64 changes. Unchanged checks stay quiet.</p></div>
 ${v.History?.map((e) => `<div class="entry"><div><time>${when(e.At)}</time>${esc(e.Text)}</div></div>`).join('') || 'No changes yet.'}</section></div></div>`
}
function path(m: Finding) {
  return m.Paths.map(
    (p) => `<div class="map">${[...p, m.ID].map((s) => `<span>${esc(s)}</span>`).join(' → ')}</div>`
  ).join('')
}

function findings(v: View) {
  const rows = v.Matches.filter((m) =>
    [m.ID, m.Product, ...m.Paths.flat()].join(' ').toLowerCase().includes(filter.toLowerCase())
  )
  return `<p class="note">${rows.length} related notices across the catalog’s history. A match is a reason to check the affected versions.</p>
 ${rows
   .slice(0, limit)
   .map(
     (
       m,
       i
     ) => `<details ${i === 0 ? 'open' : ''}><summary>${m.ID} · ${esc(m.Product)}</summary><p class="note">Added ${m.Date}. ${m.Paths.some((p) => p.length > 1) ? 'This browser uses Chromium. The advisory names that shared component.' : 'The product family matches an item on this computer.'}</p>
 ${path(m)}<p class="gap">Check the version range and vendor references, then compare them with the Device tab. For a browser update, relaunch before checking again.</p><a href="https://nvd.nist.gov/vuln/detail/${m.ID}" target="_blank" rel="noreferrer noopener">Open public vulnerability record ↗</a></details>`
   )
   .join('')}
 ${rows.length > limit ? button('more', 'Show more notices') : ''}${!rows.length ? '<p class="gap">No matching records here. Products outside the supported list and unreported flaws are not covered.</p>' : ''}`
}
function watch(v: View) {
  return `<div class="intro"><div class="eyebrow">Public data · local matching</div><h1>Why this notice reached you</h1><p>CISA, the U.S. cybersecurity agency, lists flaws that have been exploited. We match selected product families to this computer. CISA’s list alone cannot tell you whether anyone attacked it.</p></div>
 <div class="grid"><section class="card"><h2>Trace a match</h2><label>Search by product or advisory number<input id="search" type="search" value="${esc(filter)}" placeholder="Chrome, Edge, macOS or CVE number"></label><div id="findings">${findings(v)}</div></section>
 <aside><section class="card tint">${tag(v.Current ? 'Published within 7 days' : 'Check for a newer copy', v.Current ? 'good' : 'warn')}<h2>${v.Feed.Count.toLocaleString()} public records</h2>
 <p>Published ${esc(v.Feed.Released.slice(0, 10))}. ${v.Refreshed ? 'Last accepted refresh ' + when(v.Refreshed) + '.' : 'Using the included copy.'}</p>
 ${!example ? `<p>A refresh downloads the full public catalog from CISA’s GitHub repository. GitHub sees your connection. Inventory stays local.</p><div class="actions">${button('refresh', 'Refresh catalog', 'primary')}</div><p role="status">${esc(v.Notice)}</p>` : ''}
 <details><summary>Compare a Chainlink check</summary><p>Compare this fingerprint with the <b>catalogSHA256</b> in the supplier workflow log. Identical fingerprints mean both checks used the same catalog fields. This comparison alone cannot authenticate a report.</p><code>${v.Feed.Digest}</code>
 <label>Catalog fingerprint<input id="digest" maxlength="64" autocomplete="off"></label>${button('compare', 'Compare copies')}<p id="comparison" role="status"></p></details></section>
 <section class="card"><h2>What’s covered</h2><p>Selected entries for Windows, macOS, Chrome, Edge and their shared Chromium engine. The desk can miss a product if the catalog names an unsupported component or the app is installed elsewhere.</p><p class="note">Rules ${esc(v.Rules)} · Links open a public website outside QuietSignal.</p></section></aside></div>`
}
function evidence(v: View) {
  const allowed = (v.Sample.Items || []).filter(
    (r) =>
      (['disk', 'firewall', 'updates'].includes(r.ID) && r.State !== 'unknown') ||
      (r.State === 'found' && ['below', 'meets'].includes(v.Checks[r.ID]))
  )
  return `<div class="intro"><div class="eyebrow">One question · One signed answer</div><h1>Prove one result privately.</h1><p>An IT reviewer sends a random request code. You choose a recent setting. They can check the signature and time without receiving device names, installed versions or logs.</p></div>
 <div class="grid even"><section class="card"><div class="eyebrow">01 / On the device</div><h2>Choose what leaves</h2>
 ${
   example
     ? '<p>Example request — Is disk encryption on?</p><div class="map"><span>FileVault</span>→<span>Enabled</span>→<span>15-minute result</span></div><p class="gap">The practice workspace cannot sign device results. A real workspace shows its public verification key here.</p>'
     : `<p>Give the reviewer this public key in advance over a trusted separate channel. Reusing a key can link results from this workspace.</p><code>${v.Pin}</code>
 ${
   allowed.length && v.Sample.At + 900 > now()
     ? `<form id="sign" data-observed="${v.Sample.At}"><label>One setting and value<select name="Item">${allowed.map((r) => `<option data-minimum="${esc(v.Floors?.[r.ID] || '')}" data-result="${esc(v.Checks[r.ID] || r.State)}" value="${r.ID}">${label[r.ID]} · ${esc(v.Floors?.[r.ID] ? v.Checks[r.ID] + ' minimum ' + v.Floors[r.ID] : r.State)}</option>`).join('')}</select></label>
 <label>Reviewer’s 32-character request code<input name="Value" required pattern="[0-9a-f]{32}" maxlength="32"></label><p class="note">The file includes the selected result, any required browser minimum, request code, policy version, check time, signing time, expiry and signature. It expires ${when(v.Sample.At + 900)}. Send it privately. Saved copies remain readable.</p>
 <button class="gap primary">Sign and save one result</button></form>`
     : `<p class="gap">A known result checked in the last 15 minutes is required.</p>${button('tab0', 'Return to device →', 'text')}`
 }`
 }
 </section><section class="card tint"><div class="eyebrow">02 / For the reviewer</div><h2>Verify a file here</h2><p>Generate a code per request. Send it to the device owner. Accept an answer once, before expiry. Keep the sender’s public key separate from the file.</p>
 <form id="verify"><label>Request code<input id="nonce" required name="Challenge" pattern="[0-9a-f]{32}" maxlength="32"></label>${button('generate', 'Generate a code')}
 <label class="gap">Trusted public key<input required name="Pin" pattern="[0-9a-f]{64}" maxlength="64" placeholder="64 lowercase hexadecimal characters"></label>
 <label>Signed JSON file<input required name="File" type="file" accept=".json"></label><button class="primary">Verify locally</button></form><div class="gap" role="status" id="verdict"></div>
 <p class="note gap">A signature proves the holder of the matching key signed these bytes. A compromised computer can misreport a setting. Reuse across separate sessions is the reviewer’s responsibility.</p></section></div>`
}
function network() {
  return `<div class="intro"><div class="eyebrow">Fictional exercise · live sharing off</div><h1>When can a team issue a brief?</h1><p>Three separately approved companies must report the same sign-in warning within 30 minutes for a brief to be generated. At least two must see both an unexpected administrator grant and a new forwarding rule after the sign-in.</p></div>
 <div class="grid"><section class="card"><h2>Change the permissions</h2><p>Each fictional company saw an unexpected sign-in to the same email service. Clear a box to withdraw permission.</p>
 ${['A new administrator appeared. Mail was then forwarded outside the business.', 'An administrator role was granted. A new rule then forwarded outgoing invoices.', 'The sign-in was flagged. No role or forwarding change was seen.'].map((s, i) => `<div class="entry gap"><div><label><input type="checkbox" class="vote" checked>Company ${i + 1} allows this report</label><p>${s}</p></div></div>`).join('')}
 </section><section class="card tint"><div class="eyebrow">What the recipient could see</div><div id="gate" aria-live="polite"></div><p class="note gap">This screen demonstrates the decision rule. The Go test also checks signatures, revoked permissions and duplicate reports. No customer data can enter this exercise.</p></section></div>`
}
function gate() {
  const checks = Array.from(document.querySelectorAll<HTMLInputElement>('.vote')).map(
    (x) => x.checked
  )
  document.getElementById('gate')!.innerHTML = checks.every(Boolean)
    ? '<h2>Brief allowed</h2><p>Several organizations reported suspicious sign-ins to the same email service. Review newly granted administrator privileges and external mail forwarding rules.</p>'
    : '<h2>Brief withheld</h2><p>The exercise has fewer than three approved reports. No summary is released. A previously saved copy cannot be recalled.</p>'
}
function render() {
  const v = active
  root.innerHTML =
    mast(v) +
    `<main class="wrap">${v && !example ? `<div class="row note"><span>${v.Watching ? 'Checking every five minutes' : 'Monitoring paused'} · Auto-lock ${when(v.Until)}</span>${button('stay', 'Stay unlocked', 'text')}</div>` : ''}${v ? [device, watch, evidence, network][tab](v) : login()}</main><footer class="wrap row"><span>QuietSignal / Device desk</span><span>Local pilot · No background installation · No automatic sharing</span></footer>`
  if (v && tab === 3) gate()
}
function reset() {
  active = null
  session = ''
  example = false
  tab = 0
  create = false
  filter = ''
  limit = 7
  render()
}
async function invoke(action: string, data: Record<string, unknown> = {}) {
  if (example || busy) return
  busy = true
  if (['check', 'watch', 'refresh'].includes(action))
    toast('Checking… Keep the terminal open. Some system checks can take a minute.', 0)
  try {
    const response = await fetch('/api', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-QuietSignal': launch,
        'X-Session': session,
      },
      body: JSON.stringify({ Action: action, ...data }),
      cache: 'no-store',
      credentials: 'omit',
    })
    if (!response.ok) {
      if (response.status === 401 || response.status === 503) {
        reset()
        toast('Workspace locked or changed. Reopen it before continuing.')
        return
      }
      toast(
        (
          {
            400: 'Check the format. A browser minimum needs four dot-separated numbers.',
            403: 'Check the private link, alias and passphrase. Creating a workspace requires a new alias.',
            409: 'A workspace is already unlocked. Lock it in the original tab first.',
            422: 'The request code or reading changed, expired or is unavailable. Return to Device and recheck before signing.',
          } as Record<number, string>
        )[response.status] || 'Unable to complete that request.'
      )
      return
    }
    if (action === 'lock') {
      reset()
      return
    }
    const out = await response.json()
    if (action === 'sign') {
      const a = document.createElement('a')
      const url = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' }))
      a.href = url
      a.download = 'QuietSignal-result.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
      toast('Signed file created. Share it only with the intended reviewer.')
      return
    }
    if (out.Session) session = out.Session
    const redraw =
      action !== 'view' ||
      (tab <= 1 &&
        document.activeElement === document.body &&
        !root.querySelector('details[open]') &&
        (out.Sample.At !== active?.Sample.At ||
          out.Refreshed !== active?.Refreshed ||
          out.Notice !== active?.Notice))
    active = out
    if (redraw) render()
    if (action !== 'view')
      toast(
        action === 'refresh'
          ? out.Notice
          : action === 'stop'
            ? 'Monitoring stopped.'
            : 'Workspace updated.',
        3500
      )
  } catch {
    reset()
    toast('Connection lost. Reopen the link from the terminal.')
  } finally {
    busy = false
  }
}
const seen = new Set<string>()
function fail(): never {
  throw Error('invalid')
}
async function validate(form: FormData) {
  const el = document.getElementById('verdict')!
  el.textContent = 'Checking signature…'
  try {
    const f = form.get('File') as File,
      pin = String(form.get('Pin')),
      nonce = String(form.get('Challenge'))
    if (
      f.size > 4096 ||
      seen.has(nonce) ||
      !/^[a-f0-9]{64}$/.test(pin) ||
      !/^[a-f0-9]{32}$/.test(nonce)
    )
      fail()
    const p = JSON.parse(await f.text())
    const bytes = (s: string) =>
      Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
    const raw = bytes(p.Message)
    const key = await crypto.subtle.importKey(
      'raw',
      Uint8Array.from(pin.match(/../g)!, (v) => parseInt(v, 16)),
      { name: 'Ed25519' },
      false,
      ['verify']
    )
    if (!(await crypto.subtle.verify('Ed25519', key, bytes(p.Signature), raw))) fail()
    const s = new TextDecoder('utf-8', { fatal: true }).decode(raw),
      c = JSON.parse(s)
    if (
      c.Purpose !== 'qs.relationships/1/local-result' ||
      c.Challenge !== nonce ||
      !(
        (['disk', 'firewall', 'updates'].includes(c.Control) &&
          c.Minimum === '' &&
          ['review', c.Control === 'updates' ? 'none-listed' : 'enabled'].includes(c.Result)) ||
        (['edge', 'chrome'].includes(c.Control) &&
          typeof c.Minimum === 'string' &&
          /^(0|[1-9][0-9]{0,5})(\.(0|[1-9][0-9]{0,5})){3}$/.test(c.Minimum) &&
          ['meets', 'below'].includes(c.Result))
      ) ||
      ![c.Observed, c.Issued, c.Expires].every(Number.isSafeInteger) ||
      c.Issued < c.Observed ||
      c.Issued > now() ||
      c.Expires !== c.Observed + 900 ||
      c.Expires <= now() ||
      JSON.stringify(c) !== s ||
      Object.keys(c).join(',') !==
        'Purpose,Control,Result,Challenge,Minimum,Observed,Issued,Expires'
    )
      fail()
    seen.add(nonce)
    el.textContent = `Signature matches · ${label[c.Control]} · ${c.Result}${c.Minimum ? ' minimum ' + c.Minimum : ''}. Checked ${when(c.Observed)}. Valid until ${when(c.Expires)}.`
  } catch {
    el.textContent =
      'Could not verify. Check the key, request code, expiry and file. A reused request or unsupported browser can also cause this.'
  }
}

root.addEventListener('submit', (ev) => {
  ev.preventDefault()
  const form = ev.target as HTMLFormElement
  const f = new FormData(form),
    data = Object.fromEntries(f.entries())
  if (form.id === 'login') {
    if (create && data.Password !== data.Repeat) {
      toast('Passphrases do not match.')
      return
    }
    void invoke(create ? 'create' : 'unlock', { ID: data.ID, Password: data.Password })
    form.reset()
  } else if (form.dataset.floor)
    void invoke('floor', { Item: form.dataset.floor, Value: data.Value })
  else if (form.id === 'sign')
    void invoke('sign', {
      ...data,
      Observed: Number(form.dataset.observed),
      Minimum: form.querySelector<HTMLOptionElement>('option:checked')?.dataset.minimum || '',
      Expected: form.querySelector<HTMLOptionElement>('option:checked')?.dataset.result || '',
    })
  else if (form.id === 'verify') void validate(f)
})
root.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement
  if (el.id === 'search') {
    filter = el.value
    limit = 7
    document.getElementById('findings')!.innerHTML = findings(active!)
  }
  if (el.classList.contains('vote')) gate()
  if (el.closest('#verify')) document.getElementById('verdict')!.textContent = ''
})
root.addEventListener('click', (e) => {
  const action = (e.target as Element).closest<HTMLElement>('[data-action]')?.dataset.action
  if (!action) return
  if (busy) {
    toast('A check is still running. Wait for it to finish.')
    return
  }
  if (action.startsWith('tab')) {
    tab = Number(action.slice(-1))
    render()
    window.scrollTo(0, 0)
  } else if (action === 'setup') {
    if (hosted) {
      location.assign('./#setup')
      return
    }
    root.querySelector('main')!.innerHTML =
      `<section class="card"><div class="eyebrow">Start here</div><h2>Check your own computer</h2><p>Extract QuietSignal-FieldKit.zip. On macOS or Windows, open Terminal in its <b>device</b> folder with Go installed.</p><code>go test ./...<br>go run . console</code><p>Use the private link printed there. Create an encrypted workspace, then choose Check this computer. The preview file cannot inspect your computer.</p>${button('tab0', 'Back to example', 'text')}</section>`
  } else if (action === 'more') {
    limit += 15
    document.getElementById('findings')!.innerHTML = findings(active!)
  } else if (action === 'example') {
    active = demo()
    example = true
    tab = 0
    render()
  } else if (action === 'exit') reset()
  else if (action === 'switch') {
    create = !create
    render()
  } else if (action === 'generate') {
    ;(document.getElementById('nonce') as HTMLInputElement).value = Array.from(
      crypto.getRandomValues(new Uint8Array(16)),
      (x) => x.toString(16).padStart(2, '0')
    ).join('')
    document.getElementById('verdict')!.textContent = ''
  } else if (action === 'compare') {
    const s = (document.getElementById('digest') as HTMLInputElement).value.trim()
    document.getElementById('comparison')!.textContent =
      s === active?.Feed.Digest
        ? 'Catalog fingerprints match.'
        : 'No match. Confirm the edition and the 64-character value.'
  } else
    void invoke(
      action,
      action === 'watch'
        ? { Online: !!document.querySelector<HTMLInputElement>('#online')?.checked }
        : {}
    )
})
if (!offline) {
  const poll = () => {
    if (!example && active) {
      if (now() >= active.Until && !busy) {
        reset()
        toast('Workspace locked.')
        return
      }
      void invoke('view')
    }
  }
  setInterval(poll, 12000)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) poll()
  })
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) reset()
  })
}
render()
