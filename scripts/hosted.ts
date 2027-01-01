import { createHash, verify } from 'node:crypto'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { caseGuides } from '../web/guides'
import { trustPages } from '../web/trust'
import { examples } from '../web/cases'
import { origin } from './agent-contract'

const repo = 'https://github.com/Angelnycc/QuietSignal'
const kitName = 'QuietSignal-FieldKit.zip'
const esc = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
const digest = (data: string | Uint8Array) => createHash('sha256').update(data).digest()
const sri = (data: string | Uint8Array) => 'sha256-' + digest(data).toString('base64')
type Asset = { path: string; integrity: string }
type Page = {
  path: string
  title: string
  description: string
  content: string
  mode?: 'app' | 'agent' | 'update' | 'home'
  attrs?: string
}
const tools = [
  [
    'dashboard',
    'alert-review',
    'Alert review',
    'See when a single report earns a private brief and what it takes to warn other companies.',
  ],
  [
    'suppliers',
    'supplier-watch',
    'Supplier watch',
    'Search known exploited vulnerabilities, recent disclosures and selected risk estimates.',
  ],
  [
    'inventory',
    'check-exposure',
    'Check exposure',
    'Trace software dependencies in a sample app or a CycloneDX inventory on this device.',
  ],
  [
    'verify',
    'verify-evidence',
    'Verify evidence',
    'Check a signed brief using a trusted public key. Compare the original with an edited copy.',
  ],
  [
    'devices',
    'device-check',
    'Device check',
    'Check disk encryption, the firewall and pending updates on a Mac or Windows PC with the local source kit.',
  ],
  [
    'response',
    'browser-updates',
    'Browser updates',
    'Compare Chrome or Edge versions against your minimum. Find missing readings and check again after an update.',
  ],
  [
    'agents',
    'agent-review',
    'Agent review',
    'Review proposed actions, missing approvals and software warnings from a local JSON file.',
  ],
] as const
const map: Record<string, string> = Object.fromEntries(
  tools.map(([key, slug]) => [key, 'tools/' + slug + '/'])
)
const route = (key: string) => {
  const p = map[key]
  if (!p) throw Error('Unknown tool ' + key)
  return p
}
const routes: Record<string, string> = {
  ...map,
  setup: route('devices') + '#setup',
  solo: route('dashboard') + '#solo',
  quick: route('response') + '#quick',
  faq: 'faq/',
  architecture: 'how-it-works/',
}
for (const { link } of examples) routes[link] = route('dashboard') + '#' + link
const rel = (p: string) => '../'.repeat(p.split('/').filter(Boolean).length) || './'
function between(src: string, start: string, end: string) {
  const a = src.indexOf(start),
    b = src.indexOf(end, a + start.length)
  if (a < 0 || b < a) throw Error('Missing template boundary ' + start)
  return src.slice(a, b).trim()
}
async function script(name: string) {
  const b = await Bun.build({
    entrypoints: ['web/' + name + '.ts'],
    target: 'browser',
    format: 'iife',
    minify: true,
  })
  if (!b.success || b.outputs.length !== 1) throw Error('Failed to compile ' + name)
  return b.outputs[0]!.text()
}

async function kitProof() {
  const kit = await readFile('release/' + kitName)
  const hash = digest(kit).toString('hex')
  const key = await readFile('release/fieldkit-ed25519.pub')
  const signature = await readFile('release/' + kitName + '.sig')
  if (!verify(null, kit, key, signature))
    throw Error('Field Kit signature mismatch. Verify the release before signing.')
  await Promise.all([
    writeFile('dist/' + kitName + '.sig', signature),
    writeFile('dist/fieldkit-ed25519.pub', key),
    writeFile('dist/' + kitName + '.sha256', hash + '  ' + kitName + '\n'),
  ])
  return `<div class="proof-info"><strong>Source ZIP · ${(kit.length / 1024).toFixed(1)} KiB · ${kit.length.toLocaleString('en-US')} bytes</strong>
 <p>SHA-256</p><code>${hash}</code>
 <a href="../../${kitName}.sha256" download>Checksum</a> · <a href="../../${kitName}.sig" download>Signature</a> · <a href="../../fieldkit-ed25519.pub" download>Public key</a>
 <details><summary>Verify before running</summary><p>Compare the checksum with the source release. Check the public key against <a href="${repo}/blob/main/release/fieldkit-ed25519.pub" rel="noreferrer">the project repository</a> through a trusted connection. With OpenSSL 3 and all three downloads in one folder, run</p>
 <pre><code>openssl pkeyutl -verify -pubin -inkey fieldkit-ed25519.pub -rawin -in QuietSignal-FieldKit.zip -sigfile QuietSignal-FieldKit.zip.sig</code></pre>
 <p>Stop if verification fails. This single-release signature confirms that the file matches the key. It cannot establish who owns the key or guarantee the code is safe.</p></details></div>`
}

