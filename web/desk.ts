import { controls } from './controls'
import { readFeedInfo, type FeedInfo } from '../intelligence/feed-info'
import { mountAgent } from './agents'
import { setupReview } from './review'
import { examples } from './cases'
import { comparison, type Scenario } from '../demo/fixtures'
import { services, isServiceKind } from '../correlation/service-rules'
import { useCases } from './service-cases'
import type { demoData } from '../demo/website'
import { verifyReceipt, payload } from '../intelligence/proof'
import {
  cvePattern,
  declaredIssues,
  publication,
  readProjection,
  type Catalog,
} from '../intelligence/catalog'
import { parseInventory, traceInventory, exactId } from '../intelligence/inventory'
import checkout from '../demo/checkout.cdx.json'
import { landscape } from './landscape'
import { icon } from './icons'

const el = (id: string) => document.getElementById(id)!
const field = (id: string) => el(id) as HTMLInputElement
const button = (id: string) => el(id) as HTMLButtonElement
const text = (id: string, value: string) => {
  el(id).textContent = value
}
const make = (type: string, value = '') => {
  const node = document.createElement(type)
  node.textContent = value
  return node
}
const read = (id: string) => JSON.parse(el(id).textContent!)
// Offline releases include the catalog. Hosted pages carry a static asset path only.
const snapshotPath = el('public-data').dataset.url
let feed: Catalog | undefined = el('public-data').textContent?.trim()
  ? read('public-data')
  : undefined
const outputs: ReturnType<typeof demoData>['outputs'] = read('demo-scenarios')
const proof: ReturnType<typeof demoData>['proof'] = read('demo-proof')
const date = (day: string) =>
  new Date(day).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
document
  .querySelectorAll<HTMLElement>('[data-icon]')
  .forEach((node) => node.replaceWith(icon(node.dataset.icon!)))
if (el('relief')) landscape()
if (el('agents')) mountAgent()

// Links identify public tools and fictional cases only. File contents and queries remain in memory.
const tools = ['dashboard', 'inventory', 'suppliers', 'verify']
const openMenu = controls()
const hosted = document.body.hasAttribute('data-tool')
const displayReview = hosted ? undefined : setupReview()
const entries = Array.from(document.querySelectorAll<HTMLAnchorElement>('.toolnav a[data-view]'))
function currentView() {
  return (
    entries.find((a) => a.pathname === location.pathname)?.dataset.view ??
    document.body.dataset.entry ??
    ''
  )
}
function navigate() {
  const fragment = location.hash.slice(1)
  const caseLink = fragment === 'solo' || examples.some((x) => x.link === fragment)
  const hash = hosted && !caseLink ? currentView() : fragment || currentView()
  displayReview?.(hash === 'response' || hash === 'quick')
  if (hash === 'quick') {
    button('qr-quick').click()
    return
  }
  if (hash === 'setup') {
    const setup = el('setup') as HTMLDetailsElement
    setup.open = true
    setup.scrollIntoView({ block: 'start' })
    return
  }
  if (hash === 'devices') {
    el('devices').scrollIntoView()
    return
  }
  if (hash === 'response') return
  const caseIndex =
    hash === 'solo' ? exampleIndex('correlated') : examples.findIndex((item) => item.link === hash)
  const id = caseIndex >= 0 ? 'dashboard' : hash
  const target = tools.includes(id) ? id : 'dashboard'
  if (tools.includes(id) || !id || id === 'top') {
    for (const name of tools) el(name).hidden = name !== target
    document.querySelectorAll<HTMLAnchorElement>('.toolnav a').forEach((link) => {
      if (link.dataset.view === target || link.hash === '#' + target)
        link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    })
  }
  if (hosted) {
    const here = entries.find((a) => a.dataset.view === target)
    if (here?.dataset.title) {
      document.title = here.dataset.title
      text('tool-heading', here.dataset.title.replace('QuietSignal — ', ''))
    }
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (canonical && here?.dataset.canonical) canonical.href = here.dataset.canonical
  }
  if (id === 'suppliers') void checkCatalog()
  if (caseIndex >= 0) {
    chosen = caseIndex
    pending = false
    if (hash === 'solo') companies = 1
    renderCase()
    el(window.innerWidth <= 820 ? 'case-report' : 'tools').scrollIntoView()
  } else if (hosted) window.scrollTo(0, 0)
  else if (tools.includes(id)) el('tools').scrollIntoView()
  else if (['faq', 'architecture', 'agents', 'top'].includes(id)) el(id).scrollIntoView()
}
function show(id: string) {
  // Preserve the user's local file and current example across tool switches.
  const view = entries.find((a) => a.dataset.view === id)
  if (view) {
    if (location.href !== view.href) history.pushState(null, '', view.href)
    navigate()
    if (id === 'inventory' && followTrace) revealResults()
    followTrace = false
    return
  }
  if (location.hash === '#' + id) navigate()
  else location.hash = id
}
document.addEventListener('click', (event) => {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.ctrlKey ||
    event.shiftKey ||
    event.metaKey ||
    event.altKey
  )
    return
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"],a[data-view]')
  if (!link || link.hash === '#content') return
  event.preventDefault()
  openMenu(false)
  show(link.dataset.view || link.hash.slice(1))
})
window.addEventListener(hosted ? 'popstate' : 'hashchange', navigate)
const tabs = ['shared', 'withheld']
function selectTab(index: number) {
  tabs.forEach((tab, i) => {
    const selected = i === index
    const t = el(tab + '-tab')
    t.setAttribute('aria-selected', String(selected))
    t.tabIndex = selected ? 0 : -1
    el(tab + '-panel').hidden = !selected
    if (selected) t.focus()
  })
}
tabs.forEach((name, i) => {
  const control = el(name + '-tab')
  if (!control) return
  control.onclick = () => selectTab(i)
  control.onkeydown = (e) => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault()
      selectTab(e.key === 'Home' ? 0 : e.key === 'End' ? 1 : 1 - i)
    }
  }
})

