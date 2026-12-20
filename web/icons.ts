const icons: Record<string, string> = {
  external: 'M5 19 19 5M6 5h13v13',
  down: 'M12 3v18M4 13l8 8 8-8',
  arrow: 'M3 12h18m-8-8 8 8-8 8',
  left: 'M21 12H3m8-8-8 8 8 8',
  wave: 'M2 12h4l3-9 5 18 3-13 2 4h3',
  radar: 'M20 6a10 10 0 1 0 2 6M15 7a6 6 0 1 0 3 5M12 12l9-9m-8 9a1 1 0 1 0-2 0 1 1 0 1 0 2 0',
  tree: 'M9 2h6v6H9zM2 16h6v6H2zM16 16h6v6h-6zM12 8v4m-7 4v-4h14v4',
  seal: 'M12 2 3 6v6q0 6 9 10 9-4 9-10V6zM8 12l3 3 5-6',
  undo: 'M3 4v6h6M4 10a8 8 0 1 1 1 7',
  box: 'm12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M8 5l8 4',
  globe: 'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  branch: 'M3 4h18v16H3zM3 8h18M7 12l2 2-2 2m5 0h4',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  download: 'M12 2v13m-6-6 6 6 6-6M3 15v6h18v-6',
  file: 'M5 2h9l5 5v15H5zM14 2v6h5M9 13h6m-6 4h4',
  star: 'M12 2l3 6.5 7 1-5 5 1.2 7-6.2-3.3-6.2 3.3L7 14.5l-5-5 7-1z',
}
export function icon(key: string) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg'),
    path = document.createElementNS(ns, 'path')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('class', 'icon')
  path.setAttribute('d', icons[key]!)
  svg.append(path)
  return svg
}
