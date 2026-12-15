// Globo para GloBalSync: miles de sedes, zoom por región y tramos animados. Canvas 2D, sin dependencias.
const rad = Math.PI / 180
const vec = (lon, lat) => [Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad), Math.cos(lat * rad) * Math.cos(lon * rad)]

// Punto intermedio de un arco de círculo máximo (para dibujar el tramo y ubicar el avión).
function slerp(a, b, f) {
  const d = Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])))
  if (d < 1e-6) return a
  const s = Math.sin(d), p = Math.sin((1 - f) * d) / s, q = Math.sin(f * d) / s
  return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q]
}

async function landDots() {
  const map = await fetch('/land.json').then((r) => r.json()), { scale, translate } = map.transform
  const mask = document.createElement('canvas')
  mask.width = 1440
  mask.height = 720
  const g = mask.getContext('2d')
  const arcs = map.arcs.map((a) => {
    let x = 0, y = 0
    return a.map(([dx, dy]) => [((x += dx) * scale[0] + translate[0] + 180) * 4, (90 - ((y += dy) * scale[1] + translate[1])) * 4])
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
  const px = g.getImageData(0, 0, 1440, 720).data
  const land = (x, y) => px[4 * (Math.floor((90 - y) * 4) * 1440 + Math.floor((((x + 540) % 360) - 180 + 180) * 4)) + 3]
  // Puntos de tierra cada `step` grados dentro de una caja (la máscara llega a 0,25°).
  const sample = (step, lon0 = -180, lon1 = 180, lat0 = -89, lat1 = 89.9) => {
    const out = []
    for (let y = lat0; y < lat1; y += step)
      for (let x = lon0; x < lon1; x += step / Math.max(0.2, Math.cos(y * rad))) if (land(x, y)) out.push(vec(x, y))
    return out
  }
  return { coarse: sample(0.6), sample }
}

/**
 * globe(canvas, airports) → { setFocus, setScene, draw }
 * scene = { nodes: Map<iata,{role}>, legs: [{from,to,f,mode}] }  f ∈ [0,1] = avance del tramo.
 */
export async function globe(canvas, airports) {
  const { coarse, sample } = await landDots()
  let dots = coarse, fine = null // con zoom, una capa más fina alrededor del foco
  function refine(f) {
    if (!f || f[2] < 2) return (dots = coarse)
    const key = f.join()
    if (fine?.key !== key) {
      const span = 70 / f[2]
      fine = { key, dots: sample(0.4, f[0] - span * 1.6, f[0] + span * 1.6, Math.max(-89, f[1] - span), Math.min(89.9, f[1] + span)) }
    }
    dots = fine.dots
  }
  const pts = new Map(airports.map((a) => [a.iata, vec(a.lon, a.lat)]))
  const ctx = canvas.getContext('2d')
  const S = canvas.width
  let lon = -60, lat = -25, zoom = 1, target = null, scene = { nodes: new Map(), legs: [] }, drag = null
  function project([x, y, z]) {
    const u = Math.cos(lon * rad), v = Math.sin(lon * rad), a = Math.cos(lat * rad), b = Math.sin(lat * rad)
    const t = v * x + u * z, R = S * 0.47 * zoom
    return [(u * x - v * z) * R + S / 2, (b * t - a * y) * R + S / 2, b * y + a * t]
  }
  function draw() {
    if (target) {
      // Transición suave hacia el foco elegido.
      const k = 0.14
      lon += ((((target[0] - lon) % 360) + 540) % 360 - 180) * k
      lat += (target[1] - lat) * k
      zoom += (target[2] - zoom) * k
      if (Math.abs(target[1] - lat) < 0.05 && Math.abs(target[2] - zoom) < 0.005) target = null
    }
    const c = ctx, R = S * 0.47 * zoom
    c.clearRect(0, 0, S, S)
    c.save()
    c.beginPath()
    c.arc(S / 2, S / 2, R, 0, 7)
    const sea = c.createRadialGradient(S / 2 - R * 0.35, S / 2 - R * 0.45, R * 0.05, S / 2, S / 2, R)
    sea.addColorStop(0, '#2f2e29')
    sea.addColorStop(0.85, '#161614')
    sea.addColorStop(1, '#3a3a34')
    c.fillStyle = sea
    c.fill()
    c.strokeStyle = '#b6b1a255'
    c.stroke()
    c.clip()
    c.fillStyle = '#d6cdb8'
    const size = dots === coarse ? Math.min(3, Math.max(1.4, 1.5 * Math.sqrt(zoom))) : 1.8
    for (const d of dots) {
      const [x, y, z] = project(d)
      if (z > 0 && x > -4 && x < S + 4 && y > -4 && y < S + 4) {
        c.globalAlpha = 0.12 + 0.4 * z
        c.fillRect(x, y, size, size)
      }
    }
    // Todas las sedes de la red: puntos tenues.
    c.globalAlpha = 0.55
    c.fillStyle = '#f5f1e8'
    for (const a of airports) {
      if (scene.nodes.has(a.iata)) continue
      const [x, y, z] = project(pts.get(a.iata))
      if (z > 0.05) c.fillRect(x - 0.75, y - 0.75, a.hub ? 2 : 1.5, a.hub ? 2 : 1.5)
    }
    c.globalAlpha = 1
    // Tramos.
    for (const leg of scene.legs) {
      const A = pts.get(leg.from), B = pts.get(leg.to)
      if (!A || !B) continue
      c.beginPath()
      let on = false
      for (let i = 0; i <= 48; i++) {
        const [x, y, z] = project(slerp(A, B, i / 48))
        if (z < 0) { on = false; continue }
        if (on) c.lineTo(x, y)
        else c.moveTo(x, y)
        on = true
      }
      c.setLineDash(leg.mode === 'tierra' ? [4, 4] : leg.mode === 'estándar' ? [1, 5] : [])
      c.strokeStyle = leg.done ? '#f5f1e840' : '#ff764a'
      c.lineWidth = leg.done ? 1 : 1.8
      c.stroke()
      c.setLineDash([])
      if (leg.f > 0 && leg.f < 1) {
        const [x, y, z] = project(slerp(A, B, leg.f))
        if (z > 0) {
          c.beginPath()
          c.arc(x, y, 4.5, 0, 7)
          c.fillStyle = '#f5f1e8'
          c.fill()
        }
      }
    }
    // Sedes del escenario, con etiqueta.
    c.font = '11px Jet, monospace'
    const placed = [] // etiquetas ya dibujadas: si dos sedes quedan muy juntas, se etiqueta solo una
    const order = [...scene.nodes].sort((a, b) => (a[1].role === 'origen') - (b[1].role === 'origen'))
    for (const [code, n] of order) {
      const [x, y, z] = project(pts.get(code))
      if (z < 0.05) continue
      const r = n.role === 'origen' ? 5.5 : n.role === 'escala' ? 3.5 : 4.5
      c.beginPath()
      c.arc(x, y, r, 0, 7)
      c.fillStyle = n.role === 'origen' ? '#d94e1f' : n.role === 'cerrado' ? '#0c0c0c' : n.role === 'escala' ? '#8f8a80' : '#f5f1e8'
      c.fill()
      c.strokeStyle = n.role === 'cerrado' ? '#ff764a' : '#0c0c0c'
      c.lineWidth = n.role === 'cerrado' ? 2 : 1
      c.stroke()
      if (n.label && !placed.some(([px, py]) => Math.abs(px - x) < 44 && Math.abs(py - y) < 16)) {
        placed.push([x, y])
        c.fillStyle = '#0c0c0cd0'
        const w = c.measureText(code).width + 8
        c.fillRect(x + 8, y - 8, w, 16)
        c.fillStyle = '#f5f1e8'
        c.fillText(code, x + 12, y + 4)
      }
    }
    c.restore()
    if (target) requestAnimationFrame(draw)
  }
  canvas.addEventListener('pointerdown', (e) => {
    drag = [e.clientX, e.clientY, lon, lat]
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return
    const k = 0.25 / zoom
    lon = drag[2] - (e.clientX - drag[0]) * k
    lat = Math.max(-80, Math.min(80, drag[3] + (e.clientY - drag[1]) * k))
    target = null
    draw()
  })
  canvas.addEventListener('pointerup', () => (drag = null))
  return {
    setFocus(f) {
      refine(f)
      target = f
      draw()
    },
    zoomBy(k) {
      target = [lon, lat, Math.max(0.9, Math.min(6, (target?.[2] ?? zoom) * k))]
      refine([Math.round(lon / 10) * 10, Math.round(lat / 10) * 10, target[2]])
      draw()
    },
    setScene(s) {
      scene = s
      if (!target) draw()
    },
    draw,
  }
}
