import { maxBytes, parseBatch, triage, sample, publicError } from '../intelligence/triage'
export function mountAgent() {
  const get = (id: string) => document.getElementById('qs-' + id)!
  const file = get('file') as HTMLInputElement
  let revision = 0
  let report: ReturnType<typeof triage> | undefined
  function save(data: unknown, name: string) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    )
    a.download = 'QuietSignal-' + name + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  const rows = get('rows')
  function render(r: ReturnType<typeof triage>, example: boolean) {
    rows.replaceChildren()
    get('count').textContent =
      (example ? 'Fictional example' : 'Your file') +
      ' · ' +
      r.followUp +
      ' to review' +
      (r.incomplete ? ' · Incomplete' : '')
    const more = document.createElement('details')
    const summary = document.createElement('summary')
    summary.textContent = 'Show remaining ' + (r.results.length - 4) + ' results'
    more.append(summary)
    const rank = (item: (typeof r.results)[number]) =>
      item.decision === 'investigate'
        ? 0
        : ['meets-minimum', 'no-match', 'recorded'].includes(item.decision)
          ? 2
          : 1
    ;[...r.results]
      .sort((a, b) => rank(a) - rank(b))
      .forEach((item, i) => {
        const div = document.createElement('div')
        div.className = 'qs-finding'
        const badge = document.createElement('span')
        badge.className = 'qs-badge' + (rank(item) === 2 ? ' quiet' : '')
        badge.textContent =
          'Row ' +
          item.row +
          ' · ' +
          item.decision.replaceAll('-', ' ') +
          (item.historical ? ' · older reading' : '')
        const title = document.createElement('strong')
        title.textContent = item.reason
        const check = document.createElement('p')
        check.textContent = item.check
        div.append(badge, title, check)
        ;(i < 4 ? rows : more).append(div)
      })
    if (r.results.length > 4) rows.append(more)
  }
  function reset() {
    revision++
    file.value = ''
    rows.replaceChildren()
    report = undefined
    get('clear').hidden = get('export').hidden = true
    render(triage(sample()), true)
  }
  get('read').onclick = () => file.click()
  get('example').onclick = () => save(sample(), 'example')
  get('export').onclick = () => {
    if (report) save(report, 'private-results')
  }
  get('clear').onclick = reset
  file.onchange = async () => {
    const f = file.files?.[0]
    if (!f) return
    const ticket = ++revision
    file.value = ''
    rows.replaceChildren()
    report = undefined
    get('clear').hidden = false
    get('export').hidden = true
    get('count').textContent = 'Reading locally…'
    try {
      if (f.size > maxBytes) throw Error()
      const bytes = await f.arrayBuffer()
      if (ticket !== revision) return
      report = parseBatch(new Uint8Array(bytes))
      render(report, false)
      get('export').hidden = false
    } catch {
      if (ticket !== revision) return
      get('count').textContent = 'Could not review file'
      rows.textContent = publicError.check
    }
  }
  reset()
}
