import { inline } from './website'
import { readProjection, publication } from '../intelligence/catalog'
const file = (ref: string) => Bun.file(new URL(ref, import.meta.url))
export const cache = new URL('../.quietsignal-public/catalog.json', import.meta.url)
export async function currentCatalog() {
  const base = readProjection(await file('../intelligence/snapshot.json').json())
  const saved = Bun.file(cache)
  if (!(await saved.exists())) return base
  if (saved.size > 8 * 1024 * 1024) throw Error('Unexpected public cache size')
  const next = readProjection(await saved.json())
  if (Date.parse(next.released) < Date.parse(base.released)) return base
  publication(base, next, Date.now())
  return next
}
export async function prepareSite() {
  const build = await Bun.build({
    entrypoints: [new URL('../web/desk.ts', import.meta.url).pathname],
    target: 'browser',
    format: 'iife',
    minify: true,
  })
  if (!build.success || build.outputs.length !== 1) throw Error('Website compilation failed')
  const client = await build.outputs[0]!.text()
  if (/<\/script/i.test(client)) throw Error('Unsafe client bundle')
  const fonts = ['newsreader', 'manrope']
  const notices = await Promise.all(
    fonts.map((name) => file('../node_modules/@fontsource-variable/' + name + '/LICENSE').text())
  )
  const faces = await Promise.all(
    ['newsreader', 'newsreader', 'manrope'].map(async (name, i) => {
      const style = i === 1 ? 'italic' : 'normal'
      // The italic face is used only by the fixed heading. Keep the self-contained
      // monitor response under its compressed byte budget (see docs/website.md).
      const data = await file(
        i === 1
          ? '../web/fonts/heading.woff2'
          : '../node_modules/@fontsource-variable/' +
              name +
              '/files/' +
              name +
              '-latin-wght-' +
              style +
              '.woff2'
      ).arrayBuffer()
      return `@font-face{font-family:${name};font-style:${style};font-weight:200 800;font-display:swap;src:url(data:font/woff2;base64,${Buffer.from(data).toString('base64')}) format("woff2")}`
    })
  )
  const css =
    (await file('../web/desk.css').text()) + '\n' + (await file('../web/review.css').text())
  const agent = await file('../web/agents.html').text()
  const agentCSS = await file('../web/agents.css').text()
  const desk = await file('../web/review.html').text()
  const template = await file('../web/index.html').text()
  const feed = await currentCatalog()
  return template
    .replace('<section class="wrap faq"', () => agent + '<section class="wrap faq"')
    .replace('<!-- review -->', () => desk)
    .replace('<!-- sheet -->', () => '<style>' + faces.join('') + css + agentCSS + '</style>')
    .replace(
      '<!-- catalog -->',
      () => '<script id="public-data" type="application/json">' + inline(feed) + '</script>'
    )
    .replace('<!-- client -->', () => '<script>' + client + '</script>')
    .replace(
      '<!-- notices -->',
      () => '<script id="licenses" type="application/json">' + inline(notices) + '</script>'
    )
}
