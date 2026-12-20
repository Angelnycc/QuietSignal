// This format signs the compact UTF-8 JSON of the exact demo payload, in order.
// It is intentionally distinct from collector requests and network attestations.
export const format = 'quietsignal/synthetic-brief/1' as const
export function payload(evidenceBriefs: unknown[]) {
  return { format, evidenceBriefs }
}
export function bytes(data: unknown) {
  return new TextEncoder().encode(JSON.stringify(data))
}
function decode(input: string, len: number) {
  if (
    typeof input !== 'string' ||
    !/^[-_A-Za-z0-9]+$/.test(input) ||
    input.length !== Math.ceil((len * 4) / 3)
  )
    throw Error('Invalid encoding')
  const raw = atob(input.replaceAll('-', '+').replaceAll('_', '/'))
  if (btoa(raw).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '') !== input)
    throw Error('Noncanonical encoding')
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}
export async function verifyReceipt(document: string, trustedKey: string, now: number) {
  if (document.length > 65536) throw Error('Oversized file')
  const signed = JSON.parse(document)
  const items = signed.evidenceBriefs
  if (
    !Array.isArray(items) ||
    items.length !== 1 ||
    items[0]?.synthetic !== true ||
    !Number.isSafeInteger(items[0].expiresAtMs) ||
    JSON.stringify({ ...payload(items), signature: signed.signature }) !== document.trim()
  )
    throw Error('Unexpected file structure')
  const key = await crypto.subtle.importKey('raw', decode(trustedKey, 32), 'Ed25519', false, [
    'verify',
  ])
  const valid = await crypto.subtle.verify(
    'Ed25519',
    key,
    decode(signed.signature, 64),
    bytes(payload(items))
  )
  if (!valid) throw Error('Signature mismatch')
  return { expired: items[0].expiresAtMs <= now, expiresAtMs: items[0].expiresAtMs as number }
}
