import { verifyReceipt } from '../intelligence/proof'
const [file, key] = process.argv.slice(2)
if (!file || !key) throw Error('Usage: bun run verify:brief FILE TRUSTED_PUBLIC_KEY')
try {
  const data = Bun.file(file)
  if (data.size > 65536) throw Error()
  const checked = await verifyReceipt(await data.text(), key, Date.now())
  console.log(
    'Valid signature for a fictional brief. ' +
      (checked.expired ? 'Sample expired.' : 'Sample window open.') +
      ' No incident has been authenticated.'
  )
} catch {
  console.error('Could not verify the original compact file with this public key.')
  process.exitCode = 1
}