let chosen = 0
let companies = 3
let pending = false
function pickCase(index: number) {
  chosen = index
  pending = false
  renderCase()
  if (location.protocol === 'https:' || location.protocol === 'http:') {
    history.replaceState(null, '', '#' + examples[index]!.link)
  }
}
const groups = [
  ['Accounts & access', ['approval-burst', 'admin-grant', 'mail-forwarding', 'cloud-key']],
  ['Data & applications', ['file-encryption', 'ai-access', 'unusual-upload']],
  [
    'Web, network & payments',
    ['domain-change', 'regular-checkins', 'wallet-transfer', 'correlated'],
  ],
] as const
const outcomes: Record<ReturnType<typeof comparison>['rule'], readonly [string, string]> = {
  'approval-burst': ['Unfamiliar device', 'One member leaves'],
  'regular-checkins': ['Recent activity', 'Late reports'],
  'unusual-upload': ['Unusual volume', 'Duplicate reports'],
  correlated: ['Update and launch', 'Connection only'],
  'admin-grant': ['Unapproved role', 'Approved shift'],
  'mail-forwarding': ['Unapproved recipient', 'Approved archive'],
  'file-encryption': ['Unplanned changes', 'Scheduled job'],
  'domain-change': ['Unapproved host', 'Planned move'],
  'cloud-key': ['Unapproved use', 'Scheduled key change'],
  'wallet-transfer': ['Unapproved payment', 'Approved payment'],
  'ai-access': ['Outside the project', 'Approved project'],
}
const mobileChoice = el('case-select') as HTMLSelectElement
const buttons = new Map<Scenario, HTMLButtonElement>()
const exampleIndex = (id: Scenario) => examples.findIndex((entry) => entry.id === id)
function ruleText(kind: ReturnType<typeof comparison>['rule']): string {
  if (isServiceKind(kind)) return services[kind].rule
  switch (kind) {
    case 'approval-burst':
      return 'One account denies at least five prompts before an unfamiliar device gains access within 10 minutes of the first denial.'
    case 'regular-checkins':
      return 'Software contacts a new address six times. Each gap between connections lasts 55 to 65 seconds.'
    case 'unusual-upload':
      return 'An upload to a new address reaches at least 500 MB and at least five times the usual volume in 10 minutes or less.'
    case 'correlated':
      return 'At least two of the three companies report an update, a connection to the new address and an unexpected program starting, in that order within 10 minutes.'
  }
}
for (const [name, rules] of groups) {
  const label = make('h3', name)
  label.className = 'kicker'
  el('scenarios').append(label)
  const group = document.createElement('optgroup')
  group.label = name
  mobileChoice.append(group)
  const guide = document.createElement('details')
  guide.className = 'details'
  guide.append(make('summary', name))
  el('warning-guide')?.append(guide)
  for (const id of rules) {
    const index = exampleIndex(id)
    const item = examples[index]!
    const option = document.createElement('button')
    option.dataset.case = item.link
    option.dataset.alternate = examples[exampleIndex(comparison(id).other)]!.link
    option.setAttribute('aria-label', item.label)
    option.append(
      make('span', String(buttons.size + 1).padStart(2, '0')),
      make('span', item.label),
      icon('arrow')
    )
    option.onclick = () => {
      pickCase(index)
      const box = el('case-report').getBoundingClientRect()
      if (box.top < 0 || box.top > innerHeight / 2) el('case-report').scrollIntoView()
    }
    buttons.set(id, option)
    el('scenarios').append(option)
    group.append(new Option(item.label, id))
    const info = make('div')
    const anchor = document.createElement('a')
    anchor.href = '#' + item.link
    anchor.textContent = item.label + ' →'
    info.append(anchor, make('p', ruleText(id)))
    guide.append(info)
  }
}
mobileChoice.onchange = () => pickCase(exampleIndex(mobileChoice.value as Scenario))
function chooseOutcome(positive: boolean) {
  const { rule, other } = comparison(examples[chosen]!.id)
  const index = positive
    ? exampleIndex(rule)
    : examples[chosen]!.id === rule
      ? exampleIndex(other)
      : chosen
  if (chosen !== index || pending) pickCase(index)
}
el('show-alert').onclick = () => chooseOutcome(true)
el('show-comparison').onclick = () => chooseOutcome(false)
el('show-pending').onclick = () => {
  chooseOutcome(true)
  pending = true
  renderCase()
}
const countButtons = document.querySelectorAll<HTMLButtonElement>('#company-options button')
countButtons.forEach((option) => {
  option.onclick = () => {
    companies = Number(option.dataset.count)
    renderCase()
  }
})
function exerciseState() {
  const id = examples[chosen]!.id
  const exercise = outputs[id]!.example
  const reporters = id === comparison(id).rule ? companies : 3
  const sample = pending && exercise.pending ? exercise.pending : exercise.standard
  return { local: sample.local, release: sample.release[reporters - 1] }
}
function eligible() {
  return field('consent').checked && field('recipient').checked
}
function current() {
  const output = outputs[examples[chosen]!.id]!
  return eligible() && !pending && exerciseState().release ? output.evidenceBriefs[0] : undefined
}
function changeVersion(version: string) {
  const digit = Number(version.slice(-1))
  return version.slice(0, -1) + ((digit + 1) % 10)
}
function receipt() {
  const brief = current()
  return brief
    ? JSON.stringify({ ...payload([brief]), signature: proof.signatures[examples[chosen]!.id] })
    : null
}
let verification = 0
function resetProof() {
  verification++
  text('verified', '')
}
function renderCase() {
  resetProof()
  const brief = current()
  const ready = Boolean(brief)
  const example = examples[chosen]!
  const permitted = eligible()
  const headings = example.headings ?? ['Software update', 'New connection', 'Program launch']
  const { rule: kind, other } = comparison(example.id)
  const active = example.id === kind
  for (const [id, button] of buttons) button.setAttribute('aria-pressed', String(kind === id))
  mobileChoice.value = kind
  text(
    'case-label',
    'Demo · Rule ' +
      String([...buttons.keys()].indexOf(kind) + 1).padStart(2, '0') +
      ' / ' +
      buttons.size
  )
  text('show-alert', outcomes[kind][0])
  text('show-comparison', outcomes[kind][1])
  el('company-control').hidden = !active
  countButtons.forEach((b) =>
    b.setAttribute('aria-pressed', String(Number(b.dataset.count) === companies))
  )
  el('show-pending').hidden = !isServiceKind(kind)
  el('show-pending').setAttribute('aria-pressed', String(pending))
  el('show-alert').setAttribute('aria-pressed', String(active && !pending))
  const { local } = exerciseState()
  el('local-decision').dataset.status = local?.status ?? 'approved'
  text(
    'local-status',
    !local
      ? 'Approved work'
      : local.historical
        ? 'Private brief · Earlier activity'
        : local.status === 'verify-approval'
          ? 'Verify approval privately'
          : local.status === 'review-connection'
            ? 'Review connection privately'
            : 'Private brief · Investigate'
  )
  // This synthetic view never copies a private domain or organization ID into a download.
  const ownCheck = local?.check.replace(/this (new )?address/g, 'the new address in your logs')
  text('local-check', ownCheck ?? example.action)
  const fewer = active && companies < 3
  const limited = fewer || pending
  text(
    'group-check',
    !permitted
      ? 'Sharing is off. The local decision stays with your team.'
      : pending
        ? 'Missing approval records cannot establish that the activity was unauthorized.'
        : fewer
          ? (companies === 1 ? 'Only your company reported.' : 'Two companies reported.') +
            ' Three eligible companies must match to share a warning.'
          : ready
            ? 'Three companies met the rule. Authorized teams can investigate the pattern. Its cause remains unconfirmed.'
            : 'The reports do not meet the sharing rule. Check your own evidence independently.'
  )
  el('show-comparison').setAttribute('aria-pressed', String(!active))
  text(
    'match-scope',
    isServiceKind(kind)
      ? 'Each company must use the same service and meet the same rule.'
      : 'The software version and internet address must match.'
  )
  const comparisonCase = examples.find((item) => item.id === other)!
  const compare = el('compare-case') as HTMLAnchorElement
  compare.hidden = !permitted
  compare.href = '#' + comparisonCase.link
  compare.textContent =
    (active && !pending ? 'Compare with · ' : 'See another outcome · ') +
    comparisonCase.label +
    ' →'
  text('rule-summary', ruleText(kind))
  text('metric-briefs', ready ? '1' : '0')
  text('brief-count', ready ? 'brief shared' : 'briefs shared')
  const consent = field('consent').checked
  const recipient = field('recipient').checked
  const permissionIssue = [
    !consent && 'The companies haven’t agreed to share their reports.',
    !recipient && 'Your team doesn’t have permission to receive a brief.',
  ]
    .filter(Boolean)
    .join(' ')
  el('observations').hidden = !permitted || limited
  el('observations')
    .querySelectorAll('li')
    .forEach((line, i) => {
      const label = line.querySelector('strong')!
      const symbols = isServiceKind(kind)
        ? kind === 'file-encryption' || kind === 'ai-access'
          ? ['file', 'wave', 'seal']
          : kind === 'domain-change'
            ? ['globe', 'tree', 'seal']
            : ['lock', 'branch', 'seal']
        : kind === 'approval-burst'
          ? ['lock', 'seal', 'branch']
          : kind === 'regular-checkins'
            ? ['globe', 'wave', 'tree']
            : kind === 'unusual-upload'
              ? ['file', 'wave', 'globe']
              : ['box', 'globe', 'branch']
      label.replaceChildren(icon(symbols[i]!), headings[i]!)
      const event = example.observations[i]
      line.classList.toggle('unreported', permitted && !limited && event === null)
      line.querySelector('span')!.textContent =
        permitted && !limited
          ? (event ??
            (i === 0
              ? 'No company reported installing an update.'
              : 'No company reported the tool starting an unexpected program.'))
          : ''
    })
  el('verdict').classList.toggle('warn', ready)
  text(
    'headline',
    !permitted
      ? 'Sharing is off'
      : pending
        ? (local?.title ?? example.label) + ' · Approval unknown'
        : fewer && kind === 'correlated'
          ? 'An update starts an unexpected program'
          : example.title
  )
  text('story', permitted ? example.story : example.label + ' · ' + permissionIssue)
  text(
    'decision-title',
    ready
      ? 'Why teams can share a warning'
      : permitted
        ? 'Why there is no shared brief'
        : 'Why can’t I see the reports?'
  )
  text(
    'explanation',
    !permitted
      ? 'Shared details and the download are withheld. A private review can proceed even when nobody agrees to share.'
      : pending
        ? 'The team could not confirm approval. The event stays open for review and cannot support a shared warning.'
        : fewer
          ? 'Repeated alerts at the same company still count once. Another team may have a different software version, a reporting outage or no matching events.'
          : example.reason
  )
  text(
    'case-action',
    permitted
      ? pending
        ? 'Confirm the scope and time with the service owner. Follow your incident response plan immediately if you see harm.'
        : fewer
          ? 'Investigate locally now. Select 3 companies to see what changes when more teams report this pattern.'
          : example.action
      : 'Under Sharing rules, turn on ' +
          [!consent && '“Companies allow sharing”', !recipient && '“Your team can receive briefs”']
            .filter(Boolean)
            .join(' and ') +
          ' to see the decision for this case.'
  )
  const privacy = el('case-privacy') as HTMLDetailsElement
  privacy.hidden = !permitted || !example.withheld
  privacy.open = false
  text(
    'private-fields',
    privacy.hidden
      ? ''
      : 'The company checks its own records. The service report leaves out ' +
          example.withheld +
          '. ' +
          (ready
            ? 'The brief includes the service, the rule it met, a rounded time range, the minimum company count and what to check.'
            : 'No brief is shared for this case.')
  )
  el('real-world').hidden = !permitted
  ;(el('real-world') as HTMLDetailsElement).open = false
  text('reference-note', example.context)
  text('reference-link', example.source + ' ↗')
  ;(el('reference-link') as HTMLAnchorElement).href = example.href
  el('released').hidden = !ready
  el('denied').hidden = ready
  button('export-brief').disabled = !ready
  button('check').disabled = button('edited').disabled = !ready
  el('proof-note').hidden = ready
  el('version-pair').hidden = !ready
  text(
    'proof-reason',
    ready
      ? ''
      : permitted
        ? 'In “' +
          example.label +
          '”, QuietSignal didn’t issue a shared brief. Your local decision is separate.'
        : permissionIssue
  )
  text(
    'brief-version',
    brief
      ? [brief.supplier.name.replace(/^Demo /, ''), brief.supplier.version]
          .filter(Boolean)
          .join(' ')
      : ''
  )
  el('verify-link').hidden = !ready
  el('fields').replaceChildren()
  text('destination', brief?.indicator.value ?? '')
  text('brief-check', brief?.check ?? '')
  const tool = brief?.supplier.name.replace(/^Demo /, '')
  const serviceBrief = brief?.indicator.kind === 'service-activity'
  text('trace-question', tool ? 'Where does your team use ' + tool + '?' : '')
  text(
    'trace-intro',
    serviceBrief
      ? 'Follow this service to a business process in a sample company.'
      : 'Follow the app to the component named in the warning.'
  )
  text(
    'edit-explanation',
    serviceBrief
      ? 'Changing the minimum from three companies to two makes a weaker warning look eligible. Check which copy the signature covers.'
      : 'Changing one digit in a software version could send your team to the wrong machines. Check the original, then try the edited copy.'
  )
  if (!ready)
    text(
      'edit-explanation',
      'This case has no signed brief to compare. Choose a case with a shared brief or verify an example you downloaded from this build.'
    )
  el('edit-field').hidden = !ready
  text('edit-field', serviceBrief ? 'Minimum companies required' : 'Software version in the brief')
  text('verify-label', tool ? 'Example report · ' + tool : '')
  const original = brief
    ? (brief.supplier.version ?? String(brief.corroboration.organizationsAtLeast))
    : ''
  text('original-version', original)
  const edited = el('edited-version')
  edited.replaceChildren()
  if (original)
    edited.append(
      original.slice(0, -1),
      make('mark', serviceBrief ? '2' : changeVersion(original).slice(-1))
    )
  if (profile >= 0) runExample(profile)
  text('receipt-key', '')
  el('compare-title').hidden = el('verify-label').hidden = !ready
  el('proof-buttons').hidden = !ready
  if (brief) {
    text('receipt-key', proof.key)
    const when = (stamp: number) =>
      new Date(stamp).toISOString().replace('T', ' ').slice(0, 16) + ' UTC'
    for (const [label, value] of [
      ['Start checking logs at', when(brief.correlationWindow.startMs)],
      ['Stop checking logs at', when(brief.correlationWindow.endMs)],
      ['Brief expires at', when(brief.expiresAtMs)],
    ]) {
      el('fields').append(make('dt', label!), make('dd', value!))
    }
  }
}
field('consent').onchange = field('recipient').onchange = renderCase
el('reset').onclick = () => {
  companies = 3
  field('consent').checked = field('recipient').checked = true
  pickCase(0)
}
el('export-brief').onclick = () => {
  const file = receipt()
  if (!file) return
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(new Blob([file], { type: 'application/json' }))
  anchor.download = 'QuietSignal-Example.json'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 2000)
}
// Local inventory. Never interpolate file fields into markup, URLs or the receipt.
const component = el('component') as HTMLSelectElement
function revealResults() {
  if (window.innerWidth <= 820) el('inventory-panel').scrollIntoView({ block: 'start' })
}
const inventory = field('inventory-file'),
  query = field('package')
