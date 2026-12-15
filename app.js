import { plan, sites, products, scenarios } from './engine.js'
import { globe } from './globe.js'
const $ = (id) => document.getElementById(id),
  num = (n) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 }),
  usd = (n) => 'USD ' + num(n)
const options = (id, items) =>
  ($(id).innerHTML = items
    .map((x, i) => '<option value="' + i + '">' + x + '</option>')
    .join(''))
options('scenario', scenarios)
options('country', ['Todas las sedes', ...sites.map((s) => s[1]+' · '+s[0])])
options('product', ['Todos los productos', ...products])
let data,
  active = false,
  chosen = -1,
  view = 'home',
  filtered = [],
  draw = () => {}
const row = (a, b) =>
  '<div class="row"><span>' + a + '</span><b>' + b + '</b></div>'
const action = (name, label) =>
  '<button class="cta" data-action="' +
  name +
  '">' +
  label +
  ' <span>→</span></button>'
function modal(html) {
  $('details').innerHTML = html
  document.querySelector('dialog').showModal()
  document.querySelector('dialog').scrollTop = 0
}
const days = () => +$('days').value
const lotLink = (l) => '<button data-lot="' + l.id + '">' + l.id + ' ↗</button>'
function routeButton(r, k) {
  return (
    '<button class="route ' +
    (k === chosen ? 'chosen' : '') +
    '" data-route="' +
    k +
    '">' +
    sites[r.a.i][0] +
    ' → ' +
    sites[r.b.i][0] +
    '<span>' +
    r.a.name +
    ' · <b>' +
    num(r.n) +
    ' u.</b> · ' +
    r.eta +
    ' días</span></button>'
  )
}
function render() {
  const d = data
  for (const id of ['home', 'stock', 'impact', 'copilot'])
    $(id).hidden = view !== id
  document
    .querySelectorAll('[data-view]')
    .forEach((el) => el.classList.toggle('on', el.dataset.view === view))
  if (view === 'copilot') return
  if (view === 'home') {
    $('summary').innerHTML =
      '<small>01 / PANORAMA MUNDIAL</small><h1>' +
      (active ? 'Plan de<br>envíos' : 'Antes de que<br>venzan.') +
      '</h1><p>' +
      (active
        ? 'Propuesta simulada según demanda, plazos y presupuesto.'
        : 'Detectá excedentes y encontrá dónde podrían utilizarse a tiempo.') +
      '</p><strong class="big ' +
      (active ? 'mint' : '') +
      '">' +
      num(active ? d.saved : d.risk) +
      '</strong><span>' +
      (active ? 'unidades recuperables' : 'unidades en riesgo') +
      '</span><span class="hint">' +
      (active
        ? usd(d.cost) + ' de transporte'
        : '28 sedes · 224 lotes · ' + days() + ' días') +
      '</span>' +
      action(
        active ? 'impact' : 'run',
        active ? 'Comparar impacto' : 'Optimizar distribución',
      )
    $('panel').innerHTML = active
      ? '<small>PROPUESTA / ' +
        d.routes.length +
        ' ENVÍOS</small><h2>Mayores traslados</h2>' +
        (d.routes.length
          ? d.routes.slice(0, 4).map(routeButton).join('') +
            '<button class="mint" data-action="all">Ver todas las rutas ↗</button>'
          : '<p>Sin presupuesto disponible. Aumentalo para habilitar traslados.</p>')
      : '<small>MODELO LOCAL / ' +
        days() +
        ' DÍAS</small><h2>Excedentes previstos</h2>' +
        [...d.lots]
          .sort((a, b) => b.excess - a.excess)
          .slice(0, 4)
          .map(
            (l) =>
              '<button class="route" data-lot="' +
              l.id +
              '">' +
              sites[l.i][0] +
              ' ↗<span>' +
              l.name +
              ' · <b>' +
              num(l.excess) +
              ' u.</b> · ' +
              l.expiry +
              ' días</span></button>',
          )
          .join('') +
        '<button class="mint" data-action="stock">Explorar inventario ↗</button>'

    document.querySelector('.legend').innerHTML =
      '<span><i class="orange"></i>' +
      (active && d.routes.length ? 'Emisor neto' : 'Excedente neto') +
      '</span><span><i></i>' +
      (active && d.routes.length ? 'Resto de la red' : 'Resto de la red') +
      '</span><span>↔ Girar</span>'
    draw(active ? d.routes : [], chosen, false, d.lots)
  } else if (view === 'stock') {
    filtered = d.lots.filter(
      (l) =>
        (!+$('country').value || l.i === +$('country').value - 1) &&
        (!+$('product').value || l.p === +$('product').value - 1),
    )
    $('table').innerHTML =
      '<table><thead><tr>' +
      [
        'Lote',
        'Sede',
        'Producto',
        'Existencias',
        'Vence en',
        'Demanda/día',
        'En riesgo',
        'Faltante',
      ]
        .map((t) => '<th>' + t + '</th>')
        .join('') +
      '</tr></thead><tbody>' +
      filtered
        .map(
          (l) =>
            '<tr>' +
            [
              lotLink(l),
              sites[l.i][0],
              l.name,
              num(l.stock),
              l.expiry + ' días',
              num(l.daily),
              num(l.excess),
              num(l.need),
            ]
              .map((t) => '<td>' + t + '</td>')
              .join('') +
            '</tr>',
        )
        .join('') +
      '</tbody></table>'
  } else {
    const card = (name, base) =>
      '<div class="card">' +
      name +
      '<strong>' +
      num(base - d.saved) +
      '</strong>Sin traslado · ' +
      num(base) +
      '<div class="bar"></div>Con traslado · ' +
      num(base - d.saved) +
      '<div class="bar after" style="width:' +
      (base ? 100 * (1 - d.saved / base) : 0) +
      '%"></div></div>'
    $('impact').innerHTML =
      '<small>03 / COMPARACIÓN SIMULADA</small><h1>' +
      num(d.saved) +
      ' unidades recuperables</h1><p>En ' +
      days() +
      ' días, el plan cubriría el ' +
      num((100 * d.saved) / d.gap) +
      '% del faltante inicial y evitaría el ' +
      num(d.risk ? (100 * d.saved) / d.risk : 0) +
      '% del vencimiento previsto.</p><div class="cards">' +
      card('Unidades que vencerían', d.risk) +
      card('Demanda sin cubrir', d.gap) +
      '<div class="card">Transporte estimado<strong>' +
      usd(d.cost) +
      '</strong>' +
      row('Movimientos', d.routes.length) +
      row('Por unidad', d.saved ? usd(d.cost / d.saved) : 'Sin envíos') +
      '</div></div><p>El filtro orientativo de un año de vida útil al llegar dejaría fuera todas las rutas de esta simulación de corto plazo. <a href="/estudio.html">Ver alcance y excepciones</a>.</p><p>El cálculo supone que cada unidad reasignada se consume a tiempo. El costo incluye solo transporte ficticio. No se estiman vidas salvadas ni ahorro financiero neto.</p>' +
      action('home', 'Inspeccionar el mapa')
  }
}
function recalc() {
  data = plan({
    scenario: +$('scenario').value,
    days: days(),
    budget: +$('budget').value,
  })
  chosen = -1
  render()
}
function lot(l) {
  const max = Math.max(...l.history, l.daily)
  modal(
    '<small>' +
      l.id +
      ' / ' +
      sites[l.i][1] +
      '</small><h2>' +
      l.name +
      ' · ' +
      sites[l.i][0] +
      '</h2>' +
      row('Inventario', num(l.stock)) +
      row('Vencimiento', 'Día ' + l.expiry) +
      row('Excedente en riesgo', num(l.excess)) +
      row('Faltante previsto', num(l.need)) +
      '<p>Demanda media diaria de las últimas 12 semanas simuladas. La barra naranja muestra la previsión ajustada al escenario.</p><div class="series">' +
      [...l.history, l.daily]
        .map(
          (v) =>
            '<span title="' +
            v +
            '" style="height:' +
            (100 * v) / max +
            '%"></span>',
        )
        .join('') +
      '</div>' +
      row('Previsión diaria', num(l.daily)) +
      '<p>Una regresión lineal ajustada a los 12 valores predice la próxima semana. Mantenemos esa tasa durante ' +
      days() +
      ' días.</p>' +
      (active
        ? row('Salidas sugeridas', num(l.excess - l.left)) +
          row('Entradas sugeridas', num(l.need - l.gap))
        : '') +
      action('method', 'Cómo se calcula'),
  )
}
function route(k) {
  chosen = k
  const r = data.routes[k]
  view = 'home'
  render()
  modal(
    '<small>PROPUESTA ' +
      (k + 1) +
      ' / ' +
      r.a.id +
      '</small><h2>' +
      sites[r.a.i][0] +
      ' → ' +
      sites[r.b.i][0] +
      '</h2><strong class="big mint">' +
      num(r.n) +
      '</strong>' +
      r.a.name +
      ' · unidades simuladas<p>El origen tiene ' +
      num(r.a.excess) +
      ' unidades en riesgo. La sede receptora prevé un faltante total de ' +
      num(r.b.need) +
      '. Se asignan solo unidades que podrían usarse entre la llegada y el vencimiento.</p>' +
      row('Distancia directa', num(r.km) + ' km') +
      row('Llegada estimada', 'Día ' + r.eta) +
      row('Vencimiento', 'Día ' + r.a.expiry) +
      row('Transporte', usd(r.cost)) +
      row('Lote de origen', lotLink(r.a)) +
      row('Sede receptora', lotLink(r.b)) +
      '<p>Simulación logística. No alcanza el umbral general de un año de vida útil al arribo para donaciones según la guía OMS de 2010. Las excepciones no se modelan. Revisión humana pendiente. No hay verificación regulatoria, clínica ni de calidad.</p>',
  )
}
function method() {
  modal(
    '<small>REMEDY / LABORATORIO LOCAL</small><h2>Cómo leer esta simulación</h2><p>28 sedes ficticias, ocho productos y un lote por producto y sede. Cada unidad representa una presentación idéntica ficticia. No son inventarios oficiales ni recomendaciones de uso. Proyecto independiente sin vinculación con la ONU.</p><h2>1 · Pronóstico</h2><p>Regresión lineal local sobre doce semanas sintéticas. Sin reposición, las existencias que sobran al vencer dentro del horizonte se clasifican en riesgo. La demanda que no se puede cubrir día a día constituye el faltante.</p><h2>2 · Asignación</h2><p>Heurística por vencimiento más cercano y luego menor costo. Se conserva la demanda propia y se respeta la capacidad diaria del destino. No garantiza el óptimo global. El viaje toma dos días más uno por cada 1.450 km iniciados. Cada unidad cuesta 4 centavos de dólar más uno por cada 1.000 km iniciados.</p><p>El escenario limitado excluye distancias mayores a 3.500 km. El exceso de producción sube el stock 45%. El mapa resume hasta 15 rutas principales. En naranja aparecen sedes con más unidades enviadas que recibidas. Sin rutas se compara el excedente con el faltante.</p><h2>3 · Límites</h2><p>Se presupone compatibilidad, disponibilidad y autorización. Sin aduana, cadena de frío, reservas de seguridad ni validación farmacéutica. No utilizar para tomar decisiones reales. Tierra basada en Natural Earth vía world-atlas (110m).</p>',
  )
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('button')
  if (!el) return
  const { action, view: v, route: k, lot: id } = el.dataset
  if (id) return lot(data.lots.find((l) => l.id === id))
  if (k !== undefined) return route(+k)
  if (el.id === 'about' || el.id === 'method' || action === 'method')
    return method()
  if (action === 'all')
    return modal(
      '<small>PLAN / ' +
        data.routes.length +
        ' MOVIMIENTOS</small><h2>Todas las rutas</h2><div class="scroll">' +
        data.routes.map(routeButton).join('') +
        '</div>',
    )
  if (action || v) {
    view = v || (action === 'run' ? 'home' : action)
    if (view === 'impact' || action === 'run') active = true
    render()
    window.scrollTo(0, 0)
  }
})
for (const k of ['days', 'scenario', 'budget']) $(k).onchange = recalc
for (const k of ['country', 'product']) $(k).onchange = render
$('reset').onclick = () => {
  for (const k of ['country', 'product', 'scenario']) $(k).value = 0
  $('days').value = 90
  $('budget').value = 80000
  active = false
  view = 'home'
  draw([], -1, true)
  recalc()
}
$('csv').onclick = () => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([
      '\ufeffLote;Sede;Producto;Stock;Dias hasta vencer;Demanda diaria;Riesgo;Faltante\n' +
        filtered
          .map((l) =>
            [
              l.id,
              sites[l.i][0],
              l.name,
              l.stock,
              l.expiry,
              l.daily,
              l.excess,
              l.need,
            ].join(';'),
          )
          .join('\n'),
    ]),
  )
  a.download = 'remedy-simulado.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 500)
}
if (location.hash === '#lab') view = 'copilot'
recalc()
if (location.hash === '#lab') $('lab').scrollIntoView()
draw = await globe($('earth'), (i) => {
  view = 'stock'
  $('country').value = i + 1
  $('product').value = 0
  render()
})
render()
