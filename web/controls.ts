export function controls() {
  const el = (id: string) => document.getElementById(id)!
  const menu = el('menu-toggle')
  function openMenu(show: boolean) {
    menu.setAttribute('aria-expanded', String(show))
    menu.textContent = show ? 'Close −' : 'Menu +'
    el('primary-nav').classList.toggle('open', show)
  }
  if (menu) menu.onclick = () => openMenu(menu.getAttribute('aria-expanded') !== 'true')
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu?.getAttribute('aria-expanded') === 'true') {
      openMenu(false)
      menu.focus()
    }
  })
  const tasks = Array.from(document.querySelectorAll<HTMLButtonElement>('#tasks button'))
  for (const task of tasks)
    task.onclick = () => {
      for (const item of tasks) {
        const current = item === task
        item.setAttribute('aria-pressed', String(current))
        el(item.getAttribute('aria-controls')!).hidden = !current
      }
      if (window.matchMedia('(max-width: 760px)').matches)
        el('tasks').scrollIntoView({ block: 'start' })
    }

  return openMenu
}