const profiles = [
  { app: 'Checkout service', team: 'payments', connector: 'Payment connector' },
  { app: 'Staff scheduling portal', team: 'scheduling', connector: 'Calendar extension' },
  { app: 'Wallet service', team: 'wallet', connector: 'Blockchain connector' },
]
function sampleContext() {
  const rule = eligible() ? comparison(examples[chosen]!.id).rule : 'correlated'
  const { name, version } = outputs[rule]!.evidenceBriefs[0]!.supplier
  return { name: name.replace(/^Demo /, ''), version: version ?? '', rule }
}
function sampleId() {
  const { name, version } = sampleContext()
  return 'pkg:generic/' + name.toLowerCase() + '@' + version
}
const packageHelp = el('package-help').textContent!
let profile = -1
function runExample(i: number) {
  clearInventory()
  profile = i
  const item = profiles[i]!
  el('profiles').hidden = el('follow-up').hidden = false
  Array.from(el('profiles').children).forEach((b, j) =>
    b.setAttribute('aria-pressed', String(i === j))
  )
  el('input-fields').hidden = true
  const { name, version, rule } = sampleContext()
  el('try-id').hidden = isServiceKind(rule)
  if (isServiceKind(rule)) {
    const service = services[rule]
    text('file-kind', 'Fictional service map')
    text(
      'trace-title',
      'Where does the ' + ['store', 'hospital', 'wallet provider'][i] + ' use ' + service.name + '?'
    )
    const path = make('ol')
    for (const row of [useCases[rule][i]!, service.name, service.area]) path.append(make('li', row))
    const entry = examples[chosen]!
    el('result').replaceChildren(
      make('small', 'Read from the business process to the service and the records to review.'),
      path,
      make('h4', 'What to check next'),
      make('p', current()?.check ?? entry.action),
      make(
        'small',
        'This example uses a fictional service map. A software list alone cannot establish account permissions, transfers or file activity.'
      )
    )
    return
  }
  const inventory = structuredClone(checkout)
  const app = inventory.metadata.component
  const bridge = inventory.components[0]!
  const connector =
    rule === 'approval-burst'
      ? 'Sign-in module'
      : rule === 'regular-checkins'
        ? 'Service monitor'
        : rule === 'unusual-upload'
          ? 'File sync connector'
          : item.connector
  app.name = item.app
  if (i !== 0)
    app.purl = 'pkg:generic/' + (i === 1 ? 'staff-portal' : 'wallet-service') + '@' + app.version
  bridge.name = connector
  bridge.purl = 'pkg:generic/' + connector.toLowerCase().replaceAll(' ', '-') + '@' + bridge.version
  Object.assign(inventory.components[1]!, { name, version, purl: sampleId() })
  chooseDoc(inventory, true)
  text('trace-title', 'Does the ' + item.app.toLowerCase() + ' use ' + name + '?')
}
Array.from(el('profiles').querySelectorAll('button')).forEach(
  (b, i) => (b.onclick = () => runExample(i))
)
el('try-id').onclick = () => {
  el('input-fields').hidden = false
  el('try-id').hidden = true
  text('trace-title', 'Which version does this app use?')
  text(
    'package-help',
    'Change the version after @ to ' +
      changeVersion(sampleContext().version) +
      ', then choose Trace to app. The sample lists only ' +
      sampleContext().version +
      '.'
  )
  query.focus()
  query.setSelectionRange(query.value.lastIndexOf('@') + 1, query.value.length)
}
let documentValue: unknown,
  revision = 0
