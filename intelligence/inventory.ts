/**
 * Private, read-only investigation helper. No calls to the pilot or a network.
 * Takes one parsed, trusted CycloneDX export and an exact versioned package URL.
 * Never use as a decision to disclose, report a compromise or block an update.
 */
export type Outcome = 'path-found' | 'listed-only' | 'not-listed' | 'unknown'
export type Result = {
  outcome: Outcome
  matches: number
  components: number
  path: Array<{ name: string; version?: string; ref: string }>
  caveats: string[]
}
type Fields = Record<string, unknown>
type Item = { name: string; ref: string; purl?: string; version?: string }
function obj(v: unknown): Fields {
  if (!v || typeof v !== 'object' || Array.isArray(v))
    throw Error('Expected an object in this inventory.')
  return v as Fields
}
function rows(v: unknown): unknown[] {
  if (v === undefined) return []
  if (!Array.isArray(v)) throw Error('Expected a list in this inventory.')
  return v
}
function field(v: unknown): string {
  if (
    typeof v !== 'string' ||
    !v.length ||
    v.length > 1024 ||
    v !== v.trim() ||
    /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(v)
  )
    throw Error('Missing, oversized or invalid text field.')
  return v
}
export function exactId(v: string): string {
  // A deliberately narrow subset. No normalization, wildcards or ranges.
  const m =
    /^pkg:[a-z][a-z0-9.+-]*\/(?:[^@\s/?#]+\/)*[^@\s/?#]+@([^@\s/?#*^~<>=]+)(?:\?[^#\s]+)?(?:#[^#\s]+)?$/.exec(
      field(v)
    )
  if (!m || /^(?:latest|next|x)$/i.test(m[1]!))
    throw Error('Enter a versioned package URL such as pkg:npm/example@1.2.3.')
  let version: string
  try {
    version = decodeURIComponent(m[1]!)
  } catch {
    throw Error(
      'The version after @ contains an invalid code. Copy the full package code from your software list.'
    )
  }
  if (/^(?:latest|next|x)$/i.test(version) || /[\s*^~<>=]/.test(version))
    throw Error('Use a literal version such as 4.2.1. Ranges and “latest” won’t work.')
  return field(version)
}
export function parseInventory(text: string): unknown {
  if (new TextEncoder().encode(text).length > 5 * 1024 * 1024)
    throw Error('Inventory exceeds 5 MiB.')
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw Error('Could not read JSON. Check the export format.')
  }
}
export function traceInventory(input: unknown, target: string): Result {
  const version = exactId(target)
  const doc = obj(input)
  if (
    doc.bomFormat !== 'CycloneDX' ||
    !['1.4', '1.5', '1.6', '1.7'].includes(String(doc.specVersion)) ||
    typeof doc.specVersion !== 'string'
  )
    throw Error('Use a CycloneDX JSON inventory, version 1.4 through 1.7.')
  const items = new Map<string, Item>(),
    seen = new Set<string>(),
    matches = new Set<string>(),
    notes = new Set<string>()
  const root = doc.metadata === undefined ? undefined : obj(doc.metadata).component
  let rootRef: string | undefined,
    count = 0,
    missing = 0,
    exact = 0
  const todo: unknown[] = [...rows(doc.components)]
  if (root !== undefined) todo.push(root)
  if (rows(doc.services).length)
    notes.add('This check covers software components. It skips services listed separately.')
  if (doc.compositions !== undefined)
    notes.add('Ask the app owner whether the list includes every component.')
  while (todo.length) {
    if (++count > 10000) throw Error('Inventory exceeds 10,000 components.')
    const c = obj(todo.pop())
    for (const child of rows(c.components)) todo.push(child)
    const ref = c['bom-ref'] === undefined ? undefined : field(c['bom-ref'])
    if (c === root) rootRef = ref
    if (ref && seen.has(ref))
      throw Error('Duplicate component reference. Resolve the ambiguity first.')
    if (ref) seen.add(ref)
    const p = c.purl === undefined ? undefined : field(c.purl)
    const val = c.version === undefined ? undefined : field(c.version)
    const name = field(c.name)
    if (c.scope === 'excluded') {
      notes.add('We skipped components the file marks as excluded.')
      continue
    }
    if (!p) missing++
    else {
      try {
        exactId(p)
      } catch {
        missing++
      }
    }
    if (p === target && val !== undefined && val !== version)
      throw Error(
        'The package code and the version written beside it disagree. Ask the app owner which version is correct.'
      )
    if (p === target) {
      exact++
      if (ref) matches.add(ref)
    }
    if (!ref) {
      notes.add('A component has no reference ID, so we can’t follow its links.')
      continue
    }
    items.set(ref, { name, version: val, ref, purl: p })
  }
  if (!count) throw Error('No components to check.')
  if (!rootRef) notes.add('The file doesn’t give a starting app with an ID we can follow.')
  if (missing) notes.add('Some components are missing a package code or an exact version.')
  const graph = new Map<string, string[]>()
  let edges = 0
  for (const line of rows(doc.dependencies)) {
    const d = obj(line),
      from = field(d.ref)
    if (graph.has(from)) throw Error('Duplicate dependency row. Resolve the ambiguity first.')
    if (graph.size >= 20000) throw Error('Too many dependency rows.')
    const to = rows(d.dependsOn).map(field)
    if (new Set(to).size !== to.length)
      throw Error('Duplicate dependency link. Resolve the ambiguity first.')
    if ((edges += to.length) > 50000) throw Error('Inventory exceeds 50,000 dependency links.')
    if (!items.has(from) || to.some((r) => !items.has(r)))
      notes.add('Some links point to components that are missing from the list.')
    if (d.dependsOn === undefined)
      notes.add('At least one entry doesn’t say which other components it uses.')
    graph.set(from, to.sort())
  }
  for (const id of items.keys())
    if (!graph.has(id)) {
      notes.add('The file leaves out the connections for at least one component.')
      break
    }
  // Follow only recorded edges from the declared application root. A missing link
  // is not guessed. Breadth-first traversal terminates even when the graph cycles.
  const q: string[] = [],
    parent = new Map<string, string | null>()
  if (rootRef && items.has(rootRef)) {
    q.push(rootRef)
    parent.set(rootRef, null)
  }
  let hit: string | undefined
  for (let i = 0; i < q.length; i++) {
    const id = q[i]!
    if (matches.has(id)) {
      hit = id
      break
    }
    for (const to of graph.get(id) ?? [])
      if (items.has(to) && !parent.has(to)) {
        parent.set(to, id)
        q.push(to)
      }
  }
  const path: Result['path'] = []
  for (let id: string | null = hit ?? null; id !== null; id = parent.get(id) ?? null) {
    const { name, version, ref } = items.get(id)!
    path.push({ name, version, ref })
  }
  return {
    outcome: hit ? 'path-found' : exact ? 'listed-only' : notes.size ? 'unknown' : 'not-listed',
    matches: exact,
    components: count,
    path: path.reverse(),
    caveats: [...notes],
  }
}
