import { catalog, publicSource, cvePattern } from './catalog'

// Bounded, fixed-origin public data. A client never sets the source, headers or query.
const cveSource = 'https://raw.githubusercontent.com/CVEProject/cvelistV5/main/cves/'
export const deltaSource = cveSource + 'delta.json'

export const epssSource = 'https://api.first.org/data/v1/epss?cve='
function epssUrl(batch: string) {
  const ids = batch.split(',')
  if (ids.length > 60 || batch.length > 2000 || ids.some((id) => !cvePattern.test(id)))
    throw Error('Invalid score batch')
  return epssSource + batch
}

export function cveSourceUrl(id: string) {
  const match = /^CVE-([0-9]{4})-([0-9]{4,12})$/.exec(id)
  if (!match) throw Error('Invalid CVE')
  return cveSource + match[1] + '/' + match[2]!.slice(0, -3) + 'xxx/' + id + '.json'
}

export function readTag(tag: unknown) {
  return typeof tag === 'string' && /^(?:W\/)?"[a-fA-F0-9]{16,128}"$/.test(tag) ? tag : ''
}

export async function publicJson(
  kind: 'catalog' | 'delta' | 'record' | 'epss',
  request: typeof fetch,
  signal: AbortSignal,
  id = '',
  tag = ''
) {
  const endpoint =
    kind === 'catalog'
      ? publicSource
      : kind === 'delta'
        ? deltaSource
        : kind === 'epss'
          ? epssUrl(id)
          : cveSourceUrl(id)
  const limit = (kind === 'catalog' ? 8 : kind === 'delta' ? 2 : 0.5) * 1024 * 1024
  const etag = kind === 'catalog' ? readTag(tag) : ''
  const response = await request(endpoint, {
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    headers: etag ? { 'If-None-Match': etag } : {},
    signal,
  })
  if (response.status === 304 && etag) return { body: undefined, tag: etag }
  if (response.status !== 200 || !response.body) {
    await response.body?.cancel()
    throw Error('Public feed unavailable')
  }
  const chunks: Uint8Array[] = []
  let size = 0
  const reader = response.body.getReader()
  for (;;) {
    const { value: chunk, done } = await reader.read()
    if (done) break
    size += chunk.byteLength
    if (size > limit) {
      await reader.cancel()
      throw Error('Public feed too large')
    }
    chunks.push(chunk)
  }
  const body: unknown = JSON.parse(
    new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))
  )
  return { body, tag: readTag(response.headers.get('ETag')) }
}

export async function fetchPublicCatalog(request: typeof fetch = fetch, timeout = 30000) {
  return catalog((await publicJson('catalog', request, AbortSignal.timeout(timeout))).body)
}