function clearInventory() {
  revision++
  profile = -1
  el('profiles').hidden = el('follow-up').hidden = true
  el('input-fields').hidden = false
  text('trace-title', 'Find a software component')
  text('package-help', packageHelp)
  documentValue = undefined
  inventory.value = query.value = ''
  component.replaceChildren()
  el('chooser').hidden = true
  text('file-kind', 'No file selected')
  for (const id of ['packages', 'overlap', 'result']) el(id).replaceChildren()
  button('trace').disabled = true
  el('result').append(
    make(
      'p',
      'Choose a software list from your team or select Use sample inventory to trace a component to an app.'
    )
  )
}
function trace() {
  const panel = el('result')
  panel.replaceChildren()
  if (!documentValue) return
  try {
    const result = traceInventory(documentValue, query.value.trim())
    const outcomes = {
      'path-found': [
        'The app lists this version',
        'Confirm the version on the machines running this app. A software list can be out of date.',
      ],
      'listed-only': [
        'Listed, but the connection is unclear',
        'The file lists this version but gives no path from the app to it. Ask the app owner for a software list that includes which components use each other.',
      ],
      'not-listed': [
        'No exact match',
        'This file does not list that exact package and version. Check whether the list is complete and up to date.',
      ],
      unknown: [
        'The file is missing details',
        'We couldn’t find that exact version. Check the missing details below and ask the app owner for a complete software list.',
      ],
    }
    const [title, note] = outcomes[result.outcome]
    const sampleMatch =
      profile >= 0 && query.value.trim() === sampleId() && result.outcome === 'path-found'
    panel.append(
      make(
        'h4',
        sampleMatch
          ? 'Yes. The list includes ' + sampleContext().name + ' ' + sampleContext().version + '.'
          : title
      )
    )
    if (result.path.length) {
      const path = make('ol')
      if (result.path.length > 1)
        panel.append(make('small', 'Read down the list. Each item uses the one below it.'))
      for (const row of result.path.slice(0, 50))
        path.append(make('li', row.name + (row.version ? '  ' + row.version : '')))
      panel.append(path)
      if (result.path.length > 50)
        panel.append(
          make(
            'small',
            'Showing the first 50 of ' +
              result.path.length +
              ' components. The full path ends at ' +
              result.path.at(-1)!.name +
              '.'
          )
        )
    }
    if (sampleMatch) {
      panel.append(
        make('h4', 'What to check next'),
        make(
          'p',
          'Ask the ' +
            profiles[profile]!.team +
            ' team to confirm that ' +
            sampleContext().name +
            ' ' +
            sampleContext().version +
            ' is running. A software list alone can’t establish that anything went wrong.'
        ),
        make(
          'p',
          current()?.check ??
            'Open a case with a shared brief in Network demo to compare this list with a specific warning.'
        )
      )
    } else {
      panel.append(make('p', note))
    }
    for (const message of result.caveats) panel.append(make('small', message))
  } catch (error) {
    panel.append(
      make('p', error instanceof Error ? error.message : 'Unable to trace this inventory.')
    )
  }
}
function chooseDoc(doc: unknown, isSample = false) {
  const target = sampleId()
  // Validate graph structure with a neutral, nonmatching query before listing IDs.
  traceInventory(doc, 'pkg:generic/quietsignal-validation@0')
  documentValue = doc
  text('file-kind', isSample ? 'Fictional software list' : 'Your software list')
  const d = doc as { metadata?: { component?: unknown }; components?: unknown[] }
  const todo = [d.metadata?.component, ...(d.components ?? [])]
  const choices = new Map<string, string>()
  for (let i = 0; i < todo.length; i++) {
    const row = todo[i] as
      | { name: string; version?: string; purl?: string; components?: unknown[]; scope?: string }
      | undefined
    if (row?.components) todo.push(...row.components)
    if (row?.purl && row.scope !== 'excluded') {
      try {
        exactId(row.purl)
        choices.set(row.purl, row.name + (row.version ? ' ' + row.version : ''))
      } catch {
        continue
      }
    }
  }
  component.append(new Option('Select software to trace…', ''))
  el('chooser').hidden = !choices.size || isSample
  for (const [id, name] of [...choices].slice(0, 500)) {
    component.append(new Option(name + ' · ' + id, id))
    const option = document.createElement('option')
    option.value = id
    el('packages').append(option)
  }
  query.value = isSample ? target : ''
  button('trace').disabled = false
  if (isSample) trace()
  else {
    text(
      'result',
      !choices.size
        ? 'This file has no usable package codes with versions. Ask for a software list that includes a Package URL for each component.'
        : 'Choose a component to see which app uses it, or enter its exact package code and version.' +
            (choices.size > 500 ? ' Suggestions show the first 500 IDs.' : '')
    )
    showCatalogMatches(doc)
  }
}
function showCatalogMatches(doc: unknown) {
  const area = el('overlap')
  area.replaceChildren(make('h4', 'Which known flaws does the whole file mention?'))
  const issues = (doc as { vulnerabilities?: unknown })?.vulnerabilities
  if (
    !Array.isArray(issues) ||
    issues.length > 10000 ||
    !issues.some((item) => typeof item?.id === 'string' && cvePattern.test(item.id))
  ) {
    area.append(
      make(
        'p',
        'There are no usable CVE numbers to compare. These numbers identify known flaws. Search Supplier watch by product name and check the versions listed there.'
      )
    )
    return
  }
  if (!feed) {
    const message = make('p', 'Loading the public catalog for a local comparison…')
    area.append(message)
    // Only the public asset is fetched. No document data enters a request.
    void ensureSnapshot().then(() => {
      if (documentValue === doc && !feed)
        message.textContent =
          'Catalog unavailable. No CVE comparison was made. Open Supplier watch to retry.'
    })
    return
  }
  const overlaps = declaredIssues(doc, feed)
  area.append(
    make(
      'small',
      'Compared with the CISA catalog published ' +
        date(feed.released) +
        '. Open Supplier watch to check for an update.'
    )
  )
  if (!overlaps?.length)
    area.append(
      make(
        'p',
        'None of the CVE numbers in the file appear in this edition of Supplier watch. Check the supplier’s notices for other flaws.'
      )
    )
  else {
    area.append(
      make(
        'p',
        overlaps.length +
          (overlaps.length === 1
            ? ' CVE number from this file appears'
            : ' CVE numbers from this file appear') +
          ' in Supplier watch. Each number identifies a known flaw. It could refer to a different component in this file or a problem your team has fixed. Check the affected versions with the supplier.'
      )
    )
    for (const [id, vendor, product] of overlaps.slice(0, 20))
      area.append(make('small', id + ' · ' + vendor + ' · ' + product))
    if (overlaps.length > 20) area.append(make('small', 'Showing the first 20 matches.'))
  }
}
let followTrace = false
el('trace-sample').onclick = () => {
  if (!current()) return
  followTrace = true
  show('inventory')
  if (!documentValue || profile >= 0) {
    runExample(0)
  } else {
    text(
      'result',
      'Your file is still open. Choose “Use sample inventory” to switch to the example.'
    )
  }
}
el('sample').onclick = () => {
  runExample(0)
  revealResults()
}
el('clear').onclick = clearInventory
window.addEventListener('hashchange', () => {
  if (location.hash === '#inventory' && followTrace) revealResults()
  followTrace = false
})
el('choose').onclick = () => inventory.click()
inventory.onchange = async () => {
  const file = inventory.files?.[0]
  if (!file) return
  clearInventory()
  const ticket = revision
  try {
    if (file.size > 5 * 1024 * 1024) {
      text(
        'result',
        'This inventory is too large. Ask the app owner for a software list for one app, up to 5 MB.'
      )
      revealResults()
      return
    }
    const content = await file.text()
    if (ticket !== revision) return
    chooseDoc(parseInventory(content))
    revealResults()
  } catch {
    if (ticket === revision) {
      clearInventory()
      text(
        'result',
        'Cannot read this inventory. Choose a CycloneDX JSON file (version 1.4–1.7) under 5 MB. If it still fails, ask the app owner to check for missing or duplicate component IDs.'
      )
      revealResults()
    }
  }
}
component.onchange = () => {
  query.value = component.value
  if (query.value) trace()
  else text('result', 'Choose a component from the list or enter its package code below.')
}
query.oninput = () => {
  component.value = ''
  text(
    'result',
    documentValue
      ? 'Choose Trace to app to look for this exact version.'
      : 'Choose a file or use the sample inventory before searching.'
  )
}
query.onkeydown = (e) => {
  if (e.key === 'Enter' && documentValue) trace()
}
el('trace').onclick = trace
runExample(0)
renderCase()

