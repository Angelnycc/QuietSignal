import type { demoData } from '../demo/website'
import { verifyReceipt, payload } from '../intelligence/proof'
import { declaredIssues, type Catalog } from '../intelligence/catalog'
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
const feed: Catalog = read('public-data')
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
landscape()

// The URL contains a tool name only. File contents and queries remain in memory.
const tools = ['dashboard', 'inventory', 'suppliers', 'verify']
const menu = el('menu-toggle')
function openMenu(show: boolean) {
  menu.setAttribute('aria-expanded', String(show))
  menu.textContent = show ? 'Close −' : 'Menu +'
  el('primary-nav').classList.toggle('open', show)
}
menu.onclick = () => openMenu(menu.getAttribute('aria-expanded') !== 'true')
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    openMenu(false)
    menu.focus()
  }
})
function navigate() {
  const id = location.hash.slice(1)
  const target = tools.includes(id) ? id : 'dashboard'
  if (tools.includes(id) || !id || id === 'top') {
    for (const name of tools) el(name).hidden = name !== target
    document.querySelectorAll<HTMLAnchorElement>('.toolnav a').forEach((link) => {
      if (link.hash === '#' + target) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    })
  }
  if (tools.includes(id)) el('tools').scrollIntoView()
  else if (['faq', 'architecture', 'top'].includes(id)) el(id).scrollIntoView()
}
function show(id: string) {
  if (location.hash === '#' + id) navigate()
  else location.hash = id
}
document.addEventListener('click', (event) => {
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[href^="#"]')
  if (!link) return
  event.preventDefault()
  openMenu(false)
  show(link.hash.slice(1))
})
window.addEventListener('hashchange', navigate)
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
  control.onclick = () => selectTab(i)
  control.onkeydown = (e) => {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault()
      selectTab(e.key === 'Home' ? 0 : e.key === 'End' ? 1 : 1 - i)
    }
  }
})

