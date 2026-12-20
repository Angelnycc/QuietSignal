import { mkdir, rename, rm } from 'node:fs/promises'
import { catalog, publication, publicSource } from '../intelligence/catalog'
import { currentCatalog, cache } from '../demo/site'

// No organization identifiers, queries or inventories are sent upstream.
async function refresh() {
  const response = await fetch(publicSource, {
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  })
  if (!response.ok || !response.body) throw Error('Public feed unavailable')
  const chunks: Uint8Array[] = []
  let size = 0
  const reader = response.body.getReader()
  for (;;) {
    const { value: chunk, done } = await reader.read()
    if (done) break
    size += chunk.byteLength
    if (size > 8 * 1024 * 1024) throw Error('Public feed too large')
    chunks.push(chunk)
  }
  const next = catalog(JSON.parse(Buffer.concat(chunks).toString('utf8')))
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
