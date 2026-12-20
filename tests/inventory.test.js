import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { traceInventory, parseInventory } from '../intelligence/inventory.ts'
const fixture = () =>
  parseInventory(readFileSync(new URL('../demo/checkout.cdx.json', import.meta.url), 'utf8'))
const p = 'pkg:generic/maintenancetool@4.2.1'
const check = (mutate, id = p) => {
  const b = fixture()
  mutate(b)
  return traceInventory(b, id)
}
test('shows root to dependency path', () =>
  assert.deepEqual(
    check(() => {}).path.map((v) => v.ref),
    ['checkout', 'bridge', 'tool']
  ))
test('shortest path through cycle', () =>
  assert.equal(
    check((b) => {
      b.dependencies[1].dependsOn.push('checkout')
      b.dependencies[0].dependsOn.push('tool')
    }).path.length,
    2
  ))
test('cycle never invents a link', () =>
  assert.equal(check((b) => (b.dependencies[1].dependsOn = ['checkout'])).outcome, 'listed-only'))
test('version must match', () => assert.equal(check(() => {}, p + '0').outcome, 'not-listed'))
test('same display name is insufficient', () =>
  assert.equal(
    check((b) => (b.components[1].purl = 'pkg:npm/maintenancetool@4.2.1')).outcome,
    'not-listed'
  ))
test('missing root', () => assert.equal(check((b) => delete b.metadata).outcome, 'listed-only'))
test('no graph', () => assert.equal(check((b) => delete b.dependencies).outcome, 'listed-only'))
test('no package IDs is inconclusive', () =>
  assert.equal(check((b) => delete b.components[1].purl).outcome, 'unknown'))
test('ambiguous component', () =>
  assert.throws(() => check((b) => b.components.push(b.components[0])), /Duplicate/))
test('ambiguous links', () =>
  assert.throws(() => check((b) => b.dependencies.push(b.dependencies[0])), /Duplicate/))
test('no traversal through unresolved references', () =>
  assert.equal(check((b) => b.components.shift()).outcome, 'listed-only'))
test('exclusion removes route', () =>
  assert.equal(check((b) => (b.components[0].scope = 'excluded')).outcome, 'listed-only'))
test('nested components do not imply dependencies', () =>
  assert.equal(
    check((b) => {
      b.components[0].components = [b.components.pop()]
      delete b.dependencies
    }).outcome,
    'listed-only'
  ))
test('missing references count only as listed', () =>
  assert.equal(check((b) => delete b.components[1]['bom-ref']).outcome, 'listed-only'))
test('contradictory version evidence', () =>
  assert.throws(() => check((b) => (b.components[1].version = '4.2.2')), /disagree/))
test('malformed, unversioned and ambiguous queries', () => {
  for (const query of ['pkg:npm/a', 'a', 'pkg:npm/a@*', 'pkg:npm/a@^2.1', 'pkg:npm/a@latest'])
    assert.throws(() => check(() => {}, query))
})
test('unsupported document', () => assert.throws(() => traceInventory({}, p), /CycloneDX/))
test('bounded input', () =>
  assert.throws(() => parseInventory(' '.repeat(5 * 1024 * 1024 + 1)), /exceeds/))
test('parse error never quotes inventory', () =>
  assert.throws(
    () => parseInventory('secret-data'),
    /^Error: Could not read JSON. Check the export format.$/
  ))
test('no unrelated source fields in result', () =>
  assert.ok(
    !JSON.stringify(check((b) => (b.metadata.contact = 'hidden-string'))).includes('hidden-string')
  ))
test('cross-inventory isolation', () => {
  check(() => {})
  assert.equal(check((b) => b.components.pop()).matches, 0)
})
test('encoded wildcard rejected', () =>
  assert.throws(() => check(() => {}, 'pkg:generic/sample@%2A'), /literal/))
test('duplicate dependency link', () =>
  assert.throws(() => check((b) => b.dependencies[0].dependsOn.push('bridge')), /Duplicate/))
test('self-loop still terminates', () =>
  assert.equal(check((b) => (b.dependencies[0].dependsOn = ['checkout'])).outcome, 'listed-only'))
test('root may be the target', () =>
  assert.equal(check(() => {}, 'pkg:generic/checkout@3.1.0').path.length, 1))
test('encoded namespace with literal version', () => {
  const id = 'pkg:npm/%40acme/core@4.2.1'
  assert.equal(check((b) => (b.components[1].purl = id), id).outcome, 'path-found')
})
test('multiple inventories do not change the source', () => {
  const b = fixture()
  const copy = structuredClone(b)
  traceInventory(b, p)
  assert.deepEqual(b, copy)
})
