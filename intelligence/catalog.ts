// Public data only. Keep a compact, inert projection and discard narrative and URLs.
export type Listing = [id: string, vendor: string, product: string, added: string]
export interface Catalog {
  version: string
  released: string
  rows: Listing[]
}
export const publicSource =
  'https://raw.githubusercontent.com/cisagov/kev-data/develop/known_exploited_vulnerabilities.json'
export const cvePattern = /^CVE-[0-9]{4}-[0-9]{4,12}$/
function label(v: unknown) {
  if (
    typeof v !== 'string' ||
    !v.trim() ||
    v.length > 256 ||
    /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/u.test(v)
  )
    throw Error('Invalid public label')
  return v.trim()
}
export function catalog(input: unknown): Catalog {
  const raw = input as {
    catalogVersion: string
    dateReleased: string
    count: number
    vulnerabilities: Record<string, string>[]
  }
  if (
    !raw ||
    !Array.isArray(raw.vulnerabilities) ||
    raw.count !== raw.vulnerabilities.length ||
    raw.count < 1 ||
    raw.count > 50000
  )
    throw Error('Incomplete public catalog')
  const version = label(raw.catalogVersion),
    released = label(raw.dateReleased)
  if (
    !/^\d{4}\.\d{2}\.\d{2}(?:\.\d+)?$/.test(version) ||
    !/^\d{4}-\d\d-\d\dT/.test(released) ||
    !Number.isFinite(Date.parse(released))
  )
    throw Error('Invalid publication date')
  const seen = new Set<string>()
  const rows = raw.vulnerabilities.map((v): Listing => {
    const id = label(v.cveID),
      date = label(v.dateAdded)
    if (
      !cvePattern.test(id) ||
      seen.has(id) ||
      !/^\d{4}-\d\d-\d\d$/.test(date) ||
      new Date(date).toISOString().slice(0, 10) !== date ||
      date > released.slice(0, 10)
    )
      throw Error('Invalid or duplicate entry')
    seen.add(id)
    return [id, label(v.vendorProject), label(v.product), date]
  })
  rows.sort((a, b) => b[3].localeCompare(a[3]) || a[0].localeCompare(b[0]))
  return { version, released, rows }
}
export function changes(before: Catalog, after: Catalog) {
  const old = new Map(before.rows.map((r) => [r[0], JSON.stringify(r)]))
  return after.rows.filter((r) => old.get(r[0]) !== JSON.stringify(r))
}

// Validate both the bundled projection and any refreshed local copy before use.
export function readProjection(input: unknown) {
  const data = input as Catalog
  if (!Array.isArray(data?.rows) || data.rows.length > 50000) throw Error('Invalid public catalog')
  return catalog({
    catalogVersion: data.version,
    dateReleased: data.released,
    count: data.rows.length,
    vulnerabilities: data.rows.map(([cveID, vendorProject, product, dateAdded]) => ({
      cveID,
      vendorProject,
      product,
      dateAdded,
    })),
  })
}
export function publication(before: Catalog, after: Catalog, now: number) {
  if (
    Date.parse(after.released) > now + 300000 ||
    Date.parse(after.released) < Date.parse(before.released)
  )
    throw Error('Unexpected publication time')
  if (after.rows.length < before.rows.length * 0.9) throw Error('Unexpected catalog contraction')
  if (after.released === before.released && JSON.stringify(after) !== JSON.stringify(before))
    throw Error('Conflicting data at the same publication time')
  return changes(before, after)
}

export function declaredIssues(doc: unknown, feed: Catalog) {
  const list = (doc as { vulnerabilities?: unknown })?.vulnerabilities
  if (!Array.isArray(list) || list.length > 10000) return null
  const ids = new Map(feed.rows.map((r) => [r[0], r]))
  const matches = new Map<string, Listing>()
  for (const v of list) {
    const match = ids.get(v?.id)
    if (match) matches.set(v.id, match)
  }
  return [...matches.values()]
}
