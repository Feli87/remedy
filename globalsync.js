import { LEVELS, PRODUCTS, RULES, SCENARIOS, indexAirports, compare, clock, duration } from './network.js'
import { globe } from './gs-globe.js'

const $ = (id) => document.getElementById(id)
// Construye nodos sin innerHTML (la página corre con Trusted Types).
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue
    if (k === 'class') el.className = v
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else el.setAttribute(k, v === true ? '' : v)
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k))
  return el
}
const fmt = (n) => n.toLocaleString('es-AR')
const units = (n, product) => n + ' ' + PRODUCTS[product].unit[n === 1 ? 0 : 1]

const data = await fetch('/airports.json').then((r) => r.json())
const net = indexAirports(data)
const place = (code) => {
  const a = net.byCode.get(code)
  return a ? a.city + ' (' + code + ')' : code
}

$('figures').append(
  ...[
    [fmt(net.list.length), 'sedes posibles: aeropuertos con vuelos regulares'],
    [fmt(net.list.filter((a) => a.hub).length), 'hubs donde se arman las escalas'],
    [fmt(new Set(net.list.map((a) => a.country)).size), 'países y territorios'],
    ['4', 'niveles: local, nacional, regional y global'],
  ].map(([n, t]) => h('div', {}, h('dt', {}, n), h('dd', {}, t))),
)

const map = await globe($('globe'), net.list)
let sc = SCENARIOS[0], runs = null, mode = 'net', t = 0, playing = false, last = 0

const list = $('scenarios')
SCENARIOS.forEach((s, i) =>
  list.append(
    h('li', {},
      h('button', { 'aria-pressed': i === 0 ? 'true' : 'false', 'data-id': s.id, onclick: () => choose(s) },
        h('span', { class: 'n' }, String(i + 1).padStart(2, '0')),
        h('span', { class: 't' }, s.title),
        h('span', { class: 'l' }, s.level),
      ),
    ),
  ),
)

function choose(s) {
  sc = s
  runs = compare(net, s.id)
  for (const b of list.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.id === s.id))
  $('sc-level').textContent = s.level + ' · ' + s.region
  $('sc-title').textContent = s.title
  $('sc-story').textContent = s.story
  $('time').max = s.horizon
  t = 0
  map.setFocus(s.focus)
  results()
  ships()
  paint()
}

function sim() {
  return mode === 'net' ? runs.net : runs.base
}

// Estado de un pedido en el instante t.
function status(r, run) {
  const out = run.ships.filter((s) => s.req === r.n)
  if (!out.length) return t > r.deadline ? ['Sin cobertura a tiempo', 'bad'] : ['Buscando origen', 'wait']
  const done = out.every((s) => t >= s.arrival)
  if (done) return r.onTime ? ['Entregado a tiempo', 'ok'] : ['Entregado tarde', 'bad']
  const s = out.find((x) => t < x.arrival)
  if (t < s.approvedAt) return ['Esperando aprobación', 'wait']
  const leg = s.legs.find((g) => t >= g.dep && t < g.arr)
  if (leg) return [(leg.mode === 'aire' ? 'En vuelo ' : leg.mode === 'tierra' ? 'Por tierra ' : 'Envío estándar ') + leg.from + '→' + leg.to, 'move']
  if (s.legs.length && t < s.legs[0].dep) return ['Preparando carga en ' + s.from, 'wait']
  return ['Última milla', 'move']
}