const watched = new Set<string>()
let offset = 0,
  only = false
const filter = field('filter')
function showEdition(next: Catalog) {
  feed = next
  text('edition', 'CISA edition · ' + date(next.released))
  text('count', next.rows.length.toLocaleString('en-US') + ' catalog entries')
  if (!publicHost) {
    refresh.hidden = true
    text(
      'feed-status',
      'Showing the catalog included with this release. Live updates are unavailable here.'
    )
  } else if (!refresh.disabled) {
    text(
      'feed-status',
      'Showing the catalog included with this release. Check for updates to get the latest edition.'
    )
  }
  offset = 0
  renderList()
  if (profile < 0 && documentValue) showCatalogMatches(documentValue)
}
const publicHost = ['https://quietsignal.netlify.app', 'https://angelnycc.github.io'].includes(
  location.origin
)
const refresh = button('refresh-catalog')
refresh.hidden = !publicHost && !snapshotPath
let checkedAt = 0
let sourceData: FeedInfo | undefined
let showEarly = false
const localTime = (ms: number) =>
  new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  })
const freshness = (stamp: number | null | undefined, age: number) =>
  stamp
    ? (Date.now() - stamp > age ? 'Delayed · ' : 'Checked · ') + localTime(stamp)
    : 'No check recorded'
