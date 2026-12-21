import {
  type App,
  type State,
  type Review,
  day,
  nowSec,
  state,
  totals,
  brief,
  apply,
  compare,
  create,
  example,
  fresh,
  question,
  verifyReply,
  valid,
  product,
  importRows,
  restore,
} from '../intelligence/review'

const $ = (id: string) => document.getElementById('qr-' + id)!
const item = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', cls = '') => {
  const n = document.createElement(tag)
  n.className = cls
  n.textContent = text
  return n
}
const btn = (label: string, fn: () => void, cls = 'qr-btn qr-solid') => {
  const b = item('button', label, cls)
  b.type = 'button'
  b.onclick = fn
  return b
}
const caption = (s: string) => item('p', s, 'qr-small')
const titles: Record<State, string> = {
  meets: 'Meets target',
  below: 'Update needed',
  missing: 'No reply',
  unknown: 'Inconclusive',
  stale: 'Expired',
}
const colors = (s: State) => (s === 'below' || s === 'meets' ? s : 'unresolved')
const slotName = (i: number) => 'Device ' + String(i + 1).padStart(2, '0')
const utc = (t: number) => new Date(t * 1000).toISOString().replace('.000Z', 'Z')
const elapsed = (t: number) =>
  t < 60
    ? 'Just now'
    : t < 3600
      ? Math.floor(t / 60) + ' min ago'
      : t < 86400
        ? Math.floor(t / 3600) + ' hr ago'
        : Math.floor(t / 86400) + ' d ago'
