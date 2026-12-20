import { catalog, publicSource } from './catalog'

// One public upstream. Never accept a destination, query, headers or request
// body from the browser. Cap the decoded stream before parsing it.
export async function fetchPublicCatalog(request: typeof fetch = fetch, timeout = 30000) {
  const response = await request(publicSource, {
    redirect: 'error',
    signal: AbortSignal.timeout(timeout),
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
  return catalog(JSON.parse(Buffer.concat(chunks).toString('utf8')))
}
