// Minimal code for reading pages. No rule engine, device access or remote data.
import { landscape } from './landscape'
import { icon } from './icons'
import { controls } from './controls'

const { dataset } = document.body
function resolveLegacy() {
  if (!dataset.legacy || !location.hash) return
  const routes = JSON.parse(dataset.legacy)
  const key = location.hash.slice(1)
  if (Object.hasOwn(routes, key)) location.replace(new URL(routes[key], location.href))
}
resolveLegacy()
window.addEventListener('hashchange', resolveLegacy)
document
  .querySelectorAll<HTMLElement>('[data-icon]')
  .forEach((node) => node.replaceWith(icon(node.dataset.icon!)))
controls()
if (document.querySelector('#relief')) landscape()
function revealSetup() {
  if (location.hash === '#setup') {
    const panel = document.querySelector<HTMLDetailsElement>('#setup')
    if (panel) {
      panel.open = true
      panel.scrollIntoView()
    }
  }
}
revealSetup()
window.addEventListener('hashchange', revealSetup)
