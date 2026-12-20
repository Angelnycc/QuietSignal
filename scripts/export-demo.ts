import { prepareSite } from '../demo/site'
import { renderWebsite } from '../demo/website'

const template = await prepareSite()
const output = process.argv[2] ?? 'dist/quietsignal-demo.html'
// Hash the final inline code so static hosting needs no unsafe-inline scripts.
const { createHash } = await import('node:crypto')
const rendered = renderWebsite(template, Date.now())
const scriptHashes = [...rendered.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map((match) => "'sha256-" + createHash('sha256').update(match[1]!).digest('base64') + "'")
  .join(' ')
const styleHashes = [...rendered.matchAll(/<style>([\s\S]*?)<\/style>/g)]
  .map((match) => "'sha256-" + createHash('sha256').update(match[1]!).digest('base64') + "'")
  .join(' ')
if (!scriptHashes || !styleHashes) throw Error('Missing bundled asset')
const csp =
  "default-src 'none'; script-src " +
  scriptHashes +
  '; style-src ' +
  styleHashes +
  "; font-src data:; img-src data:; connect-src https://quietsignal.netlify.app/.netlify/functions/kev-catalog; object-src 'none'; base-uri 'none'; form-action 'none'"
await Bun.write(
  output,
  rendered.replace(
    '<style>',
    '<meta http-equiv="Content-Security-Policy" content="' + csp + '" /><style>'
  )
)
console.log(`Exported fictional scenarios to ${output}`)