function paint() {
  const run = sim()
  $('clock').textContent = clock(t, sc.startHour)
  $('time').value = t
  // Escena del globo.
  const nodes = new Map()
  for (const l of sc.stock) nodes.set(l.iata, { role: 'origen', label: true })
  for (const r of sc.requests) if (r.at <= t && !nodes.has(r.dest)) nodes.set(r.dest, { role: 'destino', label: true })
  for (const c of sc.closures || []) if (t >= c.from && t < c.to) nodes.set(c.iata, { role: 'cerrado', label: true })
  const legs = []
  for (const s of run.ships) {
    if (sc.requests[s.req].at > t) continue
    for (const g of s.legs) {
      if (g.from === g.to) continue
      const f = Math.max(0, Math.min(1, (t - g.dep) / Math.max(1, g.arr - g.dep)))
      legs.push({ from: g.from, to: g.to, f, mode: g.mode, done: t >= s.arrival + 6 * 60 })
    }
  }
  // Escalas: aeropuertos intermedios que aparecen solo como punta de un tramo.
  for (const g of legs) for (const c of [g.from, g.to]) if (!nodes.has(c)) nodes.set(c, { role: 'escala', label: true })
  map.setScene({ nodes, legs })
  // Cola IMPORTANTE.
  const visible = run.requests.filter((r) => r.at <= t)
  const rows = visible.map((r) => ({ r, st: status(r, run) }))
  rows.sort((a, b) => (a.st[1] === 'ok' || a.st[1] === 'bad') - (b.st[1] === 'ok' || b.st[1] === 'bad') || a.r.deadline - b.r.deadline)
  $('queue-count').textContent = visible.length + ' / ' + run.requests.length + ' PEDIDOS'
  $('queue').replaceChildren(
    ...(rows.length
      ? rows.slice(0, 14).map(({ r, st }) => {
          const left = r.deadline - t
          return h('li', { class: st[1] },
            h('div', { class: 'q1' },
              h('b', {}, PRODUCTS[r.product].name),
              h('span', { class: 'clock' }, st[1] === 'ok' || st[1] === 'bad' ? '' : left > 0 ? 'quedan ' + duration(left) : 'venció el plazo'),
            ),
            h('div', { class: 'q2' }, units(r.units, r.product) + ' → ' + place(r.dest)),
            h('div', { class: 'q3' }, st[0] + origins(r, run)),
          )
        })
      : [h('li', { class: 'empty' }, 'Todavía no hay pedidos. Tocá Reproducir.')]),
  )
}

// Orígenes de un pedido: "· desde RES (L1) + EZE (L1)" o "· stock propio".
function origins(r, run) {
  const out = run.ships.filter((x) => x.req === r.n)
  if (!out.length) return ''
  return ' · ' + out.map((x) => (x.from === r.dest ? 'stock propio' : 'desde ' + x.from + ' (L' + x.level + ')')).join(' + ')
}

function bar(label, a, b, { unit = '', better = 'more', fmtv = (x) => fmt(x) } = {}) {
  const max = Math.max(a ?? 0, b ?? 0, 1)
  const cell = (name, v, cls) =>
    h('div', { class: 'mrow ' + cls },
      h('span', { class: 'who' }, name),
      h('span', { class: 'track' }, h('span', { class: 'fill', style: 'width:' + (v == null ? 0 : Math.max(1.5, (v / max) * 100)) + '%' })),
      h('span', { class: 'v' }, v == null ? '—' : fmtv(v) + unit),
    )
  const gain = a != null && b != null && a !== b
  return h('div', { class: 'metric' },
    h('div', { class: 'mhead' }, h('span', {}, label),
      gain ? h('small', {}, (better === 'more' ? b > a : b < a) ? 'MEJORA CON RED' : 'EMPEORA CON RED') : h('small', { class: 'dim' }, 'SIN CAMBIO')),
    cell('Sin red', a, 'base'),
    cell('Con red', b, 'net'),
  )
}

function results() {
  const A = runs.base.metrics, B = runs.net.metrics
  $('results').replaceChildren(
    bar('Pedidos cubiertos a tiempo', A.onTime, B.onTime, { unit: ' de ' + A.requests }),
    bar('Tiempo medio hasta la entrega', A.avgResponse, B.avgResponse, { better: 'less', fmtv: duration }),
    bar('Unidades que vencen sin usarse', A.expired, B.expired, { better: 'less' }),
  )
  $('levels-used').textContent =
    'Envíos con red por nivel: ' + B.levels.map((n, i) => LEVELS[i] + ' ' + n).join(' · ') +
    '. Vuelos usados: ' + B.flights + '. Distancia recorrida: ' + fmt(B.km) + ' km.'
}