function sourceStatus() {
  // Expire time-sensitive metadata even when a scheduled read fails or the tab was asleep.
  if (sourceData) {
    const now = Date.now()
    const fresh = sourceData.disclosures.filter((d) => now - Date.parse(d.published) <= 86400000)
    let removed = fresh.length !== sourceData.disclosures.length
    sourceData.disclosures = fresh
    for (const [id, forecast] of Object.entries(sourceData.epss ?? {})) {
      if (now - Date.parse(forecast.date) >= 172800000) {
        delete sourceData.epss![id]
        removed = true
      }
    }
    if (removed) {
      offset = 0
      renderList()
    }
  }
  text('qs-kev-time', freshness(sourceData?.checkedAt, 360000))
  text('qs-cve-time', freshness(sourceData?.disclosuresCheckedAt, 1800000))
  text('qs-new-count', sourceData?.disclosures.length?.toString() ?? '—')
}
function selectSource(early: boolean) {
  showEarly = early
  offset = 0
  el('qs-kev').setAttribute('aria-pressed', String(!early))
  el('qs-cve').setAttribute('aria-pressed', String(early))
  text('qs-date-column', early ? 'CVE published' : 'Added by CISA')
  text(
    'qs-desc',
    early
      ? 'A limited sample from the CVE Program’s recent changes. Only the first named product is shown. Exploitation is unconfirmed in this catalog. Check the vendor notice.'
      : 'CISA lists flaws used in real attacks. Its date shows when CISA added the flaw. Check the vendor notice to see if your installed version is affected.'
  )
  renderList()
}
button('qs-kev').onclick = () => selectSource(false)
button('qs-cve').onclick = () => selectSource(true)
sourceStatus()
async function publicJSON(url: URL, timeoutMs: number): Promise<unknown> {
  const response = await fetch(url, {
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!response.ok) throw Error('Catalog unavailable')
  return response.json()
}
let snapshotLoad: Promise<void> | undefined
async function ensureSnapshot() {
  if (feed || !snapshotPath) return
  if (snapshotLoad) return snapshotLoad
  snapshotLoad = (async () => {
    const url = new URL(snapshotPath, location.href)
    if (
      url.origin !== location.origin ||
      !['http:', 'https:'].includes(url.protocol) ||
      url.search ||
      url.hash ||
      url.username ||
      url.password ||
      !url.pathname.endsWith('.json')
    )
      throw Error('Invalid snapshot URL')
    const next = readProjection(await publicJSON(url, 8000))
    publication(next, next, Date.now())
    if (!feed) showEdition(next)
  })()
    .catch(() => {
      // A live check can still succeed. Never represent a failed read as an empty list.
    })
    .finally(() => {
      snapshotLoad = undefined
    })
  return snapshotLoad
}
async function checkCatalog(force = false) {
  if (
    (!publicHost && feed) ||
    refresh.disabled ||
    (!force && checkedAt && Date.now() - checkedAt < 120_000)
  )
    return
  refresh.disabled = true
  checkedAt = Date.now()
  text(
    'feed-status',
    publicHost ? 'Checking CISA’s catalog for changes…' : 'Loading the public catalog…'
  )
  if (!feed) renderList()
  try {
    // Start both reads together. Validate updates against the pinned edition when available.
    const [raw] = await Promise.all([
      publicHost
        ? publicJSON(
            new URL('https://quietsignal.netlify.app/.netlify/functions/kev-catalog'),
            16000
          ).catch(() => null)
        : null,
      ensureSnapshot(),
    ])
    if (!publicHost && feed) return
    if (!raw) throw Error('No update')
    const next = readProjection(raw)
    const info = readFeedInfo(raw, next)
    if (info && sourceData && info.checkedAt < sourceData.checkedAt) throw Error('Older check')
    const changed = publication(feed ?? next, next, Date.now())
    const checkTime = new Date().toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    })
    const watchedChanges = changed.filter((row) => watched.has(row[1])).length
    const priorNew = new Set(sourceData?.disclosures.map((d) => d.id))
    const newWatched =
      info?.disclosures.filter((d) => watched.has(d.vendor) && !priorNew.has(d.id)).length ?? 0
    const infoChanged = JSON.stringify(info) !== JSON.stringify(sourceData)
    sourceData = info
    sourceStatus()
    if (next.released !== feed?.released) showEdition(next)
    else if (infoChanged) renderList()
    text(
      'feed-status',
      'Checked at ' +
        checkTime +
        '. ' +
        (changed.length
          ? changed.length +
            ' new or revised ' +
            (changed.length === 1 ? 'entry' : 'entries') +
            '. '
          : '') +
        (watchedChanges ? watchedChanges + ' on your watchlist. ' : '') +
        (newWatched ? newWatched + ' recent disclosures on your watchlist. ' : '') +
        (info && Date.now() - info.checkedAt > 360000
          ? 'CISA check delayed. Using the last saved data. '
          : '') +
        'Rechecks every 2 minutes while this view is active.'
    )
  } catch {
    text(
      'feed-status',
      feed
        ? 'Couldn’t confirm the latest edition. Showing the list published ' +
            date(feed.released) +
            '. Try again or open the original catalog.'
        : 'Catalog unavailable. No comparison was made. Retry or open the original catalog.'
    )
  } finally {
    refresh.disabled = false
    if (!feed) renderList()
  }
}
refresh.onclick = () => void checkCatalog(true)
if (publicHost) {
  const checkWhenVisible = () => {
    sourceStatus()
    if (checkedAt && !document.hidden && el('suppliers').getClientRects().length)
      void checkCatalog()
  }
  document.addEventListener('visibilitychange', checkWhenVisible)
  window.setInterval(checkWhenVisible, 15_000)
}
function renderList() {
  if (!feed) {
    button('previous').disabled = button('next').disabled = true
    text('page', refresh.disabled ? 'Loading catalog…' : 'No catalog available')
    return
  }
  const term = filter.value.trim().toLowerCase()
  const source = showEarly
    ? (sourceData?.disclosures ?? []).map(
        ({ id, vendor, product, published }): Catalog['rows'][number] => [
          id,
          vendor,
          product,
          published,
        ]
      )
    : feed.rows
  const rows = source.filter(
    ([id, supplier, product]) =>
      (!only || watched.has(supplier)) &&
      [id, supplier, product].some((v) => v.toLowerCase().includes(term))
  )
  if (offset >= rows.length) offset = 0
  const limit = 7
  const list = el('list')
  const focused = list.contains(document.activeElement)
    ? document.activeElement?.getAttribute('data-source-key')
    : null
  list.replaceChildren()
  text('only', only ? 'Show all suppliers' : 'Watchlist (' + watched.size + ')')
  el('only').setAttribute('aria-pressed', String(only))
  if (!rows.length)
    list.append(
      make(
        'p',
        showEarly && !source.length
          ? 'No recent records in this sample. Check the source time above. An empty sample cannot establish safety.'
          : only && !watched.size
            ? 'Your watchlist is empty. Choose Show all suppliers, then select the star beside a company.'
            : only
              ? 'No starred supplier matches your search. Choose Show all suppliers to search the full catalog.'
              : 'No entry matches that name or CVE number in this edition. Check the spelling or search for the supplier instead of the product.'
      )
    )
  for (const [id, supplier, product, added] of rows.slice(offset, offset + limit)) {
    const row = make('div')
    const star = document.createElement('button')
    star.dataset.sourceKey = 'star-' + id
    star.append(icon('star'))
    star.setAttribute('aria-label', 'Watch ' + supplier + ' · ' + id)
    star.setAttribute('aria-pressed', String(watched.has(supplier)))
    star.onclick = () => {
      const index = Array.from(list.children).indexOf(row)
      if (watched.has(supplier)) watched.delete(supplier)
      else watched.add(supplier)
      text(
        'watch-feedback',
        watched.has(supplier)
          ? 'Added all entries for ' + supplier + ' to this tab’s watchlist.'
          : 'Removed all entries for ' + supplier + ' from this tab’s watchlist.'
      )
      renderList()
      ;(list.children[index]?.querySelector('button') ?? el('only')).focus({ preventScroll: true })
    }
    const name = make('div')
    name.append(make('strong', supplier), make('span', product))
    const link = document.createElement('a')
    link.dataset.sourceKey = 'link-' + id
    link.textContent = id + ' ↗'
    link.href = 'https://www.cve.org/CVERecord?id=' + encodeURIComponent(id)
    link.target = '_blank'
    link.rel = 'noreferrer'
    const when = make('time', date(added))
    when.setAttribute('datetime', added)
    when.setAttribute('aria-label', (showEarly ? 'Published ' : 'Added by CISA ') + date(added))
    if (!showEarly) {
      const published = sourceData?.published[id],
        seen = sourceData?.firstSeen[id]
      const stamp = make(
        'span',
        (published ? 'CVE published ' + date(published) : 'CVE date unavailable') +
          (seen ? ' · First seen here ' + localTime(seen) : '')
      )
      stamp.className = 'qs-stamp'
      name.append(stamp)
    }
    const prediction = sourceData?.epss?.[id]
    if (prediction && Date.now() - Date.parse(prediction.date) < 172800000) {
      const badge = make(
        'span',
        'EPSS · ' + (100 * prediction.score).toFixed(2) + '% · ' + date(prediction.date)
      )
      badge.className = 'qs-stamp'
      name.append(badge)
    }
    row.append(star, name, link, when)
    list.append(row)
  }
  if (focused)
    list
      .querySelector<HTMLElement>('[data-source-key="' + focused + '"]')
      ?.focus({ preventScroll: true })
  text(
    'page',
    rows.length
      ? offset + 1 + '–' + Math.min(offset + limit, rows.length) + ' of ' + rows.length + ' results'
      : '0 results'
  )
  button('previous').disabled = !offset
  button('next').disabled = offset + limit >= rows.length
}
filter.oninput = () => {
  offset = 0
  renderList()
}
for (const item of Array.from(
  document.querySelectorAll<HTMLButtonElement>('[data-supplier], #all-rows')
)) {
  item.onclick = () => {
    filter.value = item.dataset.supplier ?? ''
    only = false
    offset = 0
    renderList()
  }
}
el('only').onclick = () => {
  only = !only
  filter.value = ''
  offset = 0
  renderList()
}
el('next').onclick = () => {
  offset += 7
  renderList()
}
el('previous').onclick = () => {
  offset -= 7
  renderList()
}
if (feed) showEdition(feed)
else renderList()