const examples = [
  ['correlated', 'Shared suspicious sequence', ''],
  [
    'duplicate-reports',
    'One company, 50 reports',
    'Fifty reports from one company still count as one source. We need reports from three different companies.',
  ],
  [
    'benign-overlap',
    'Shared destination only',
    'Several companies contacted the same address. Too few reported an unusual program starting after the update.',
  ],
  [
    'expired',
    'Expired evidence',
    'These observations fall outside the 30-minute window. Older reports cannot establish a new warning.',
  ],
  [
    'revoked-member',
    'Revoked member',
    'One member lost access. Without that member’s reports, too few companies remain to confirm a pattern.',
  ],
] as const
let chosen = 0
examples.forEach(([, name], i) => {
  const option = document.createElement('button')
  option.setAttribute('aria-label', name)
  option.append(make('span', '0' + (i + 1)), make('span', name), icon('arrow'))
  option.onclick = () => {
    chosen = i
    renderCase()
  }
  el('scenarios').append(option)
})
function eligible() {
  return field('consent').checked && field('recipient').checked
}
function current() {
  const output = outputs[examples[chosen]![0]]!
  return eligible() ? output.evidenceBriefs[0] : undefined
}
function receipt() {
  const brief = current()
  return brief ? JSON.stringify({ ...payload([brief]), signature: proof.signature }) : null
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
  Array.from(el('scenarios').children).forEach((child, i) =>
    child.setAttribute('aria-pressed', String(i === chosen))
  )
  text('case-label', 'Case 0' + (chosen + 1) + ' / 05')
  text('metric-briefs', ready ? '01' : '00')
  text('plural', ready ? '' : 's')
  text('verdict', ready ? 'Investigate' : eligible() ? 'No match' : 'Private')
  el('verdict').classList.toggle('warn', ready)
  text(
    'headline',
    brief
      ? brief.supplier.name.replace(/^Demo /, '') + ' ' + brief.supplier.version
      : 'No corroborated warning'
  )
  text(
    'explanation',
    !eligible()
      ? 'Disclosure withheld. Contributors must consent and the recipient must be approved.'
      : brief
        ? 'At least ' +
          brief.corroboration.organizationsAtLeast +
          ' companies saw the update connect to the same new address. At least ' +
          brief.corroboration.sequenceOrganizationsAtLeast +
          ' also saw an unusual program start. Check your systems before drawing conclusions.'
        : examples[chosen]![2]
  )
  el('released').hidden = !ready
  el('denied').hidden = ready
  button('export-brief').disabled = !ready
  button('check').disabled = !ready
  el('proof-note').hidden = ready
  el('verify-link').hidden = !ready
  el('fields').replaceChildren()
  text('destination', brief?.indicator.value ?? '')
  if (brief) {
    text('receipt-key', proof.key)
    const when = (stamp: number) =>
      new Date(stamp).toISOString().replace('T', ' ').slice(0, 16) + ' UTC'
    for (const [label, value] of [
      ['Look from', when(brief.correlationWindow.startMs)],
      ['Look until', when(brief.correlationWindow.endMs)],
      ['Sample expires', when(brief.expiresAtMs)],
      ['Rule', brief.correlationPolicyVersion],
    ]) {
      el('fields').append(make('dt', label!), make('dd', value!))
    }
  }
}
field('consent').onchange = field('recipient').onchange = renderCase
el('reset').onclick = () => {
  chosen = 0
  field('consent').checked = field('recipient').checked = true
  renderCase()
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
renderCase()

// Local inventory. Never interpolate file fields into markup, URLs or the receipt.
const component = el('component') as HTMLSelectElement
function revealResults() {
  if (window.innerWidth <= 820) el('inventory-panel').scrollIntoView({ block: 'start' })
}
const inventory = field('inventory-file'),
  query = field('package')
const profiles = [
  {
    app: 'Checkout service',
    connector: 'Payment connector',
    title: 'Could checkout be affected?',
    advice:
      'Check the checkout server for the connection in the brief. Confirm the installed version with the payments team.',
  },
  {
    app: 'Staff scheduling portal',
    connector: 'Calendar extension',
    title: 'Could scheduling be affected?',
    advice:
      'Ask the scheduling team to check the calendar extension and its network activity. Keep staff records in the hospital.',
  },
  {
    app: 'Wallet service',
    connector: 'Blockchain access client',
    title: 'Could wallet access be affected?',
    advice:
      'Inspect the software that connects the wallet service to the blockchain. This warning alone cannot establish a problem with a smart contract.',
  },
]
const sampleId = 'pkg:generic/maintenancetool@4.2.1'
let profile = -1
function runExample(i: number) {
  clearInventory()
  profile = i
  const item = profiles[i]!
  const inventory = structuredClone(checkout)
  const app = inventory.metadata.component
  const bridge = inventory.components[0]!
  if (i !== 0) {
    app.name = item.app
    app.purl = 'pkg:generic/' + (i === 1 ? 'staff-portal' : 'wallet-service') + '@' + app.version
    bridge.name = item.connector
    bridge.purl =
      'pkg:generic/' + (i === 1 ? 'calendar' : 'blockchain-client') + '@' + bridge.version
  }
  chooseDoc(inventory, true)
  text('trace-title', item.title)
  el('profiles').hidden = el('follow-up').hidden = false
  Array.from(el('profiles').children).forEach((b, j) =>
    b.setAttribute('aria-pressed', String(i === j))
  )
  el('input-fields').hidden = true
  el('try-id').hidden = false
}
Array.from(el('profiles').querySelectorAll('button')).forEach(
  (b, i) => (b.onclick = () => runExample(i))
)
el('try-id').onclick = () => {
  el('input-fields').hidden = false
  el('try-id').hidden = true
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
  text('trace-title', 'Trace a dependency')
  documentValue = undefined
  inventory.value = query.value = ''
  component.replaceChildren()
  el('chooser').hidden = true
  text('file-kind', 'No file selected')
  for (const id of ['packages', 'overlap', 'result']) el(id).replaceChildren()
  button('trace').disabled = true
  el('result').append(
    make('p', 'Choose a file or try the example to see how software connects to an application.')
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
        'Dependency confirmed',
        'Check whether this version is deployed. A dependency alone cannot confirm a compromise.',
      ],
      'listed-only': [
        'Listed without a proven path',
        'The component is listed, but the file does not show how the application uses it.',
      ],
      'not-listed': [
        'No exact match',
        'The file does not list this exact ID. Check that the inventory is complete and current.',
      ],
      unknown: [
        'Incomplete evidence',
        'No exact match was found. Missing data limits what can be concluded.',
      ],
    }
    const [title, note] = outcomes[result.outcome]
    panel.append(make('h4', title))
    if (result.path.length) {
      const path = make('ol')
      for (const row of result.path.slice(0, 50))
        path.append(make('li', row.name + (row.version ? '  ' + row.version : '')))
      if (result.path.length > 50)
        path.append(make('li', 'Showing the first 50 of ' + result.path.length + ' steps.'))
      panel.append(path)
    }
    panel.append(
      make(
        'p',
        profile >= 0 && query.value.trim() === sampleId && result.outcome === 'path-found'
          ? profiles[profile]!.advice + ' A dependency alone does not prove an attack.'
          : note
      )
    )
    for (const message of result.caveats) panel.append(make('small', message))
  } catch (error) {
    panel.append(
      make('p', error instanceof Error ? error.message : 'Unable to trace this inventory.')
    )
  }
}
function chooseDoc(doc: unknown, isSample = false) {
  const target = sampleId
  // Validate graph structure with a neutral, nonmatching query before listing IDs.
  traceInventory(doc, 'pkg:generic/quietsignal-validation@0')
  documentValue = doc
  text('file-kind', isSample ? 'Fictional inventory' : 'Your local inventory')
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
      'Type or select a package ID to trace its path.' +
        (choices.size > 500 ? ' Suggestions show the first 500 IDs.' : '')
    )
    const overlaps = declaredIssues(doc, feed)
    const area = el('overlap')
    area.append(make('h4', 'Known exploitation · whole file'))
    if (!overlaps?.length)
      area.append(
        make(
          'p',
          overlaps === null
            ? 'No usable vulnerability list. Package names alone cannot identify known flaws.'
            : 'No declared vulnerability IDs matched this snapshot. This does not establish safety.'
        )
      )
    else {
      area.append(
        make(
          'p',
          overlaps.length +
            ' declared vulnerability IDs also appear in the public catalog. Check each supplier’s assessment. These may include resolved or unaffected entries.'
        )
      )
      for (const [id, vendor, product] of overlaps.slice(0, 20))
        area.append(make('small', id + ' · ' + vendor + ' · ' + product))
      if (overlaps.length > 20) area.append(make('small', 'Showing the first 20 matches.'))
    }
  }
}
el('trace-sample').onclick = () => {
  if (!current()) return
  show('inventory')
  if (!documentValue || profile >= 0) {
    runExample(0)
  } else {
    text(
      'result',
      'Your file is still open. Choose “Use sample inventory” to replace it with the example.'
    )
  }
}
el('sample').onclick = () => {
  runExample(0)
  revealResults()
}
el('clear').onclick = clearInventory
window.addEventListener('hashchange', () => {
  if (location.hash === '#inventory' && documentValue) revealResults()
})
el('choose').onclick = () => inventory.click()
inventory.onchange = async () => {
  const file = inventory.files?.[0]
  if (!file) return
  clearInventory()
  const ticket = revision
  try {
    if (file.size > 5 * 1024 * 1024) throw Error()
    const content = await file.text()
    if (ticket !== revision) return
    chooseDoc(parseInventory(content))
    revealResults()
  } catch {
    if (ticket === revision) {
      clearInventory()
      text('result', 'Cannot read this inventory. Check its format, size and component references.')
      revealResults()
    }
  }
}
component.onchange = () => {
  query.value = component.value
  if (query.value) trace()
  else text('result', '')
}
query.oninput = () => {
  component.value = ''
  text('result', '')
}
query.onkeydown = (e) => {
  if (e.key === 'Enter' && documentValue) trace()
}
el('trace').onclick = trace
clearInventory()