function ships() {
  const run = runs.net
  const head = ['Pedido', 'Producto', 'Destino', 'Origen', 'Nivel', 'Ruta', 'Llega', 'Plazo', 'Estado']
  const body = run.ships.map((s) => {
    const r = sc.requests[s.req]
    return [
      String(s.req + 1).padStart(2, '0'), units(s.units, s.product), place(s.to), s.from === s.to ? 'Stock propio' : place(s.from),
      LEVELS[s.level], s.legs.length ? [s.legs[0].from, ...s.legs.map((g) => g.to)].join(' → ') : '—',
      clock(s.arrival, sc.startHour), clock(r.deadline, sc.startHour),
      (s.onTime ? 'A tiempo' : 'Tarde') + (s.activity ? ' · actividad ×' + s.activity.toLocaleString('es-AR') : ''),
    ]
  })
  $('ships').replaceChildren(
    h('table', {},
      h('thead', {}, h('tr', {}, head.map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, body.map((row) => h('tr', {}, row.map((x) => h('td', {}, x))))),
    ),
  )
}

$('rules').append(
  ...[
    ['Aprobación del operador', RULES.approval],
    ['Del depósito a la terminal', RULES.pickup],
    ['Cierre de carga antes del vuelo (cabotaje / internacional)', [RULES.cutoffDomestic, RULES.cutoffIntl]],
    ['Escala mínima (cabotaje / internacional)', [RULES.connectDomestic, RULES.connectIntl]],
    ['Descarga en destino (cabotaje / internacional con despacho preparado)', [RULES.handlingDomestic, RULES.handlingIntl]],
    ['Última milla hasta el hospital', RULES.lastMile],
    ['Sin red: depósito nacional por logística estándar', RULES.baseDomestic],
    ['Sin red: importación por vía estándar', RULES.baseIntl],
  ].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, Array.isArray(v) ? v.map(duration).join(' / ') : duration(v)))),
  h('div', {}, h('dt', {}, 'Tramo por tierra (L0)'), h('dd', {}, 'menos de ' + RULES.groundKm + ' km, a ' + RULES.groundKmh + ' km/h')),
  h('div', {}, h('dt', {}, 'Reserva que conserva cada sede'), h('dd', {}, '20% de su stock inicial')),
)

function setMode(m) {
  mode = m
  $('mode-net').setAttribute('aria-pressed', String(m === 'net'))
  $('mode-base').setAttribute('aria-pressed', String(m === 'base'))
  paint()
}
$('mode-net').onclick = () => setMode('net')
$('mode-base').onclick = () => setMode('base')
$('zoom-in').onclick = () => map.zoomBy(1.4)
$('zoom-out').onclick = () => map.zoomBy(1 / 1.4)
$('zoom-fit').onclick = () => map.setFocus(sc.focus)
$('time').oninput = () => {
  t = +$('time').value
  paint()
}
function frame(now) {
  if (!playing) return
  const dt = Math.min(0.1, (now - last) / 1000)
  last = now
  t = Math.min(sc.horizon, t + dt * 60 * +$('speed').value)
  paint()
  if (t >= sc.horizon) return stop()
  requestAnimationFrame(frame)
}
function stop() {
  playing = false
  $('play').textContent = t >= sc.horizon ? '↺ Repetir' : '▶ Reproducir'
}
$('play').onclick = () => {
  if (playing) return stop()
  if (t >= sc.horizon) t = 0
  playing = true
  $('play').textContent = 'Ⅱ Pausa'
  last = performance.now()
  requestAnimationFrame(frame)
}

const fromHash = SCENARIOS.find((s) => '#' + s.id === location.hash)
choose(fromHash || SCENARIOS[0])
