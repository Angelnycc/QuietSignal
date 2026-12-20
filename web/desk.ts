import { examples } from './cases'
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

let chosen = 0
examples.forEach(({ label: name }, i) => {
  const option = document.createElement('button')
  option.setAttribute('aria-label', name)
  option.append(make('span', '0' + (i + 1)), make('span', name), icon('arrow'))
  option.onclick = () => {
    chosen = i
    renderCase()
    if (window.innerWidth <= 820) el('case-report').scrollIntoView({ block: 'start' })
  }
  el('scenarios').append(option)
})
function eligible() {
  return field('consent').checked && field('recipient').checked
}
function current() {
  const output = outputs[examples[chosen]!.id]!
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
  const example = examples[chosen]!
  const permitted = eligible()
  text('metric-briefs', ready ? '1' : '0')
  text('brief-count', ready ? 'brief shared' : 'briefs shared')
  text('verdict', ready ? 'Brief shared' : permitted ? 'No brief' : 'Access paused')
  el('verdict').classList.toggle('warn', ready)
  text('headline', permitted ? example.title : 'Sharing is off')
  text(
    'story',
    permitted
      ? example.story
      : 'The demo hides the report and disables its download. Try turning both sharing switches back on.'
  )
  text(
    'decision-title',
    ready ? 'Why your team gets a brief' : permitted ? 'Why there is no brief' : 'What is missing?'
  )
  text(
    'explanation',
    permitted
      ? example.reason
      : !field('consent').checked
        ? 'The companies have not agreed to share their observations. QuietSignal needs their permission to use them in a brief.'
        : 'Your team does not have permission to receive this brief, even if the reports match.'
  )
  text(
    'case-action',
    permitted
      ? example.action
      : 'You can still check your own software or look up public reports in Supplier watch.'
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
  el('verify-link').hidden = !ready
  el('fields').replaceChildren()
  text('destination', brief?.indicator.value ?? '')
  text('receipt-key', '')
  el('compare-title').hidden = el('verify-label').hidden = !ready
  el('proof-buttons').hidden = !ready
  if (brief) {
    text('receipt-key', proof.key)
    const when = (stamp: number) =>
      new Date(stamp).toISOString().replace('T', ' ').slice(0, 16) + ' UTC'
    for (const [label, value] of [
      ['Search from', when(brief.correlationWindow.startMs)],
      ['Search until', when(brief.correlationWindow.endMs)],
      ['Example expires', when(brief.expiresAtMs)],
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
      'The checkout service uses MaintenanceTool through its payment connector. Ask the payments team to confirm version 4.2.1 and check for the address in the brief.',
  },
  {
    app: 'Staff scheduling portal',
    connector: 'Calendar extension',
    title: 'Could scheduling be affected?',
    advice:
      'The staff scheduling portal uses the tool through a calendar add-on. Have the scheduling team check that add-on for the reported connection. No staff records need to leave the hospital.',
  },
  {
    app: 'Wallet service',
    connector: 'Blockchain connector',
    title: 'Could wallet access be affected?',
    advice:
      'The wallet uses the tool to connect to a blockchain. Ask the wallet team to review the connection software and check for the reported behavior.',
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
  text('trace-title', 'Find a software component')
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
        'This version appears in the app’s software list',
        'Follow the path above to see how the app uses this component. Confirm which version is installed before acting.',
      ],
      'listed-only': [
        'Listed, but the connection is unclear',
        'The component is listed, but the file does not show how the application uses it.',
      ],
      'not-listed': [
        'No exact match',
        'This file does not list that exact package and version. Check whether the list is complete and up to date.',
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
      if (result.path.length > 1)
        panel.append(make('small', 'Read down the list. Each item uses the one below it.'))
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
          ? profiles[profile]!.advice + ' Finding the software alone does not prove an attack.'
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
      'Pick a component from the list or enter its exact package code and version.' +
        (choices.size > 500 ? ' Suggestions show the first 500 IDs.' : '')
    )
    const overlaps = declaredIssues(doc, feed)
    const area = el('overlap')
    area.append(make('h4', 'Does your file mention known flaws?'))
    if (!overlaps?.length)
      area.append(
        make(
          'p',
          overlaps === null
            ? 'We couldn’t find a usable list of known flaws in this file. Product names alone cannot tell us which versions are affected.'
            : 'None of the flaw numbers in this file matched the public list. Other problems may still exist.'
        )
      )
    else {
      area.append(
        make(
          'p',
          overlaps.length +
            (overlaps.length === 1
              ? ' flaw number from this file appears'
              : ' flaw numbers from this file appear') +
            ' in Supplier watch. Check the supplier’s advice for your version. The file may include fixed issues or products that were never affected.'
        )
      )
      for (const [id, vendor, product] of overlaps.slice(0, 20))
        area.append(make('small', id + ' · ' + vendor + ' · ' + product))
      if (overlaps.length > 20) area.append(make('small', 'Showing the first 20 matches.'))
    }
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
      'Your file is still open. Choose “Use sample inventory” to switch to the checkout example.'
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
runExample(0)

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
  text('only', only ? 'Show all suppliers' : 'Watchlist (' + watched.size + ')')
  el('only').setAttribute('aria-pressed', String(only))
  if (!rows.length)
    list.append(
      make(
        'p',
        only && !watched.size
          ? 'Your watchlist is empty. Choose Show all suppliers, then select the star beside a company.'
          : 'No matches in this list. Try a different name or choose Show all.'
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
    const when = make('time', date(added))
    when.setAttribute('datetime', added)
    when.setAttribute('aria-label', 'Added ' + date(added))
    row.append(star, name, link, when)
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
renderList()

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
      if (copy.evidenceBriefs[0].supplier.version !== '4.2.1') throw Error()
      copy.evidenceBriefs[0].supplier.version = '4.2.2'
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
            'The original passed. Changing 4.2.1 to 4.2.2 broke the signature check. The original file is unchanged.'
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
          (checked.expired
            ? 'The example has expired, so use it only for practice.'
            : 'This check cannot confirm whether an attack happened.')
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
          ? 'Use the original signed JSON download and the public key from the same edition. A different key, an edited file or an unsupported browser can cause this result.'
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