const watched = new Set<string>()
let offset = 0,
  only = false
const filter = field('filter')
text('edition', 'Published ' + date(feed.released))
text('count', feed.rows.length.toLocaleString('en-US') + ' catalog entries')
function renderList() {
  const term = filter.value.trim().toLowerCase()
  const rows = feed.rows.filter(
    ([id, supplier, product]) =>
      (!only || watched.has(supplier)) &&
      [id, supplier, product].some((v) => v.toLowerCase().includes(term))
  )
  if (offset >= rows.length) offset = 0
  const limit = 7
  const list = el('list')
  list.replaceChildren()
  text('only', 'Watchlist (' + watched.size + ')')
  el('only').setAttribute('aria-pressed', String(only))
  if (!rows.length)
    list.append(
      make(
        'p',
        only && !watched.size
          ? 'Select a star in the full list to watch a supplier. Press Watchlist again to see all entries.'
          : 'No matches. Try another search or change the watchlist filter.'
      )
    )
  for (const [id, supplier, product, added] of rows.slice(offset, offset + limit)) {
    const row = make('div')
    const star = document.createElement('button')
    star.append(icon('star'))
    star.setAttribute('aria-label', 'Watch ' + supplier + ' · ' + id)
    star.setAttribute('aria-pressed', String(watched.has(supplier)))
    star.onclick = () => {
      const index = Array.from(list.children).indexOf(row)
      if (watched.has(supplier)) watched.delete(supplier)
      else watched.add(supplier)
      renderList()
      ;(list.children[index]?.querySelector('button') ?? el('only')).focus({ preventScroll: true })
    }
    const name = make('div')
    name.append(make('strong', supplier), make('span', product))
    const link = document.createElement('a')
    link.textContent = id + ' ↗'
    link.href = 'https://www.cve.org/CVERecord?id=' + encodeURIComponent(id)
    link.target = '_blank'
    link.rel = 'noreferrer'
    row.append(star, name, link, make('time', date(added)))
    list.append(row)
  }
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
el('only').onclick = () => {
  only = !only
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
renderList()

field('key').value = proof.key
field('key').oninput = resetProof
async function verify(file?: File) {
  const ticket = ++verification
  const target = el('verified')
  if (!globalThis.crypto?.subtle) {
    text('verified', 'Use a modern browser on HTTPS or localhost to verify this signature.')
    return
  }
  const key = field('key').value.trim()
  text('verified', 'Checking signature…')
  try {
    if (file && file.size > 65536) throw Error()
    const data = file ? await file.text() : receipt()
    if (!data) throw Error()
    const checked = await verifyReceipt(data, key, Date.now())
    if (ticket !== verification) return
    target.replaceChildren(
      make('h4', 'Signature verified'),
      make(
        'p',
        'This fictional brief matches the supplied key. ' +
          (checked.expired ? 'The sample window has expired.' : 'The sample window is open.') +
          ' No incident is confirmed.'
      )
    )
  } catch {
    if (ticket === verification)
      text(
        'verified',
        'Could not verify. Check the key, the unchanged original download and browser support for Ed25519.'
      )
  }
}
el('check').onclick = () => void verify()
el('load-proof').onclick = () => field('proof-file').click()
field('proof-file').onchange = () => {
  const f = field('proof-file').files?.[0]
  field('proof-file').value = ''
  if (f) void verify(f)
}
navigate()
