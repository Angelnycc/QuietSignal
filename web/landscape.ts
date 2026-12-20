// Original plot drawn from three synthetic peaks. No device or supplier data.
export function landscape() {
  const canvas = document.querySelector<HTMLCanvasElement>('#relief')!
  const ctx = canvas.getContext('2d')!
  const captions = [
    'Three companies install the same software update.',
    'The tool contacts a new address, then starts an unexpected program.',
    'Approved teams get the version and address to check.',
  ]
  let stage = 0
  const sea = '#0b4646',
    paper = '#f7f5ec',
    vermilion = '#e8502d'
  const line = (x: number, y: number, X: number, Y: number, color: string, w = 1) => {
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(X, Y)
    ctx.strokeStyle = color
    ctx.lineWidth = w
    ctx.stroke()
  }
  const ring = (x: number, y: number, r: number, color: string, fill = false, width = 1) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.strokeStyle = ctx.fillStyle = color
    ctx.lineWidth = width
    if (fill) ctx.fill()
    else ctx.stroke()
  }
  function print(str: string, x: number, y: number, color = sea) {
    ctx.fillStyle = color
    ctx.font = 'bold 13px monospace'
    ctx.textAlign = 'center'
    ctx.fillText(str, x, y)
  }
  function draw() {
    ctx.setTransform(2, 0, 0, 2, 0, 0)
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, 740, 450)
    let state = 1009
    function random() {
      state = (state * 16807) % 2147483647
      return state / 2147483647
    }
    for (let x = 34; x < 730; x += 56) {
      for (let y = 34; y < 437; y += 56) {
        line(x - 3, y, x + 3, y, '#1246474a')
        line(x, y - 3, x, y + 3, '#1246474a')
      }
    }
    // The orange disc is printed behind the terrain, with a fine engraved rim.
    const sun = stage === 2 ? 370 : 464
    ring(sun, 169, 121, vermilion, true)
    ring(sun, 169, 131, '#e6503060')
    for (let j = 0; j < 9000; j++) {
      const a = random() * Math.PI * 2,
        d = 120 * Math.sqrt(random())
      ctx.fillStyle = random() > 0.5 ? '#ffdfb339' : '#98291828'
      ctx.fillRect(sun + Math.cos(a) * d, 169 + Math.sin(a) * d, random() * 1.5, 1)
    }
    ctx.setLineDash([2, 5])
    line(115, 169, 706, 169, '#17433b55')
    line(sun, 20, sun, 424, '#17433b55')
    ctx.setLineDash([])
    for (let j = 0; j < 65; j++)
      line(40 + j * 10, 423, 40 + j * 10, 423 - (j % 8 === 0 ? 9 : 4), '#10464490', 1)
    const peaks = [
      [157, 0.47, 115],
      [369, 0.29, 191],
      [585, 0.62, 126],
    ]
    function curve(x: number, t: number) {
      let y = 247 + t * 144
      y +=
        Math.sin(x / 61 + 6 * t) * 13 +
        Math.sin(x / 32 - 5 * t) * 6 +
        Math.sin(x / 15 + 4 * t) * 2.4 +
        Math.sin(x / 7 + 7 * t) * 1.2
      for (const [cx, cz, h] of peaks) {
        const dx = (x - cx! - Math.sin((t - cz!) * 8) * 51) / (60 + 35 * t)
        const dz = (t - cz!) * 3.2
        y -= h! * Math.exp(-dx * dx - dz * dz)
      }
      return y
    }
    // Hidden-line removal by painting each foreground ridge over the previous one.
    const density = canvas.clientWidth < 550 ? 61 : 94
    for (let j = 0; j <= density; j++) {
      const t = j / density
      const x1 = 15 + 34 * (1 - t) + t * 6,
        x2 = 716 - 35 * (1 - t)
      ctx.beginPath()
      for (let x = x1; x <= x2; x += 1.75) {
        const y = curve(x, t)
        if (x === x1) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.lineWidth = (0.85 + t * 0.55) * (density === 61 ? 1.5 : 1.12)
      ctx.strokeStyle = j % 13 === 0 ? '#073c3c' : j < 30 ? '#5d8580' : sea
      ctx.stroke()
      ctx.lineTo(x2, 410)
      ctx.lineTo(x1, 410)
      ctx.closePath()
      ctx.fillStyle = paper
      ctx.fill()
    }
    // Soft edges keep the plate continuous with the surrounding paper.
    const fade = ctx.createLinearGradient(0, 0, 740, 0)
    for (const [x, opacity] of [
      [0, 1],
      [0.045, 1],
      [0.15, 0],
      [0.85, 0],
      [0.96, 1],
      [1, 1],
    ])
      fade.addColorStop(x!, 'rgba(247,245,236,' + opacity + ')')
    ctx.fillStyle = fade
    ctx.fillRect(0, 185, 740, 228)
    const marks = peaks.map(([x, t]) => [x, curve(x!, t!)]) as [number, number][]
    if (stage === 1) {
      ctx.setLineDash([5, 4])
      for (const [x, y] of marks) line(x, y, 369, 54, sea, 2)
      ctx.setLineDash([])
      ring(369, 54, 23, sea, true)
      print('3/3', 369, 59, paper)
    }
    for (const [i, [x, y]] of marks.entries()) {
      const top = [110, 33, 128][i]!
      if (stage === 0) {
        line(x, y, x, top + 18, sea, 1.25)
        ctx.fillStyle = sea
        ctx.fillRect(x - 18, top - 13, 36, 26)
        print(['A', 'B', 'C'][i]!, x, top + 5, paper)
      }
      ring(x, y, 14, paper, true)
      ring(x, y, 13, sea, false, 1.6)
      ring(x, y, 7, vermilion, true)
    }
    if (stage === 2) {
      ctx.fillStyle = paper
      ctx.fillRect(324, 74, 92, 115)
      ctx.lineWidth = 2
      ctx.strokeStyle = sea
      ctx.strokeRect(324, 74, 92, 115)
      for (let i = 0; i < 4; i++) line(340, 101 + i * 15, i === 3 ? 378 : 398, 101 + i * 15, sea, 2)
      ring(399, 176, 22, sea, true)
      line(388, 175, 397, 184, paper, 3)
      line(397, 184, 410, 168, paper, 3)
    }
    document.getElementById('caption')!.textContent = captions[stage]!
    document.getElementById('figure-num')!.textContent = '0' + (stage + 1)
    canvas.setAttribute('aria-label', captions[stage]!)
  }
  document.getElementById('back')!.onclick = () => {
    stage = (stage + 2) % 3
    draw()
  }
  document.getElementById('forward')!.onclick = () => {
    stage = (stage + 1) % 3
    draw()
  }
  draw()
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(draw).observe(canvas)
}