field('key').value = proof.key
field('key').oninput = resetProof
el('reset-key').onclick = () => {
  field('key').value = proof.key
  resetProof()
}
async function verify(file?: File, compareEdit = false) {
  const ticket = ++verification
  const target = el('verified')
  target.classList.remove('checked', 'failed')
  if (!globalThis.crypto?.subtle) {
    text(
      'verified',
      'This browser cannot check signatures here. Open the site in a current browser using a secure connection.'
    )
    return
  }
  const key = file ? field('key').value.trim() : proof.key
  text('verified', 'Checking signature…')
  try {
    if (file && file.size > 65536) throw Error()
    const data = file ? await file.text() : receipt()
    if (!data) throw Error()
    const checked = await verifyReceipt(data, key, Date.now())
    if (ticket !== verification) return
    if (compareEdit) {
      // Compare a separate in-memory copy. Neither export nor customer input changes.
      const copy = JSON.parse(data)
      const item = copy.evidenceBriefs[0]
      const service = item.indicator.kind === 'service-activity'
      const original = service ? item.corroboration.organizationsAtLeast : item.supplier.version
      const edited = service ? 2 : changeVersion(original)
      if (service) item.corroboration.organizationsAtLeast = edited
      else item.supplier.version = edited
      try {
        await verifyReceipt(JSON.stringify(copy), key, Date.now())
      } catch (error) {
        if (ticket !== verification) return
        if (!(error instanceof Error) || error.message !== 'Signature mismatch') throw error
        target.classList.add('failed')
        target.replaceChildren(
          make('h4', 'Edit detected'),
          make(
            'p',
            (service
              ? 'The original passed. The signature covers a minimum company count of '
              : 'The original passed. The signature covers version ') +
              original +
              ', so the copy showing ' +
              edited +
              ' failed. With a real report, ask the sender for a fresh signed copy before using it.'
          )
        )
        return
      }
      throw Error()
    }
    target.classList.add('checked')
    target.replaceChildren(
      make('h4', 'Signature verified'),
      make(
        'p',
        (file ? 'This file' : 'The original example') +
          ' matches the signature for this key. ' +
          (checked.expired ? 'This brief has expired. Use it only for practice. ' : '') +
          'The signed details are unchanged. Check your own records to see whether the warning applies to you.'
      )
    )
  } catch {
    if (ticket !== verification) return
    target.classList.add('failed')
    target.replaceChildren(
      make('h4', 'Could not verify'),
      make(
        'p',
        file
          ? 'Choose the original signed JSON file and paste the public key you saved when you downloaded it. A different key or an edited report can cause this result. If it still fails, get a fresh copy from the sender.'
          : 'Try the original in a current browser that supports digital signatures.'
      )
    )
  }
}
function showCheck(file?: File, compareEdit = false) {
  const task = verify(file, compareEdit)
  const ticket = verification
  void task.then(() => {
    if (ticket === verification && el('verified').getBoundingClientRect().bottom > innerHeight)
      el('verified').scrollIntoView({ block: 'center' })
  })
}
el('check').onclick = () => showCheck()
el('edited').onclick = () => showCheck(undefined, true)
el('load-proof').onclick = () => field('proof-file').click()
field('proof-file').onchange = () => {
  const f = field('proof-file').files?.[0]
  field('proof-file').value = ''
  if (f) showCheck(f)
}
navigate()
