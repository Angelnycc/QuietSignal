import { mkdir, rename, rm } from 'node:fs/promises'
import { publication } from '../intelligence/catalog'
import { fetchPublicCatalog } from '../intelligence/fetch-public'
import { currentCatalog, cache } from '../demo/site'

// No organization identifiers, queries or inventories are sent upstream.
async function refresh() {
  const next = await fetchPublicCatalog()
  const old = await currentCatalog()
  const updated = publication(old, next, Date.now())
  if (old.released !== next.released) {
    const temp = new URL('incoming-' + crypto.randomUUID(), cache)
    await mkdir(new URL('./', cache), { recursive: true })
    try {
      await Bun.write(temp, JSON.stringify(next))
      await rename(temp, cache)
    } finally {
      await rm(temp, { force: true })
    }
  }
  const vendors = process.argv
    .slice(2)
    .filter((v) => v !== '--once')
    .map((v) => v.toLowerCase())
  console.log(
    JSON.stringify({
      checked: new Date().toISOString(),
      published: next.released,
      total: next.rows.length,
      changes: updated.filter(
        ([, vendor]) => !vendors.length || vendors.includes(vendor.toLowerCase())
      ),
    })
  )
}
const once = process.argv.includes('--once')
do {
  try {
    await refresh()
  } catch {
    console.error('Public update failed. Last accepted catalog retained.')
    if (once) process.exitCode = 1
  }
  if (!once) await Bun.sleep(3600000)
} while (!once)
