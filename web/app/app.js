'use strict'
const state = { session: null, view: 'incidents', incidents: [], selected: null, busy: false }
const $ = (id) => document.getElementById(id)
const node = (tag, className, text) => {
  const e = document.createElement(tag)
  if (className) e.className = className
  if (text !== undefined) e.textContent = String(text)
  return e
}
const date = (value) =>
  new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(value))
let toastTimer,
  renderVersion = 0,
  authVersion = 0
function syncNavigation() {
  document
    .querySelectorAll('[data-view]')
    .forEach((b) => b.classList.toggle('active', b.dataset.view === state.view))
  $('page-title').textContent = {
    incidents: 'Incident workspace',
    collectors: 'Registered collectors',
    policies: 'Sharing policy',
    audit: 'Audit trail',
  }[state.view]
}
function toast(message, error = false) {
  $('toast').textContent = message
  $('toast').className = 'toast' + (error ? ' error' : '')
  $('toast').hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('toast').hidden = true), 4500)
}
function showLogin() {
  authVersion++
  renderVersion++
  state.view = 'incidents'
  syncNavigation()
  state.session = null
  state.incidents = []
  state.selected = null
  $('workspace-view').hidden = true
  $('login-view').hidden = false
  $('page-content').replaceChildren()
  $('access-token').value = ''
  $('access-file').value = ''
}
async function api(path, method = 'GET', body) {
  const version = authVersion
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if ((method !== 'GET' || path === '/private-briefs') && state.session)
    headers['X-QS-CSRF'] = state.session.csrf
  const response = await fetch('/api/pilot' + path, {
    method,
    headers,
    credentials: 'same-origin',
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const result = await response.json()
  if (!response.ok) {
    if (
      (response.status === 401 || result.error?.code === 'SESSION_MISMATCH') &&
      version === authVersion
    )
      showLogin()
    throw new Error(result.error?.message || 'Workspace request failed')
  }
  return result
}
function download(value, name) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' })
  )
  const a = node('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function button(text, handler, primary = false) {
  const b = node('button', primary ? 'primary' : 'secondary', text)
  b.type = 'button'
  b.addEventListener('click', async () => {
    b.disabled = true
    try {
      await handler()
    } catch (e) {
      toast(e.message, true)
    } finally {
      b.disabled = false
    }
  })
  return b
}
function panel(title, description) {
  const box = node('section', 'panel')
  const head = node('div', 'panel-title')
  const copy = node('div')
  copy.append(node('h2', '', title))
  if (description) copy.append(node('p', '', description))
  head.append(copy)
  box.append(head)
  return box
}
function setView(name) {
  state.view = name
  state.selected = null
  syncNavigation()
  loadView().catch((e) => toast(e.message, true))
}
async function loadSession() {
  const version = authVersion
  const session = await api('/session')
  if (version !== authVersion) return
  if (!session.authenticated) {
    showLogin()
    return
  }
  if (state.session && state.session.csrf !== session.csrf) {
    showLogin()
    $('login-error').textContent = 'Session changed. Sign in again to view this workspace.'
    return
  }
  state.session = session
  $('login-view').hidden = true
  $('workspace-view').hidden = false
  $('role-label').textContent =
    session.role === 'operator' ? 'LOCAL WORKSPACE OPERATOR' : 'PARTICIPANT WORKSPACE'
  $('identity').textContent =
    session.role === 'operator' ? 'Operator preview' : session.organization.name
  document
    .querySelectorAll('.operator-only')
    .forEach((e) => (e.hidden = session.role !== 'operator'))
  if (session.role !== 'operator' && state.view === 'collectors') state.view = 'incidents'
  syncNavigation()
  await loadView()
}
async function loadView() {
  if (!state.session) return
  const version = ++renderVersion
  const root = node('div')
  $('page-content').classList.add('loading')
  try {
    if (state.view === 'incidents') await renderIncidents(root)
    else if (state.view === 'collectors') await renderCollectors(root)
    else if (state.view === 'policies') await renderPolicies(root)
    else if (state.view === 'audit') await renderAudit(root)
    if (version === renderVersion && state.session)
      $('page-content').replaceChildren(...root.childNodes)
  } finally {
    if (version === renderVersion) $('page-content').classList.remove('loading')
  }
}
function privatePanel(feed) {
  const box = panel(
    'Your private briefs',
    'Only your organization’s reports in this run. Investigate local warnings immediately, even when sharing is off. These are leads from signed test observations.'
  )
  box.id = 'private-briefs'
  if (feed.excluded)
    box.append(
      node(
        'p',
        'error',
        feed.excluded +
          ' reports excluded due to inactive collectors or inconsistent counts. Check coverage.'
      )
    )
  if (!feed.briefs.length) {
    box.append(
      node(
        'p',
        'empty',
        feed.observations
          ? 'No local rule matched the eligible reports. Review other warning signs separately.'
          : 'No eligible observations from your organization. Check that your collector is reporting.'
      )
    )
  }
  for (const brief of feed.briefs) {
    const item = node('article', 'private-item')
    const action = {
      investigate: 'INVESTIGATE',
      'verify-approval': 'CHECK APPROVAL',
      'review-connection': 'REVIEW CONNECTION',
      'review-partial': 'PARTIAL SIGNAL',
    }[brief.status]
    item.append(
      node('span', 'pill', brief.historical ? 'HISTORY · ' + action : action),
      node('h3', '', brief.title),
      node(
        'code',
        '',
        [brief.supplierId, brief.softwareVersion, brief.destination].filter(Boolean).join(' · ')
      ),
      node('p', '', brief.check),
      node(
        'div',
        'subtle',
        brief.eventCount +
          (brief.eventCount === 1 ? ' event' : ' events') +
          ' · Last seen ' +
          date(brief.lastAtMs) +
          (brief.historical ? ' · Outside the 30-minute sharing window' : '')
      )
    )
    box.append(item)
  }
  return box
}
async function renderIncidents(root) {
  const participant = state.session.role === 'participant'
  const [own, shared] = await Promise.allSettled([
    participant ? api('/private-briefs') : Promise.resolve(null),
    api('/incidents'),
  ])
  root.replaceChildren()
  if (participant) {
    if (own.status === 'fulfilled') root.append(privatePanel(own.value))
    else root.append(node('p', 'error', 'Private feed unavailable. Refresh or check your session.'))
  }
  if (shared.status !== 'fulfilled') {
    root.append(node('p', 'error', 'Shared feed unavailable. Refresh to retry.'))
    return
  }
  const result = shared.value
  if (participant && own.status === 'fulfilled' && own.value.activeRun !== result.activeRun) {
    root.replaceChildren(
      node('p', 'error', 'The active run changed. Refresh to see the new reports.')
    )
    return
  }
  state.incidents = result.incidents
  const stats = node('div', 'stat-grid')
  for (const [label, value, note] of [
    ['Shared briefs', result.incidents.length, 'Current evidence permissions'],
    [
      'Review scope',
      result.operatorPreview ? 'Preview' : 'Your org',
      result.operatorPreview
        ? 'Operator preview of releasable evidence'
        : 'Authenticated participant',
    ],
    ['Collector checks', 'Ed25519', 'Registered-key authentication'],
  ]) {
    const card = node('div', 'stat')
    card.append(node('span', '', label), node('strong', '', value), node('p', '', note))
    stats.append(card)
  }
  root.append(stats)
  const grid = node('div', 'incident-layout')
  const list = panel(
    'Shared incident feed',
    result.operatorPreview
      ? 'Private briefs are visible in the reporting participant’s session. Issue access under Sharing policy.'
      : 'Only unexpired evidence that passes the sharing rules appears here.'
  )
  const detail = node('section', 'panel detail')
  detail.id = 'incident-detail'
  grid.append(list, detail)
  root.append(grid)
  if (!result.incidents.length) {
    list.append(
      node(
        'p',
        'empty',
        'No distributable incident is currently supported. A missing shared brief does not rule out a local problem.'
      )
    )
    detail.append(
      node('h2', '', 'Your evidence boundary is active'),
      node(
        'p',
        'empty',
        'No full logs or contributor identities are returned to this participant view.'
      )
    )
    return
  }
  for (const incident of result.incidents) {
    const row = node('button', 'incident-item')
    row.type = 'button'
    row.setAttribute(
      'aria-label',
      'Open incident ' +
        [incident.brief.supplier.name, incident.brief.supplier.version].filter(Boolean).join(' ')
    )
    row.append(
      node(
        'span',
        'pill',
        incident.reviewStatus === 'acknowledged' ? 'ACKNOWLEDGED' : 'NEEDS INVESTIGATION'
      ),
      node(
        'h3',
        '',
        [incident.brief.supplier.name, incident.brief.supplier.version].filter(Boolean).join(' ')
      ),
      node('p', '', incident.brief.title + ' · ' + incident.brief.indicator.value),
      node(
        'div',
        'subtle',
        'At least ' +
          incident.brief.corroboration.organizationsAtLeast +
          ' organizations · evidence expires ' +
          date(incident.brief.expiresAtMs)
      )
    )
    row.addEventListener('click', async () => {
      try {
        state.selected = incident.id
        const response = await api('/incidents/' + incident.id)
        if (state.view !== 'incidents' || state.selected !== incident.id || !detail.isConnected)
          return
        await showDetail(detail, response.incident)
        list
          .querySelectorAll('.incident-item')
          .forEach((r) => r.classList.toggle('selected', r === row))
      } catch (e) {
        toast(e.message, true)
        await loadView()
      }
    })
    list.append(row)
  }
  const selected = result.incidents.find((i) => i.id === state.selected) || result.incidents[0]
  state.selected = selected.id
  await showDetail(detail, selected)
}
async function showDetail(root, incident) {
  root.replaceChildren()
  root.append(
    node(
      'div',
      'eyebrow',
      incident.operatorPreview
        ? 'OPERATOR PREVIEW · SYNTHETIC EVIDENCE'
        : 'APPROVED PARTICIPANT EVIDENCE'
    ),
    node(
      'h2',
      '',
      [incident.brief.supplier.name, incident.brief.supplier.version].filter(Boolean).join(' ')
    ),
    node('code', '', incident.id)
  )
  const b = incident.brief
  const rows = [
    [
      b.indicator.kind === 'service-activity' ? 'Where to look' : 'Internet address',
      b.indicator.value,
    ],
    ['Pattern', b.rule ?? b.title],
    ['What to check', b.check],
    [
      'Corroboration',
      'At least ' +
        b.corroboration.organizationsAtLeast +
        ' organizations, including at least ' +
        b.corroboration.sequenceOrganizationsAtLeast +
        ' reporting the full pattern',
    ],
    ['Search window', date(b.correlationWindow.startMs) + ' – ' + date(b.correlationWindow.endMs)],
    ['Collector check', incident.collectorVerification],
    ['Assessment', 'Corroborated investigation lead. Maliciousness is not established.'],
    ['Evidence expiry', date(b.expiresAtMs)],
    ['Review', incident.reviewStatus],
  ]
  const dl = node('dl')
  for (const [label, value] of rows) dl.append(node('dt', '', label), node('dd', '', value))
  root.append(
    dl,
    node(
      'p',
      'privacy-note',
      'Contributor identities, full logs, exact source-event times, and unrelated activity are omitted. Downloaded evidence cannot be recalled from a recipient’s device.'
    )
  )
  const actions = node('div', 'detail-actions')
  if (incident.reviewStatus !== 'acknowledged')
    actions.append(
      button(
        'Acknowledge incident',
        async () => {
          await api('/incidents/' + incident.id + '/acknowledge', 'POST', {})
          toast('Incident acknowledged for your workspace')
          await loadView()
        },
        true
      )
    )
  actions.append(
    button('Download evidence brief', async () => {
      const evidence = await api('/incidents/' + incident.id + '/download')
      download(evidence, 'quietsignal-pilot-brief.json')
      toast('Approved fictional brief downloaded')
    })
  )
  root.append(actions)
}
async function renderCollectors(root) {
  const [result, members] = await Promise.all([api('/collectors'), api('/members')])
  root.replaceChildren()
  const box = panel(
    'Collector registry',
    'Public keys bind each collector to one enrolled organization. Private keys never appear in this response.'
  )
  const wrap = node('div', 'table-wrap')
  const table = node('table')
  const head = node('tr')
  for (const name of ['Collector', 'Organization', 'Public-key fingerprint', 'State', 'Action'])
    head.append(node('th', '', name))
  table.append(head)
  for (const collector of result.collectors) {
    const row = node('tr')
    row.append(
      node('td', '', collector.id),
      node('td', '', collector.organization_id),
      node('td', '', collector.fingerprint),
      node('td', '', collector.active ? 'Active' : 'Revoked')
    )
    const cell = node('td')
    cell.append(
      button(collector.active ? 'Revoke collector' : 'Restore collector', async () => {
        await api('/collectors/' + collector.id, 'PATCH', { active: !collector.active })
        toast('Collector registry updated')
        await loadView()
      })
    )
    row.append(cell)
    table.append(row)
  }
  wrap.append(table)
  box.append(wrap)
  root.append(box)
  const formBox = panel(
    'Register an external test collector',
    'Only an operator can register a key. Supply a base64 SPKI Ed25519 public key; never upload a private key.'
  )
  const form = node('form', 'form-grid')
  const idInput = node('input')
  idInput.required = true
  idInput.pattern = '[a-z][a-z0-9-]{0,63}'
  idInput.placeholder = 'collector-lab'
  const org = node('select')
  for (const member of members.members) {
    const option = node('option', '', member.name)
    option.value = member.id
    org.append(option)
  }
  const key = node('textarea')
  key.required = true
  key.placeholder = 'Base64 Ed25519 public key'
  for (const [labelText, input, wide] of [
    ['Collector ID', idInput, false],
    ['Organization', org, false],
    ['Public key', key, true],
  ]) {
    const label = node('label', wide ? 'wide' : '', labelText)
    label.append(input)
    form.append(label)
  }
  const submit = node('button', 'primary', 'Register public key')
  submit.type = 'submit'
  form.append(submit)
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    submit.disabled = true
    try {
      await api('/collectors', 'POST', {
        id: idInput.value,
        organizationId: org.value,
        publicKey: key.value.trim(),
      })
      toast('Collector registered')
      await loadView()
    } catch (error) {
      toast(error.message, true)
    } finally {
      submit.disabled = false
    }
  })
  formBox.append(form)
  root.append(formBox)
}
async function renderPolicies(root) {
  root.replaceChildren()
  if (state.session.role === 'participant') {
    const { organization } = await api('/profile')
    const box = panel(
      'Your organization’s evidence-sharing consent',
      'Your private briefs stay available either way. The local pilot stores test reports with organization IDs. Only reports received with consent can support a shared warning. Turning sharing off excludes all of your reports from new comparisons. Turning it back on can restore earlier eligible reports.'
    )
    const label = node('label', 'consent-toggle')
    const check = node('input')
    check.type = 'checkbox'
    check.checked = !!organization.sharing
    label.append(
      check,
      document.createTextNode('Allow my organization’s evidence in approved consortium briefs')
    )
    box.append(
      label,
      button(
        'Save sharing preference',
        async () => {
          await api('/consent', 'POST', { shareEvidence: check.checked })
          toast('Your sharing consent was updated')
        },
        true
      )
    )
    root.append(box)
    return
  }
  const [result, policies] = await Promise.all([api('/members'), api('/policy')])
  const box = panel(
    'Enrollment & member consent',
    'Enrollment is issued by the local operator. It does not independently verify that a test identity is a real business.'
  )
  const cards = node('div', 'member-grid')
  for (const member of result.members) {
    const card = node('article', 'member-card')
    card.append(node('h3', '', member.name), node('code', '', member.id))
    const active = node('input')
    active.type = 'checkbox'
    active.checked = !!member.active
    const sharing = node('input')
    sharing.type = 'checkbox'
    sharing.checked = !!member.sharing
    for (const [text, input] of [
      ['Membership active', active],
      ['Evidence sharing permitted', sharing],
    ]) {
      const label = node('label', 'check')
      label.append(input, document.createTextNode(text))
      card.append(label)
    }
    const actions = node('div', 'actions')
    actions.append(
      button(
        'Save policy',
        async () => {
          await api('/members/' + member.id, 'PATCH', {
            active: active.checked,
            sharing: sharing.checked,
          })
          toast('Member policy updated')
          await loadView()
        },
        true
      ),
      button('Issue access file', async () => {
        const credential = await api('/members/' + member.id + '/access', 'POST', {})
        download(credential, member.id + '-access.json')
        toast('Private participant access file issued. Keep it secure.')
      }),
      button('Revoke access files', async () => {
        await api('/members/' + member.id + '/revoke-access', 'POST', {})
        toast('Participant keys and sessions revoked')
      })
    )
    card.append(actions)
    cards.append(card)
  }
  box.append(cards)
  root.append(box)
  const register = panel(
    'Enroll a test organization',
    'New members begin with evidence sharing disabled.'
  )
  const memberForm = node('form', 'form-grid')
  const memberId = node('input')
  memberId.required = true
  memberId.placeholder = 'demo-delta'
  memberId.pattern = '[a-z][a-z0-9-]{0,63}'
  const memberName = node('input')
  memberName.required = true
  memberName.placeholder = 'Test organization delta'
  for (const [text, input] of [
    ['Organization ID', memberId],
    ['Display name', memberName],
  ]) {
    const label = node('label', '', text)
    label.append(input)
    memberForm.append(label)
  }
  const memberSubmit = node('button', 'primary', 'Enroll organization')
  memberSubmit.type = 'submit'
  memberForm.append(memberSubmit)
  memberForm.addEventListener('submit', async (e) => {
    e.preventDefault()
    try {
      await api('/members', 'POST', { id: memberId.value, name: memberName.value })
      toast('Test organization enrolled')
      await loadView()
    } catch (error) {
      toast(error.message, true)
    }
  })
  register.append(memberForm)
  root.append(register)
  const release = panel(
    'Evidence release allowlist',
    'Select which service warnings may be shared. Domain approvals apply to the four network and software rules. All warnings require permission from the companies contributing reports and an eligible recipient.'
  )
  const form = node('form', 'form-grid')
  const domains = node('textarea')
  domains.value = policies.disclosure.approvedDomains.join('\n')
  const recipients = node('textarea')
  recipients.value = policies.disclosure.recipients.join('\n')
  for (const [labelText, input] of [
    ['Approved domains (one per line)', domains],
    ['Eligible organization IDs (one per line)', recipients],
  ]) {
    const label = node('label', '', labelText)
    label.append(input)
    form.append(label)
  }
  const serviceInputs = policies.serviceOptions.map(({ kind, label }) => {
    const control = node('label', 'check')
    const box = node('input')
    box.type = 'checkbox'
    box.value = kind
    box.checked = policies.disclosure.approvedServices?.includes(kind) ?? false
    control.append(box, document.createTextNode(label))
    form.append(control)
    return box
  })
  const save = node('button', 'primary', 'Apply disclosure policy')
  save.type = 'submit'
  form.append(save)
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    save.disabled = true
    try {
      const split = (value) =>
        value
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean)
      await api('/policy', 'PUT', {
        ...policies.disclosure,
        version: 'pilot-policy-' + crypto.randomUUID(),
        approvedServices: serviceInputs.filter((box) => box.checked).map((box) => box.value),
        approvedDomains: split(domains.value),
        recipients: split(recipients.value),
      })
      toast('Disclosure policy applied')
      await loadView()
    } catch (error) {
      toast(error.message, true)
    } finally {
      save.disabled = false
    }
  })
  release.append(form)
  root.append(release)
}
async function renderAudit(root) {
  const result = await api('/audit')
  root.replaceChildren()
  const box = panel(
    'Local audit trail',
    'A hash-linked record of pilot actions. It is not externally anchored and cannot prevent a database owner from rewriting history.'
  )
  box.append(
    node(
      'p',
      'audit-integrity',
      result.integrity.valid
        ? 'Hash chain intact · ' + result.integrity.eventCount + ' recorded actions'
        : 'Audit integrity check failed'
    )
  )
  const wrap = node('div', 'table-wrap')
  const table = node('table')
  const head = node('tr')
  for (const label of ['Recorded', 'Action', 'Scope', 'Target']) head.append(node('th', '', label))
  table.append(head)
  for (const event of result.events) {
    const row = node('tr')
    row.append(
      node('td', '', date(event.at)),
      node('td', 'audit-action', event.action),
      node('td', '', event.actor || 'Your actions'),
      node('td', 'audit-target', event.target || '—')
    )
    table.append(row)
  }
  wrap.append(table)
  box.append(wrap)
  root.append(box)
}
$('login-form').addEventListener('submit', async (event) => {
  event.preventDefault()
  $('login-error').textContent = ''
  const submit = $('login-form').querySelector('button')
  submit.disabled = true
  try {
    let token = $('access-token').value
    const file = $('access-file').files[0]
    if (file) {
      if (file.size > 4096) throw new Error('Access file is too large')
      const access = JSON.parse(await file.text())
      token = access.accessToken
    }
    if (typeof token !== 'string' || token.length < 32)
      throw new Error('Choose a valid local access file')
    await api('/login', 'POST', { accessToken: token })
    $('access-token').value = ''
    $('access-file').value = ''
    await loadSession()
  } catch (error) {
    $('login-error').textContent =
      error instanceof SyntaxError ? 'The access file is not valid JSON' : error.message
  } finally {
    submit.disabled = false
  }
})
$('run-form').addEventListener('submit', async (event) => {
  event.preventDefault()
  if (state.busy) return
  state.busy = true
  const submit = $('run-form').querySelector('button')
  submit.disabled = true
  $('run-result').textContent = 'Submitting signed controlled observations…'
  try {
    const result = await api('/simulate', 'POST', {
      scenario: $('scenario').value,
      resetTestMembership: $('reset-members').checked,
      singleReporter: $('single-reporter').checked,
    })
    $('run-result').textContent =
      result.accepted +
      ' admitted · ' +
      result.rejected +
      ' rejected · ' +
      result.duplicates +
      ' idempotent retries. Earlier runs remain in local storage.'
    state.view = 'incidents'
    syncNavigation()
    await loadView()
    toast('Controlled run completed')
  } catch (error) {
    $('run-result').textContent = error.message
    toast(error.message, true)
  } finally {
    state.busy = false
    submit.disabled = false
  }
})
$('refresh').addEventListener('click', () =>
  loadSession().catch((error) => toast(error.message, true))
)
$('logout').addEventListener('click', async () => {
  try {
    await api('/logout', 'POST', {})
    showLogin()
  } catch (error) {
    toast('Could not complete sign out. Retry while connected.', true)
  }
})
document
  .querySelectorAll('[data-view]')
  .forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)))
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && state.session && !state.busy && state.view === 'incidents')
    loadSession().catch((error) => toast(error.message, true))
})
setInterval(() => {
  if (!document.hidden && state.session && !state.busy && state.view === 'incidents')
    loadView().catch((error) => toast(error.message, true))
}, 15000)
loadSession().catch((error) => {
  $('login-error').textContent = error.message
})
