import { sites } from './engine.js'
export async function globe(canvas, onPick) {
  const map = await fetch('/land.json').then((r) => r.json()),
    { scale, translate } = map.transform
  const mask = document.createElement('canvas')
  mask.width = 1440
  mask.height = 720
  const g = mask.getContext('2d')
  const arcs = map.arcs.map((a) => {
    let x = 0,
      y = 0
    return a.map(([dx, dy]) => [
      ((x += dx) * scale[0] + translate[0] + 180) * 4,
      (90 - ((y += dy) * scale[1] + translate[1])) * 4,
    ])
  })
  for (const poly of map.objects.land.geometries[0].arcs) {
    g.beginPath()
    for (const ring of poly) {
      let start = true
      for (const i of ring)
        for (const [x, y] of i < 0 ? [...arcs[~i]].reverse() : arcs[i]) {
          if (start) g.moveTo(x, y)
          else g.lineTo(x, y)
          start = false
        }
      g.closePath()
    }
    g.fill('evenodd')
  }
  const pixels = g.getImageData(0, 0, 1440, 720).data
  const rad = Math.PI / 180
  const vec = (x, y) => [
    Math.cos(y * rad) * Math.sin(x * rad),
    Math.sin(y * rad),
    Math.cos(y * rad) * Math.cos(x * rad),
  ]
  const dots = []
  for (let y = -89; y < 90; y += 0.65)
    for (let x = -180; x < 180; x += 0.65 / Math.cos(y * rad)) {
      if (
        pixels[
          4 * (Math.floor((90 - y) * 4) * 1440 + Math.floor((x + 180) * 4)) + 3
        ]
      )
        dots.push(vec(x, y))
    }
  const points = sites.map((s) => vec(s[2], s[3]))
  const ctx = canvas.getContext('2d')
  let origins = new Set(),
    animation = null
  let lon = -25,
    lat = 11,
    links = [],
    drag,
    hit = [],
    focus = -1
  function draw() {
    const c = ctx,
      R = 470
    c.clearRect(0, 0, 1000, 1000)
    c.save()
    c.translate(500, 500)
    let u = Math.cos(lon * rad),
      v = Math.sin(lon * rad),
      a = Math.cos(lat * rad),
      b = Math.sin(lat * rad)
    function project([x, y, z]) {
      let t = v * x + u * z
      return [(u * x - v * z) * R, (b * t - a * y) * R, b * y + a * t]
    }
    function circle(x, y, r, fill, stroke) {
      c.beginPath()
      c.arc(x, y, r, 0, 7)
      if (fill) {
        c.fillStyle = fill
        c.fill()
      }
      if (stroke) {
        c.strokeStyle = stroke
        c.stroke()
      }
    }
    const sea = c.createRadialGradient(-160, -220, 20, 0, 0, R)
    sea.addColorStop(0, '#36352f')
    sea.addColorStop(0.8, '#171715')
    sea.addColorStop(0.97, '#232320')
    sea.addColorStop(1, '#505048')
    circle(0, 0, R, sea, '#b6b1a2')
    c.strokeStyle = '#e7dfcd21'
    c.lineWidth = 1
    function grid(fn) {
      c.beginPath()
      let start = true
      for (let t = -180; t <= 180; t += 2) {
        let [x, y, z] = project(fn(t))
        if (z < 0) {
          start = true
          continue
        }
        if (start) c.moveTo(x, y)
        else c.lineTo(x, y)
        start = false
      }
      c.stroke()
    }
    for (let t = -180; t < 180; t += 15) {
      grid((i) => vec(t, i / 2))
      if (Math.abs(t) < 90) grid((i) => vec(i, t))
    }
    c.fillStyle = '#d6cdb8'
    for (const d of dots) {
      let [x, y, z] = project(d)
      if (z > 0) {
        c.globalAlpha = 0.24 + 0.65 * z
        c.fillRect(x, y, 3, 3)
      }
    }
    c.globalAlpha = 1
    const pts = points.map(project)
    for (const [i, j, k] of links.slice(0, 15).reverse()) {
      const [x, y, z] = pts[i],
        [X, Y, Z] = pts[j]
      if (z < 0 || Z < 0) continue
      const high = focus === k
      c.beginPath()
      c.moveTo(x, y)
      c.quadraticCurveTo(
        (x + X) / 2 + (Y - y) * 0.27,
        (y + Y) / 2 - (X - x) * 0.27,
        X,
        Y,
      )
      if (animation) c.setLineDash(animation.routes[k].road ? [8, 6] : [])
      c.strokeStyle = high ? '#fff' : '#ff713cf0'
      c.lineWidth = high ? 4 : 2
      c.stroke()
      c.setLineDash([])
      if (animation) {
        const t = animation.phase,
          f = 1 - t
        const mx = (x + X) / 2 + (Y - y) * 0.27,
          my = (y + Y) / 2 - (X - x) * 0.27
        const px = f * f * x + 2 * f * t * mx + t * t * X,
          py = f * f * y + 2 * f * t * my + t * t * Y
        c.save()
        c.translate(px, py)
        c.rotate(
          Math.atan2(f * (my - y) + t * (Y - my), f * (mx - x) + t * (X - mx)),
        )
        c.fillStyle = high ? 'white' : '#fff4dd'
        c.shadowBlur = 12
        c.shadowColor = '#080705'
        if (animation.routes[k].road) {
          c.fillRect(-10, -7, 20, 14)
        } else {
          c.beginPath()
          c.moveTo(23, 0)
          for (const [dx, dy] of [
            [6, -4],
            [-4, -19],
            [-9, -19],
            [-4, -4],
            [-15, -3],
            [-20, -8],
            [-22, -7],
            [-19, 0],
            [-22, 7],
            [-20, 8],
            [-15, 3],
            [-4, 4],
            [-9, 19],
            [-4, 19],
            [6, 4],
          ])
            c.lineTo(dx, dy)
          c.fill()
        }
        c.restore()
      }
    }
    hit = []
    const occupied = []
    pts.forEach(([x, y, z], i) => {
      if (z < 0) return
      hit.push({ x, y, i })
      const active = links.some(
        ([s, t, k]) => k === focus && (s === i || t === i),
      )
      let color = active ? '#ffffff' : origins.has(i) ? '#ff632b' : '#f5f1e8'
      circle(x, y, active ? 21 : 14, color + '22', color + '80')
      circle(x, y, active ? 8 : 5, color)
      if (
        animation &&
        !active &&
        z > 0.32 &&
        links.some(([a, b]) => a === i || b === i)
      ) {
        c.font = '18px monospace'
        c.fillStyle = '#0c0c0c'
        const name = sites[i][0]
        const w = c.measureText(name).width + 12
        const tx = Math.max(-492, Math.min(488 - w, x + 15))
        const ty = [y, y - 28, y + 28, y - 56, y + 56].find((v) =>
          occupied.every(
            ([l, r, h]) => tx > r || tx + w < l || Math.abs(v - h) > 25,
          ),
        )
        if (ty === undefined) return
        occupied.push([tx, tx + w, ty])
        c.fillRect(tx, ty - 12, w, 23)
        c.fillStyle = '#f5f1e8'
        c.fillText(name, tx + 6, ty + 5)
      }
      if (active) {
        c.font = '600 22px Arial'
        let label = sites[i][0],
          w = c.measureText(label).width + 22,
          left = Math.max(-495, Math.min(495 - w, x - w / 2))
        c.fillStyle = '#10100f'
        c.fillRect(left, y - 59, w, 34)
        c.fillStyle = 'white'
        c.fillText(label, left + 11, y - 34)
      }
    })
    c.restore()
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = [e.clientX, e.clientY, lon, lat]
  }
  canvas.onpointermove = (e) => {
    if (!drag) return
    lon = drag[2] - (e.clientX - drag[0]) * 0.28
    lat = Math.max(-75, Math.min(75, drag[3] + (e.clientY - drag[1]) * 0.25))
    draw()
  }
  canvas.onpointercancel = () => (drag = null)
  canvas.onpointerup = (e) => {
    if (!drag) return
    let r = canvas.getBoundingClientRect()
    if (Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) < 6) {
      const pick = hit.find(
        (p) =>
          Math.hypot(
            p.x + 500 - (e.offsetX * 1000) / r.width,
            p.y + 500 - (e.offsetY * 1000) / r.height,
          ) < 22,
      )
      if (pick) onPick(pick.i)
    }
    drag = null
  }
  return (
    routes,
    selected = -1,
    reset = false,
    lots = [],
    phase = null,
    center = true,
    camera = null,
  ) => {
    animation = phase === null ? null : { routes, phase }
    const balance = sites.map(() => 0)
    if (routes.length)
      for (const r of routes) {
        balance[r.a.i] += r.n
        balance[r.b.i] -= r.n
      }
    else for (const l of lots) balance[l.i] += l.excess - l.need
    origins = new Set(balance.flatMap((v, i) => (v > 0 ? [i] : [])))
    focus = selected
    links = routes.map((r, k) => [r.a.i, r.b.i, k])
    if (camera) {
      ;[lon, lat] = camera
    }
    if (reset) {
      lon = -25
      lat = 11
    }
    if (selected >= 0) {
      let [i, j] = links[selected]
      if (center) lon = (sites[i][2] + sites[j][2]) / 2
      if (center) lat = (sites[i][3] + sites[j][3]) / 2
      links.unshift(links.splice(selected, 1)[0])
    }
    draw()
  }
}