export async function hosted(html: string, offlinePolicy: string) {
  await mkdir('dist/assets', { recursive: true })
  const writes: Promise<unknown>[] = []
  const unique = new Map<string, Asset>()
  const asset = (name: string, ext: string, data: string | Uint8Array) => {
    const integrity = sri(data)
    const existing = unique.get(integrity)
    if (existing) return existing
    const path = 'assets/' + name + '.' + digest(data).toString('hex').slice(0, 16) + '.' + ext
    const item = { path, integrity }
    unique.set(integrity, item)
    writes.push(writeFile('dist/' + path, data))
    return item
  }
  const faces: Asset[] = []
  const extractFonts = (css: string) =>
    css.replace(/data:font\/woff2;base64,([A-Za-z0-9+/=]+)/g, (_, encoded: string) => {
      const bytes = Buffer.from(encoded, 'base64')
      const f = asset(['newsreader', 'heading', 'manrope'][faces.length] ?? 'font', 'woff2', bytes)
      if (!faces.includes(f)) faces.push(f)
      return './' + f.path.split('/')[1]
    })
  const style = between(html, '<style>', '</style>').slice(7)
  const sheet = asset(
    'site',
    'css',
    extractFonts(style) + '\n' + (await Bun.file('web/hosted.css').text())
  )
  if (faces.length !== 3) throw Error('Font set changed')
  const common = asset('public', 'js', await script('public'))
  const desk = asset('desk', 'js', between(html, '<script>', '</script>').slice(8))
  const update = asset('updates', 'js', await script('update-page'))
  const agent = asset('agent', 'js', await script('agent-page'))
  const catalog = asset(
    'catalog',
    'json',
    between(html, '<script id="public-data" type="application/json">', '</script>')
      .split('>')
      .slice(1)
      .join('>')
  )
  const license = between(html, '<script id="licenses" type="application/json">', '</script>')
  writes.push(
    writeFile('dist/fonts.txt', JSON.parse(license.slice(license.indexOf('>') + 1)).join('\n\n'))
  )
  const tag = (a: Asset, prefix: string) =>
    `<script src="${prefix}${a.path}" integrity="${a.integrity}" defer></script>`
  const cssTag = (a: Asset, prefix: string) =>
    `<link rel="stylesheet" href="${prefix}${a.path}" integrity="${a.integrity}">`
  const original = await Bun.file('release/QuietSignal-Console.html').text()
  const consoleStyle = asset(
    'console',
    'css',
    extractFonts(between(original, '<style>', '</style>').slice(7))
  )
  const consoleScript = asset('console', 'js', between(original, '<script>', '</script>').slice(8))
  const consolePage = original
    .replace(
      /<meta http-equiv="Content-Security-Policy"[^>]+>/,
      "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'self'; script-src 'self'; font-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'\">"
    )
    .replace(/<style>[\s\S]*?<\/style>/, cssTag(consoleStyle, './'))
    .replace(/<script>[\s\S]*?<\/script>/, tag(consoleScript, './'))
    .replaceAll('href="./#devices"', 'href="./tools/device-check/"')
    .replace(
      '</head>',
      `<link rel="canonical" href="${origin}/tools/device-check/"><meta name="robots" content="noindex"></head>`
    )
  writes.push(writeFile('dist/QuietSignal-Console.html', consolePage))
  const scriptSources = [...unique.values()]
    .filter((f) => f.path.endsWith('.js'))
    .map((f) => "'" + f.integrity + "'")
    .join(' ')
  const policy = `default-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'; script-src ${scriptSources}; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self' ${origin}/.netlify/functions/kev-catalog`
  const hashes = offlinePolicy.match(/'sha256-[^']+'/g)
  if (!hashes || hashes.length !== 2) throw Error('Offline script and style must be pinned')
  // Keep the independent offline copy usable when opened from this same host.
  const headers = policy
    .replace(scriptSources, scriptSources + ' ' + hashes[0])
    .replace("style-src 'self'", "style-src 'self' " + hashes[1])
    .replace("font-src 'self'", "font-src 'self' data:")
  writes.push(
    writeFile(
      'dist/_headers',
      `/assets/*
  Cache-Control: public, max-age=31536000, immutable
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: ${headers}; frame-ancestors 'none'
`
    )
  )
  const brand = between(html, '<a href="#top" class="brand"', '<button id="menu-toggle"')
  const ico = between(html, '<link\n      rel="icon"', '<meta http-equiv="Content-Security-Policy"')
  const head = (
    url: string,
    title: string,
    description: string
  ) => `<title>QuietSignal — ${esc(title)}</title>
 <link rel="canonical" href="${url}"><meta name="description" content="${esc(description)}">
 <meta property="og:type" content="website"><meta property="og:site_name" content="QuietSignal">
 <meta property="og:title" content="${esc(title)} · QuietSignal"><meta property="og:description" content="${esc(description)}">
 <meta property="og:url" content="${url}"><meta property="og:image" content="${origin}/social.png">
 <meta property="og:image:alt" content="QuietSignal, private security checks and shared warnings">
 <meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)} · QuietSignal">
 <meta name="twitter:description" content="${esc(description)}"><meta name="twitter:image" content="${origin}/social.png">`
  const pages: Page[] = []
  const menu = [
    ['tools/', 'Tools'],
    ['cases/', 'Cases'],
    ['how-it-works/', 'How it works'],
    ['faq/', 'FAQ'],
    ['about/', 'About'],
    [route('suppliers'), 'Supplier watch'],
  ]
  const links = (content: string, prefix: string, app: boolean) =>
    content
      .replace(/href="#([a-z0-9-]+)"/g, (match, key: string) => {
        if (key === 'top') return 'href="' + prefix + '"'
        if (!Object.hasOwn(routes, key)) return match
        const path = routes[key]!
        const meta = tools.slice(0, 4).find(([id]) => id === key)
        const attrs =
          app && meta
            ? ` data-view="${key}" data-title="QuietSignal — ${meta[2]}" data-canonical="${origin}/${path}"`
            : ''
        return 'href="' + prefix + path + '"' + attrs
      })
      .replace(/href="(QuietSignal-[^"]+)"/g, 'href="' + prefix + '$1"')
  const render = ({ path, title, description, content, mode, attrs = '' }: Page) => {
    const prefix = rel(path)
    const nav = menu
      .map(
        ([slug, label]) =>
          `<a href="${prefix}${slug}"${slug === path ? ' aria-current="page"' : ''}>${label}</a>`
      )
      .join('')
    const scripts =
      mode === 'app'
        ? [desk]
        : mode === 'update'
          ? [common, update]
          : mode === 'agent'
            ? [common, agent]
            : [common]
    const start =
      mode === 'update'
        ? ''
        : `<a class="skip" href="#content">Skip to content</a>
 <header><div class="wrap mast">${links(brand, prefix, false)}
 <button id="menu-toggle" aria-controls="primary-nav" aria-expanded="false">Menu +</button>
 <nav id="primary-nav" aria-label="Main">${nav}</nav></div></header>`
    const end =
      mode === 'update'
        ? ''
        : `<footer><div class="wrap public-foot"><span>QuietSignal · Research pilot</span><a href="${prefix}privacy/">Privacy</a><a href="${prefix}security/">Security</a><a href="${prefix}about/">Contact</a><a href="${repo}" rel="noreferrer">Source ↗</a><a href="${prefix}fonts.txt">Font licenses</a></div></footer>`
    const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta name="referrer" content="no-referrer"><meta name="theme-color" content="#f7f5ec">
 <meta http-equiv="Content-Security-Policy" content="${policy}">
 ${head(origin + '/' + path, title, description)}${ico}
 <link rel="alternate" type="application/json" href="${origin}/agent.json">
 <link rel="preload" as="font" href="${prefix}${faces[2]!.path}" type="font/woff2" crossorigin>
 ${cssTag(sheet, prefix)}${scripts.map((script) => tag(script, prefix)).join('')}</head>
 <body id="top" class="hosted" ${attrs}>${start}<main id="content" tabindex="-1">${links(content, prefix, mode === 'app')}</main>${end}</body></html>`
    if (
      page.includes('data:font') ||
      page.includes('CVE-2026-160777') ||
      page.includes('href="undefined')
    )
      throw Error('Invalid page ' + path)
    writes.push(Bun.write('dist/' + path + 'index.html', page))
  }
  const heading = (kicker: string, title: string, description: string) =>
    `<div class="kicker eyebrow">${esc(kicker)}</div><h1>${esc(title)}</h1><p class="lede">${esc(description)}</p>`
  const article = (label: string, title: string, description: string, body: string) =>
    `<article class="wrap brief"><div>${heading(label, title, description)}</div><div class="copy">${body}</div></article>`
  const figure = between(html, '<figure class="land">', '</figure>') + '</figure>'
  const row = (num: number, href: string, title: string, desc: string, attrs = '') =>
    `<a class="route" ${attrs} href="${href}"><span>${String(num + 1).padStart(2, '0')}</span><div><h2>${esc(title)}</h2><p>${esc(desc)}</p></div><i data-icon="arrow"></i></a>`
  const homeRows = [
    [
      '#quick',
      'Compare a browser version',
      'Enter your Chrome or Edge version to check it against a minimum. The site cannot read your browser settings.',
      '',
    ],
    [
      '#suppliers',
      'Search Supplier watch',
      'See which vulnerabilities CISA lists as exploited. Look up a supplier and check the dates.',
      '',
    ],
    [
      '#inventory',
      'Check exposure',
      'Trace a dependency through an app using a sample or your own inventory file.',
      '',
    ],
    [
      '#devices',
      'Review a Mac or PC',
      'Run local checks for encryption, firewall settings and missing updates. Requires Go 1.25.3 or later.',
      '',
    ],
    [
      '#verify',
      'Verify a signed brief',
      'Check whether a signed report has changed since it was issued.',
      'id="demo-proof"',
    ],
    [
      '#agents',
      'Review agent actions',
      'Flag unclear permissions before an automated payment or file transfer.',
      '',
    ],
  ] as const
  pages.push({
    path: '',
    mode: 'home',
    title: 'Private security checks and shared warnings',
    description:
      'Investigate a suspicious software update, check your exposure to supplier vulnerabilities and verify signed evidence. Try a fictional incident in your browser.',
    attrs: `data-legacy="${esc(JSON.stringify(routes))}"`,
    content: `
 <section class="wrap hero"><div class="intro"><div class="kicker eyebrow">Local pilot · Fictional cases</div>
 <h1>Check your exposure.<br><em>Keep logs private.</em></h1>
 <p>A software update starts an unexpected program. See what your team can investigate right away, and when other companies could receive a warning.</p>
 <div class="actions"><a class="btn hot" href="#solo">Try one private alert <i data-icon="arrow"></i></a></div></div>${figure}</section>
 <section class="directory" id="dashboard"><div class="wrap directory-grid"><div><div class="kicker eyebrow">Security tools</div>
 <h2>What do you need to check?</h2><p>Supplier watch uses public data. Your files stay on this device. The website never scans your computer.</p>
 <a class="under" href="cases/">Explore all 11 cases ↗</a></div>
 <div>${homeRows.map(([url, t, d, id], i) => row(i, url, t, d, id)).join('')}</div></div></section>`,
  })
  pages.push({
    path: 'tools/',
    title: 'Security tools',
    description: 'Choose a private check, explore supplier warnings or run a local device review.',
    content: `<div class="wrap directory-grid directory-page"><div>${heading('Pilot', 'Security tools', 'Choose a task. The incident examples use fictional companies. Supplier watch uses public data.')}</div>
 <div>${tools.map(([id, , title, desc], i) => row(i, '#' + id, title, desc)).join('')}</div></div>`,
  })
  pages.push({
    path: 'cases/',
    title: 'Security cases',
    description:
      'Explore 11 fictional situations, from repeated sign-in prompts to unusual file encryption. Learn what to check first.',
    content: `<div class="wrap directory-grid directory-page"><div>${heading('11 fictional scenarios', 'Security cases', 'Start with one company. See what an analyst would check, what could explain the activity and when a shared warning is justified.')}</div>
 <div>${caseGuides.map((c, i) => row(i, c.slug + '/', c.title, c.description)).join('')}</div></div>`,
  })
  for (const item of caseGuides) {
    if (!routes[item.hash]) throw Error('Unknown case link')
    pages.push({
      path: 'cases/' + item.slug + '/',
      title: item.title,
      description: item.description,
      content: article(
        'Fictional case',
        item.title,
        item.description,
        `<div class="cta-row"><a class="btn hot" href="#${item.hash}">Try this case <i data-icon="arrow"></i></a><a href="../">All cases</a></div>` +
          item.body
      ),
    })
  }
  for (const item of trustPages)
    pages.push({
      path: item.slug + '/',
      title: item.title,
      description: item.description,
      content: article('Project', item.title, item.description, item.body),
    })
  pages.push({
    path: 'faq/',
    title: 'Frequently asked questions',
    description: 'Get answers about device checks, privacy, software updates and shared warnings.',
    content: between(html, '<section class="wrap faq"', '</main>').replace(
      '<h2>Good to know.</h2>',
      '<h1>Good to know.</h1>'
    ),
  })
  pages.push({
    path: 'how-it-works/',
    title: 'How QuietSignal works',
    description:
      'See how a private lead, permission to contribute and a shared warning fit together.',
    content:
      between(html, '<section class="wrap learn"', '<div class="rule-note">').replace(
        '<h2>When does QuietSignal create a brief?</h2>',
        '<h1>When does QuietSignal create a brief?</h1>'
      ) +
      `
 <div class="copy explain"><h2>What stays private?</h2>
 <p>The pilot operator can see the structured reports, timestamps and internal identifiers. Approved recipients receive a limited brief with a pattern, a time window and a check to perform. It leaves out names and raw logs. A rare indicator can still suggest who reported it.</p>
 <h2>Which parts work today?</h2>
 <p>Supplier watch checks public vulnerability data in the background. The browser tools process selected files locally. Cross-company alerts use fictional reports. The separate Chainlink Runtime Environment (CRE) workflow is available to test whether two copies of a public catalog agree.</p>
 <div class="cta-row"><a href="../cases/">Read all 11 case guides</a><a href="../privacy/">Privacy policy</a></div></div></section>`,
  })
  const toolBody = between(html, '<section class="work"', '<section class="wrap learn"')
    .replace(/<div class="dash-jump">[\s\S]*?<\/div>/, '')
    .replace(/<a class="desk-brand"[^>]*>.*?<\/a>/, '')
  const data = between(html, '<div role="status" id="toast"', '<script id="public-data"')
  const kit = await kitProof()
  for (const [id, slug, title, description] of tools) {
    const path = 'tools/' + slug + '/'
    if (id === 'devices') {
      let section = between(html, '<section class="launch"', '<noscript>')
      section = section
        .replace('<h2>What needs checking?</h2>', '<h1>Device check</h1>')
        .replace('<details id="setup">', '<details id="setup" open>')
        .replace('<!-- release-proof -->', kit)
      if (!section.includes('proof-info')) throw Error('Missing verification section')
      pages.push({ path, title, description, content: section })
    } else if (id === 'agents') {
      pages.push({
        path,
        title,
        description,
        mode: 'agent',
        content: (await Bun.file('web/agents.html').text()).replace(
          '<h2>One report is enough to start.</h2>',
          '<h1>One report is enough to start.</h1>'
        ),
      })
    } else if (id === 'response') {
      pages.push({
        path,
        title,
        description,
        mode: 'update',
        content: (await Bun.file('web/review.html').text())
          .replace('id="response" hidden', 'id="response"')
          .replace('<h1 id="qr-name"></h1>', '<h1 id="qr-name">Browser updates</h1>'),
      })
    } else {
      const screen = toolBody.replace(
        /<article ([^>]*class="tool"[^>]*)>/g,
        (_, s: string) =>
          '<article ' +
          s.replace(' hidden', '') +
          (s.includes('id="' + id + '"') ? '' : ' hidden') +
          '>'
      )
      const markup = `<h1 class="sr-only" id="tool-heading">${title}</h1>${screen}${data}
   <script id="public-data" type="application/json" data-url="../../${catalog.path}"></script>`
      pages.push({
        path,
        title,
        description,
        mode: 'app',
        attrs: `data-tool="${id}" data-entry="${id}"`,
        content: markup,
      })
    }
  }
  for (const page of pages) render(page)
  const sitemap = pages.map((p) => '<url><loc>' + origin + '/' + p.path + '</loc></url>').join('\n')
  writes.push(
    writeFile(
      'dist/sitemap.xml',
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap}\n</urlset>\n`
    ),
    writeFile('dist/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`),
    Bun.write('dist/social.png', Bun.file('web/social.png'))
  )
  await Promise.all(writes)
  console.log('Hosted pages', pages.length, 'Content-addressed assets', unique.size)
}
