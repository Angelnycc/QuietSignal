import { hosted } from './hosted'
import { exportContract } from './agent-contract'
import { prepareSite } from '../demo/site'
import { renderWebsite } from '../demo/website'

const template = await prepareSite()
const output = process.argv[2] ?? 'dist/quietsignal-demo.html'
// Hash the final inline code so static hosting needs no unsafe-inline scripts.
const { createHash } = await import('node:crypto')
// A reviewed edition has a stable public verification key and fixed example times.
// Keep signing keys ephemeral. Fail the release build if any signed example drifts.
const sample = await Bun.file('release/sample.json').json()
const rendered = renderWebsite(template, sample.at, false, sample.proof)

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
const html = rendered.replace(
  '<style>',
  '<meta http-equiv="Content-Security-Policy" content="' + csp + '" /><style>'
)
if (output !== 'dist/index.html') await Bun.write(output, html)
if (output === 'dist/index.html') {
  await exportContract()
  await hosted(html, csp)
  await Bun.write(
    'dist/QuietSignal.html',
    html
      .replace('<body id="top">', '<body id="top" data-entry="response">')
      .replace('QuietSignal — Shared warnings, private logs', 'QuietSignal — Update desk')
  )
}
console.log(`Exported fictional scenarios to ${output}`)
if (output === 'dist/index.html') {
  for (const publicFile of ['QuietSignal-Field-Guide.pdf', 'QuietSignal-FieldKit.zip']) {
    await Bun.write('dist/' + publicFile, Bun.file('release/' + publicFile))
  }
}
