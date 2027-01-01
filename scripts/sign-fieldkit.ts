// Run explicitly after independently reviewing the contents of a new kit.
// This release-scoped key never leaves memory. Pin the public key through a
// trusted channel. It proves consistency with this release, not an identity.
import { generateKeyPairSync, sign, verify } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
const zip = 'release/QuietSignal-FieldKit.zip'
const bytes = await readFile(zip)
const pub = 'release/fieldkit-ed25519.pub'
const sig = zip + '.sig'
if (
  (await Bun.file(pub).exists()) &&
  (await Bun.file(sig).exists()) &&
  verify(null, bytes, await readFile(pub), await readFile(sig))
) {
  console.log('The existing Field Kit signature is valid. Key unchanged.')
} else {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const detached = sign(null, bytes, privateKey)
  if (!verify(null, bytes, publicKey, detached)) throw Error('Signing failed')
  await writeFile(pub, publicKey.export({ type: 'spki', format: 'pem' }))
  await writeFile(sig, detached)
  console.log(
    'New release key and detached signature generated. Verify and pin them with the release.'
  )
}
