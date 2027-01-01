import { exercise } from './exercise'
import { generateKeyPairSync, sign, createPublicKey, verify } from 'node:crypto'
import { scenarios } from './fixtures'
import { scenarioResult } from './scenarios'
import { bytes, payload } from '../intelligence/proof'
export function inline(data: unknown) {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
export function demoData(now: number, local = false) {
  const outputs = Object.fromEntries(
    scenarios.map((scenario) => [
      scenario,
      { ...scenarioResult(scenario, now, !local), example: exercise(scenario, now) },
    ])
  )
  // The ephemeral key is never persisted or included in the client bundle.
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  const signatures = Object.fromEntries(
    scenarios.flatMap((scenario) => {
      const briefs = outputs[scenario]!.evidenceBriefs
      if (!briefs.length) return []
      if (briefs.length !== 1)
        throw Error('Each public case must contain one approved brief or none')
      return [[scenario, sign(null, bytes(payload(briefs)), privateKey).toString('base64url')]]
    })
  )
  const proof = {
    key: publicKey.export({ format: 'jwk' }).x!,
    signatures,
  }
  return { outputs, proof }
}
/** Only the synthetic policy-approved projection is eligible for static export. */
export function renderWebsite(
  template: string,
  now: number,
  local = false,
  edition?: ReturnType<typeof demoData>['proof']
) {
  const dataSlot = /<script\b(?=[^>]*\bid=["']demo-scenarios["'])[^>]*>[\s\S]*?<\/script>/g
  const proofSlot = /<script\b(?=[^>]*\bid=["']demo-proof["'])[^>]*>[\s\S]*?<\/script>/g
  const pilotLink = /<a\b(?=[^>]*\bdata-pilot-link\b)[^>]*>[\s\S]*?<\/a\s*>/g
  if ([dataSlot, proofSlot, pilotLink].some((slot) => [...template.matchAll(slot)].length !== 1))
    throw Error('Website must contain exactly one scenario-data slot, proof slot and pilot link')
  const { outputs, proof: fresh } = demoData(now, local)
  const proof = edition ?? fresh
  if (edition) {
    if (local) throw Error('A public edition cannot sign a local run')
    const key = createPublicKey({
      format: 'jwk',
      key: { kty: 'OKP', crv: 'Ed25519', x: edition.key },
    })
    for (const [scenario, output] of Object.entries(outputs)) {
      const sig = edition.signatures[scenario]
      if (
        output.evidenceBriefs.length
          ? !sig ||
            !verify(null, bytes(payload(output.evidenceBriefs)), key, Buffer.from(sig, 'base64url'))
          : sig !== undefined
      )
        throw Error('Review and re-sign the changed public examples')
    }
  }
  return template
    .replace(
      pilotLink,
      local
        ? '<a href="/app" data-pilot-link>Open workspace</a>'
        : '<a href="#architecture" data-pilot-link>How it works</a>'
    )
    .replace(
      proofSlot,
      () => '<script id="demo-proof" type="application/json">' + inline(proof) + '</script>'
    )
    .replace(
      dataSlot,
      () => '<script id="demo-scenarios" type="application/json">' + inline(outputs) + '</script>'
    )
}
