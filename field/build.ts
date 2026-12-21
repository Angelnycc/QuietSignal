import { createHash } from 'node:crypto'
const file = (name: string) => Bun.file(new URL(name, import.meta.url))
const code = await Bun.build({
  entrypoints: [new URL('console.ts', import.meta.url).pathname],
  format: 'iife',
  minify: true,
  target: 'browser',
})
if (!code.success) throw Error(String(code.logs))
let css = await file('console.css').text()
let notices = ''
for (const name of ['newsreader', 'manrope']) {
  const dir = '../node_modules/@fontsource-variable/' + name + '/'
  const font = await file(dir + 'files/' + name + '-latin-wght-normal.woff2').arrayBuffer()
  notices += (await file(dir + 'LICENSE').text()) + '\n'
  css +=
    '@font-face{font-family:' +
    name +
    ';font-weight:200 800;src:url(data:font/woff2;base64,' +
    Buffer.from(font).toString('base64') +
    ') format("woff2")}'
}
const hash = (s: string) => "'sha256-" + createHash('sha256').update(s).digest('base64') + "'"
const example = Bun.spawnSync(['go', 'run', '-buildvcs=false', '.', 'demo'], {
  cwd: new URL('../device', import.meta.url).pathname,
})
if (example.exitCode) throw Error(example.stderr.toString())
const data = JSON.stringify(JSON.parse(example.stdout.toString())).replaceAll('<', '\\u003c')
const bundle = await code.outputs[0].text()
for (const preview of [false, true]) {
  const script = 'window.fixture=' + data + ';window.preview=' + preview + ';' + bundle
  if (/<\/script/i.test(script)) throw Error('Unexpected markup')
  const policy =
    "default-src 'none'; base-uri 'none'; form-action 'none'; connect-src " +
    (preview ? "'none'" : "'self'") +
    '; script-src ' +
    hash(script) +
    '; style-src ' +
    hash(css) +
    '; font-src data:; img-src data:'
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer"><title>QuietSignal · Device desk</title><style>${css}</style></head><body><div id="root"></div><div id="status" role="status" aria-live="polite"></div><noscript>JavaScript is required for the local console.</noscript><script>${script}</script><!--${notices.replaceAll('--', '—')}--></body></html>`
  await Bun.write(
    new URL(
      preview ? '../dist/QuietSignal-Console.html' : '../device/console.html',
      import.meta.url
    ),
    html
  )
}