function download(name: string, data: string) {
  const a = item('a')
  const url = URL.createObjectURL(new Blob([data], { type: 'text/plain;charset=utf-8' }))
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
let review = example(),
  filter = 'Follow up',
  page = 0,
  epoch = 0,
  dirty = false
const dialog = $('dialog') as HTMLDialogElement,
  content = $('content')
function say(msg: string) {
  $('status').textContent = msg
  setTimeout(() => {
    if ($('status').textContent === msg) $('status').textContent = ''
  }, 5000)
}
function fail(e: unknown) {
  $('error').textContent =
    e instanceof SyntaxError
      ? 'File format not recognized. Open a private review file.'
      : e instanceof Error
        ? e.message
        : 'Could not complete this action.'
}
function open(title: string, sub = 'Update desk') {
  epoch++
  $('title').textContent = title
  $('dialog-label').textContent = sub
  $('error').textContent = ''
  content.replaceChildren()
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
function input(label: string, placeholder = '', area = false) {
  const l = item('label', label),
    field = area ? item('textarea') : item('input')
  field.placeholder = placeholder
  field.spellcheck = false
  field.autocomplete = 'off'
  if (field instanceof HTMLTextAreaElement) field.rows = 3
  l.append(field)
  content.append(l)
  return field
}
function picker() {
  const l = item('label', 'Browser'),
    select = item('select')
  for (const [value, title] of Object.entries(product)) {
    const opt = item('option', title)
    opt.value = value
    select.append(opt)
  }
  l.append(select)
  content.append(l)
  return select
}
function workspace(next: Review, change = false) {
  review = next
  filter = 'Follow up'
  page = 0
  dirty = change
  dialog.close()
  render()
}
function confirmReplace() {
  return (
    review.demo ||
    !dirty ||
    window.confirm(
      'Replace this unsaved review? Save a private copy first if you want to return to it.'
    )
  )
}
function newReview(quick = false) {
  open(quick ? 'Check one computer' : 'Start a client review')
  content.append(
    item(
      'p',
      quick
        ? 'Compare the version shown in your browser’s About screen to a minimum you trust. This page cannot inspect your computer.'
        : 'Use one browser, one client and one release requirement per review. Include all computers in scope, even those that may not reply.'
    )
  )
  const label = quick ? null : input('Private label • optional', 'Project Maple')
  if (label) label.maxLength = 44
  const app = picker()
  const min = input('Minimum approved version', 'Enter four numbers separated by dots')
  const card = item('div', '', 'qr-release')
  const reference = () => {
    const isChrome = app.value === 'chrome'
    const v = isChrome ? '159.0.8154.113' : '159.0.4402.72'
    const date = isChrome ? '2026-12-17' : '2026-12-18'
    const old = Date.now() - Date.parse(date + 'T00:00:00Z') > 14 * 86400000
    const source = item('a', isChrome ? 'Chromium releases ↗' : 'Edge release notes ↗')
    source.target = '_blank'
    source.rel = 'noopener noreferrer'
    source.href = isChrome
      ? 'https://chromiumdash.appspot.com/releases?platform=Windows'
      : 'https://learn.microsoft.com/en-us/deployedge/microsoft-edge-relnote-stable-channel'
    const choose = btn(
      'Use ' + v,
      () => {
        min.value = v
        answer.textContent = ''
        min.focus()
      },
      'qr-link'
    )
    card.replaceChildren(
      item('strong', 'Stable release · Windows & Mac · ' + date),
      caption(
        old
          ? 'Older reference. Consult the latest vendor notice before choosing a minimum.'
          : 'Dated example from the vendor. Confirm the release channel and your own update policy.'
      ),
      choose,
      source
    )
  }
  content.append(card)
  reference()
  app.onchange = () => {
    min.value = ''
    answer.textContent = ''
    if (installed) installed.value = ''
    reference()
  }
  const count = quick ? null : input('Number of computers', '1 to 250')
  if (count) count.inputMode = 'numeric'
  const installed = quick ? input('Installed version', 'Open Help → About in Chrome or Edge') : null
  const answer = item('p')
  answer.setAttribute('role', 'status')
  min.oninput = () => {
    answer.textContent = ''
  }
  if (installed) installed.oninput = min.oninput
  content.append(
    btn(quick ? 'Compare versions' : 'Start review', () => {
      try {
        $('error').textContent = ''
        answer.textContent = ''
        const r = create(
          app.value as App,
          min.value.trim(),
          count && /^\d+$/.test(count.value) ? Number(count.value) : quick ? 1 : 0,
          label?.value ?? 'My computer'
        )
        if (installed) {
          const outcome = compare(installed.value.trim(), r.min)
          if (outcome === 'unknown') throw Error('Enter an installed version with four numbers.')
          answer.textContent =
            outcome === 'meets'
              ? 'Meets your minimum. Relaunch the browser to apply pending changes. This checks one version requirement only.'
              : 'Below your minimum. Update through the browser’s About menu, relaunch and check again.'
          return
        }
        if (confirmReplace()) workspace(r, true)
      } catch (e) {
        fail(e)
      }
    }),
    answer
  )
  if (!quick)
    content.append(
      caption(
        'Results stay in this tab until you save a private review. Replacing the example clears its fictional results.'
      )
    )
}
function fileInput(
  label: string,
  accept: string,
  limit: number,
  read: (s: string) => Promise<Review>,
  isReview = false
) {
  const el = item('input')
  el.type = 'file'
  el.accept = accept
  el.setAttribute('aria-label', label)
  el.onchange = async () => {
    const file = el.files?.[0],
      start = epoch
    el.value = ''
    if (!file) return
    el.disabled = true
    try {
      if (file.size > limit) throw Error('File too large for this review.')
      const next = await read(await file.text())
      if (start !== epoch || !dialog.open) return
      if (isReview && !confirmReplace()) return
      workspace(next, !isReview)
      say(isReview ? 'Private review opened.' : 'Readings imported. Versions discarded.')
    } catch (e) {
      if (start === epoch) fail(e)
    } finally {
      el.disabled = false
    }
  }
  content.append(el)
}
function showImport() {
  if (review.demo) {
    open('Use your own results')
    content.append(
      item(
        'p',
        'Start a new review to keep real results separate from this example. Then import a CSV file from your IT tool or enter each check by hand.'
      ),
      btn('New review', () => newReview())
    )
    return
  }
  open('Import computer checks')
  content.append(
    item(
      'p',
      'Map each computer to its own slot number. Keep the mapping on your side. Use the same slots on each import. A newer row replaces an older result, including signed replies.'
    )
  )
  const sample = 'slot,version,checked_utc\n1,150.0.8100.1,' + utc(nowSec())
  content.append(
    item('pre', sample),
    caption(
      'Example only. Use a plain three-column CSV without quotes. Enter unknown if a check failed. Times must be in UTC within the last 24 hours. Blank or missing computers cannot count as updated.'
    )
  )
  content.append(
    btn(
      'Download blank CSV',
      () =>
        download(
          'quietsignal-template.csv',
          'slot,version,checked_utc\n' + review.slots.map((_, i) => i + 1 + ',,').join('\n')
        ),
      'qr-btn'
    )
  )
  content.append(item('strong', 'Choose your prepared file'))
  fileInput('Import CSV', '.csv', 32000, async (s) => importRows(review, s, nowSec()))
  content.append(
    caption(
      'No uploads. QuietSignal retains only each slot’s result and time. The file is rejected as a whole if a row fails validation.'
    )
  )
}
function record(i: number, e: NonNullable<Review['slots'][number]['record']>) {
  apply(review, i, e, nowSec())
  dirty = true
  dialog.close()
  render()
  say(slotName(i) + ' · ' + titles[e.outcome])
}
function replyForm(i: number) {
  let slot = review.slots[i]
  const now = nowSec()
  if (now - slot.issued >= day) {
    slot = review.slots[i] = { ...fresh(), record: slot.record }
    dirty = true
  }
  const expected = question(review, slot)
  open('Request a private check', slotName(i))
  content.append(
    item(
      'p',
      'Send this one-time request to the person using the computer. It contains the browser, minimum, time and a random code. It expires at ' +
        utc(slot.issued + day) +
        '.'
    )
  )
  const request = input('1. Copy the request', '', true)
  request.value = expected
  request.readOnly = true
  request.onclick = () => request.select()
  const how = item('details')
  how.append(
    item('summary', 'How does the person reply?'),
    item(
      'p',
      'Use the Go checker in the QuietSignal pilot kit on the authorized computer. In its device folder, run go run . and paste the request. Review both prompts. It checks standard Chrome or Edge installation folders on Mac or Windows, then offers to create a reply. No background service is installed.'
    )
  )
  content.append(
    how,
    caption(
      'Save your private review before closing this tab. Send only the request to the device owner.'
    )
  )
  const field = input('2. Paste their signed reply', 'QS1:…', true)
  const code = input('3. Enter the separate 24-character code', 'Ask for it on a trusted call')
  content.append(
    caption(
      'Confirm the code separately with the owner. The signature detects changes to the reply. A person can still submit a false result or use a different computer.'
    )
  )
  content.append(
    btn('Verify and record', async () => {
      const start = epoch,
        stamp = nowSec(),
        token = field.value.trim(),
        check = code.value.trim().toLowerCase()
      try {
        if (!/^[a-f0-9]{24}$/.test(check)) throw Error('Enter the code from the separate call.')
        const result = await verifyReply(token, expected, stamp)
        if (
          start !== epoch ||
          !dialog.open ||
          slot !== review.slots[i] ||
          field.value.trim() !== token ||
          check !== code.value.trim().toLowerCase()
        )
          return
        if (result.code !== check)
          throw Error('Confirmation code does not match. Call the device owner before retrying.')
        if (nowSec() - slot.issued >= day) throw Error('Request expired. Reopen this check.')
        record(i, result.evidence)
      } catch (e) {
        if (start === epoch) fail(e)
      }
    })
  )
}
function inspect(i: number) {
  const s = review.slots[i],
    status = state(s, nowSec()),
    e = s.record
  open(titles[status], (review.demo ? 'Example · ' : '') + slotName(i))
  content.append(item('strong', product[review.app] + ' · Minimum ' + review.min))
  const details = {
    meets:
      'The reported version meets this requirement. A restart may still be needed to apply it.',
    below: 'Update the browser through its About menu, relaunch it, then check the version again.',
    unknown:
      'The previous check could not establish the version. Verify the installation location or check About manually.',
    missing:
      'No result is on file. Ask the owner for a check before including this computer in the count.',
    stale: 'The reading is outside the 24-hour window. Ask the owner for a fresh check.',
  }
  content.append(item('p', details[status]))
  if (e)
    content.append(
      caption(
        (review.demo
          ? 'Fictional reading'
          : e.reply
            ? 'One-time signature checked • identity unverified'
            : 'Operator-entered reading') +
          ' · ' +
          utc(e.at)
      )
    )
  if (review.demo) {
    content.append(
      caption(
        'Try a fictional recheck. The client brief will update as soon as you record the result.'
      )
    )
    for (const outcome of ['meets', 'below', 'unknown'] as const)
      content.append(
        btn(
          'Simulate • ' + titles[outcome],
          () => {
            s.record = { at: nowSec(), outcome }
            dialog.close()
            render()
            say('Example updated. No computer was contacted.')
          },
          outcome === 'meets' ? 'qr-btn qr-solid' : 'qr-btn'
        )
      )
    return
  }
  content.append(btn('Request signed check', () => replyForm(i)))
  const v = input('Or enter a version you just checked', 'Four numbers separated by dots')
  content.append(
    caption(
      'This stores only the outcome and current time. A new entry replaces the previous reading and cancels the outstanding request.'
    )
  )
  content.append(
    btn(
      'Record manual check',
      () => {
        try {
          if (!valid(v.value.trim())) throw Error('Enter four version numbers separated by dots.')
          record(i, { at: nowSec(), outcome: compare(v.value.trim(), review.min) })
        } catch (e) {
          fail(e)
        }
      },
      'qr-btn'
    ),
    btn(
      'Mark inconclusive',
      () => {
        try {
          record(i, { at: nowSec(), outcome: 'unknown' })
        } catch (e) {
          fail(e)
        }
      },
      'qr-link'
    )
  )
}
function preview() {
  open('Client update', review.demo ? 'Fictional example' : 'Review before sharing')
  const t = nowSec(),
    data = brief(review, t)
  content.append(
    item('pre', data),
    caption(
      'Counts can reveal details in small groups. Check who will receive the file. Saved copies cannot be recalled.'
    )
  )
  content.append(
    btn('Download text brief', () => {
      if (
        brief(review, nowSec()).split('\n').slice(3).join() !== data.split('\n').slice(3).join()
      ) {
        preview()
        fail(Error('Results changed. Review the refreshed brief first.'))
        return
      }
      download(review.demo ? 'example-update.txt' : 'client-update.txt', data + '\n')
      review.previous = { at: t, meets: totals(review, t).meets }
      dirty = true
      dialog.close()
      render()
      say('Brief exported. Save your private review to keep the comparison.')
    })
  )
}
function help() {
  open('How a review works')
  for (const [a, b] of [
    [
      'Choose a requirement',
      'Use an approved Chrome or Edge minimum for one release channel. A version threshold alone cannot confirm a vulnerability or exclude an attack.',
    ],
    [
      'Count everyone in scope',
      'Use one numbered slot per computer. Keep the link to real device names in your own system. A slot stays open until it has a current passing result.',
    ],
    [
      'Collect only what you need',
      'Import CSV, record a current reading or request a one-time signed check. Replies use a fresh key. Compare the code on a separate call. You are responsible for mapping slots to distinct computers.',
    ],
    [
      'Review the gaps',
      'A check expires after 24 hours. Missing, expired and inconclusive results remain unresolved. Each slot shows the next action.',
    ],
    [
      'Share only the summary',
      'Use the client copy for counts. Save your private file separately to continue later. Closing this page clears unsaved results.',
    ],
  ])
    content.append(item('strong', a), item('p', b))
}
function drawWave(t: number) {
  const wave = $('wave')
  wave.replaceChildren()
  const n = review.slots.length
  // Markers use distinct shapes, color and labels. At fleet scale, group into bins.
  const step = n <= 12 || (n <= 24 && window.innerWidth > 800) ? 1 : 10
  $('grouping').hidden = step === 1
  for (let i = 0; i < n; i += step) {
    const end = Math.min(i + step, n)
    const statuses = review.slots.slice(i, end).map((s) => state(s, t))
    const status = statuses.includes('below')
      ? 'below'
      : (statuses.find((x) => x !== 'meets') ?? 'meets')
    const one = end - i === 1
    const b = btn(
      '',
      () => {
        if (one) inspect(i)
        else {
          filter = 'All'
          page = Math.floor(i / 10)
          render()
          $('list').scrollIntoView({ block: 'center' })
        }
      },
      colors(status)
    )
    const name = one
      ? slotName(i) + ' · ' + titles[status]
      : 'Devices ' +
        (i + 1) +
        ' to ' +
        end +
        ' · ' +
        statuses.filter((x) => x !== 'meets').length +
        ' to review'
    b.title = name
    b.setAttribute('aria-label', name)
    const ns = 'http://www.w3.org/2000/svg',
      svg = document.createElementNS(ns, 'svg')
    svg.setAttribute('viewBox', '0 0 42 82')
    svg.setAttribute('preserveAspectRatio', 'none')
    svg.setAttribute('aria-hidden', 'true')
    const bars =
      status === 'meets'
        ? [9, 18, 34, 18, 9]
        : status === 'below'
          ? [15, 36, 69, 36, 15]
          : [5, 5, 5, 5, 5]
    bars.forEach((h, j) => {
      const bar = document.createElementNS(ns, 'rect')
      for (const [k, v] of Object.entries({
        x: 2 + j * 8,
        y: 41 - h / 2,
        width: 5,
        height: h,
        rx: 2.5,
      }))
        bar.setAttribute(k, String(v))
      bar.setAttribute('fill', 'currentColor')
      svg.append(bar)
    })
    b.append(svg)
    wave.append(b)
  }
}
function render() {
  const t = nowSec(),
    n = review.slots.length,
    c = totals(review, t),
    left = n - c.meets,
    unknown = left - c.below
  $('name').textContent = review.label
  $('kind').textContent = review.demo ? 'Fictional example' : 'Private review'
  $('kind').classList.toggle('real', !review.demo)
  $('scope').textContent =
    product[review.app] +
    ' · Minimum ' +
    review.min +
    ' · ' +
    n +
    (n === 1 ? ' computer' : ' computers')
  $('stat').replaceChildren(
    item('em', c.meets + ' of ' + n),
    n === 1 ? ' meets' : ' meet',
    ' the target'
  )
  if (n === 1) $('stat').textContent = c.meets ? 'Meets the target' : 'One computer to check'
  $('outcome').textContent = !left
    ? 'All current readings meet the minimum. Check again when they expire.'
    : [
        c.below ? 'Update ' + c.below + (c.below === 1 ? ' browser.' : ' browsers.') : '',
        unknown
          ? 'Recheck ' +
            unknown +
            (unknown === 1
              ? ' computer without a current answer.'
              : ' computers without a current answer.')
          : '',
        review.demo ? 'Select a device to try a recheck.' : '',
      ]
        .join(' ')
        .trim()
  drawWave(t)
  $('key').replaceChildren()
  for (const [k, v] of [
    ['meets', c.meets + ' at target'],
    ['below', c.below + ' below target'],
    ['unresolved', unknown + ' unresolved'],
  ]) {
    const key = item('span', v)
    key.prepend(item('i', '', k))
    $('key').append(key)
  }
  const dl = item('dl')
  for (const [name, num] of [
    ['Meet minimum', c.meets],
    ['Below minimum', c.below],
    ['Inconclusive', c.unknown],
    ['Expired', c.stale],
    ['No reply', c.missing],
  ] as const) {
    const row = item('div')
    row.append(item('dt', name), item('dd', String(num)))
    dl.append(row)
  }
  $('report').replaceChildren(
    item('p', product[review.app] + ' · ' + n + (n === 1 ? ' computer' : ' computers')),
    dl,
    item('strong', !left ? 'No open checks' : left + ' to follow up'),
    item(
      'p',
      left
        ? 'Send an update now and issue a fresh copy after rechecks.'
        : 'Review again when the target changes or results expire.'
    )
  )
  if (review.previous) {
    const diff = c.meets - review.previous.meets
    const wording =
      diff === 0 ? 'No net change' : Math.abs(diff) + (diff > 0 ? ' more' : ' fewer') + ' at target'
    $('report').append(
      item(
        'p',
        wording + ' since the previous brief (' + review.previous.meets + ' of ' + n + ').',
        'qr-change'
      )
    )
  }
  $('private-note').textContent = review.demo
    ? 'Try a recheck with fictional data, or start your own review. Real data stays in this tab unless you export it.'
    : 'Closing this tab clears the review. Save a private file to come back later. Signed checks require the optional Go tool in the pilot kit.'
  $('save').hidden = review.demo
  $('reset').textContent = review.demo ? 'Reset example ↺' : 'Clear and return to example'
  $('filters').replaceChildren()
  for (const [id, count] of [
    ['Follow up', left],
    ['All', n],
    ['Meet target', c.meets],
  ] as const) {
    const b = btn(
      id + ' ' + count,
      () => {
        filter = id
        page = 0
        render()
        ;($('filters').querySelector('[aria-pressed="true"]') as HTMLElement)?.focus()
      },
      ''
    )
    b.setAttribute('aria-pressed', String(filter === id))
    $('filters').append(b)
  }
  const rows = review.slots
    .map((s, i) => ({ s, i, v: state(s, t) }))
    .filter((a) => filter === 'All' || (filter === 'Follow up' ? a.v !== 'meets' : a.v === 'meets'))
  page = Math.max(0, Math.min(page, Math.ceil(rows.length / 10) - 1))
  $('list').replaceChildren()
  for (const { s, i, v } of rows.slice(page * 10, (page + 1) * 10)) {
    const b = btn('', () => inspect(i), 'qr-cols')
    b.append(
      item('span', slotName(i)),
      item('span', titles[v], 'qr-pill ' + v),
      item('span', s.record ? elapsed(t - s.record.at) : 'Never'),
      item('span', v === 'meets' ? 'View →' : v === 'missing' ? 'Check →' : 'Recheck →')
    )
    $('list').append(b)
  }
  if (!rows.length)
    $('list').append(
      item(
        'p',
        left === 0 && filter === 'Follow up'
          ? 'No open checks. Review the client copy.'
          : 'No readings match this view.',
        'qr-small'
      )
    )
  $('page').textContent =
    rows.length > 10
      ? page * 10 + 1 + '–' + Math.min(rows.length, page * 10 + 10) + ' of ' + rows.length
      : ''
  $('pages').hidden = rows.length <= 10
  ;($('prev') as HTMLButtonElement).disabled = page === 0
  ;($('next') as HTMLButtonElement).disabled = (page + 1) * 10 >= rows.length
}
export function setupReview() {
  $('close').onclick = () => dialog.close()
  dialog.onclose = () => {
    if (dialog.open) return
    epoch++
    content.replaceChildren()
  }
  $('quick').onclick = () => newReview(true)
  $('new').onclick = () => newReview()
  $('prev').onclick = () => {
    page--
    render()
  }
  $('next').onclick = () => {
    page++
    render()
  }
  $('info').onclick = $('help').onclick = help
  $('preview').onclick = preview
  $('import').onclick = showImport
  $('reset').onclick = () => {
    if (confirmReplace()) workspace(example())
  }
  $('open').onclick = () => {
    open('Resume a private review')
    content.append(
      item(
        'p',
        'Choose a private JSON file you saved here. Only open a copy you trust. The desk rechecks signed replies, but the roster and manual entries can be edited outside this tool.'
      )
    )
    fileInput('Open private review', '.json', 220000, async (s) => restore(s), true)
  }
  $('save').onclick = () => {
    open('Save a private review')
    content.append(
      item(
        'p',
        'This unencrypted file contains your private label, numbered slots, pending requests and results, including signed replies. Store it in an approved location. Share the client copy separately.'
      ),
      btn('Download private JSON', () => {
        download('private-review.json', JSON.stringify(review))
        dirty = false
        dialog.close()
      })
    )
  }
  const active = () => !document.getElementById('response')!.hidden
  window.addEventListener('beforeunload', (e) => {
    if (dirty && !review.demo) {
      e.preventDefault()
      e.returnValue = true
    }
  })
  window.addEventListener('resize', () => {
    if (active()) drawWave(nowSec())
  })
  setInterval(() => {
    if (
      active() &&
      !dialog.open &&
      !$('list').contains(document.activeElement) &&
      !$('wave').contains(document.activeElement) &&
      !$('filters').contains(document.activeElement)
    )
      render()
  }, 30000)
  return (enabled: boolean) => {
    document.body.classList.toggle('in-review', enabled)
    document.getElementById('response')!.hidden = !enabled
    if (enabled) {
      render()
      window.scrollTo(0, 0)
    } else if (dialog.open) dialog.close()
  }
}
