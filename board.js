import { initialAir, airPlan, trial, disruptions } from './air.js'
const $ = (id) => document.getElementById(id)
const n = (v) => v.toLocaleString('es-AR', { maximumFractionDigits: 2 })
const clock = (t) =>
  String(Math.floor(t / 60)).padStart(2, '0') +
  ':' +
  String(t % 60).padStart(2, '0')
const cells = (items) =>
  '<tr>' + items.map((v) => '<td>' + v + '</td>').join('') + '</tr>'
const matrix = (headers, rows) =>
  '<div class="scrollboard"><table><thead><tr>' +
  headers.map((v) => '<th>' + v + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows.map(cells).join('') +
  '</tbody></table></div>'
const card = (title, value, desc) =>
  '<div class="card"><span>' +
  title +
  '</span><strong>' +
  n(value) +
  '</strong><p>' +
  desc +
  '</p></div>'
const names = ['Producción fija', 'Producción ajustada', 'Ajustada + vuelos']
const fields = Object.keys(initialAir)
for (const [key, list] of Object.entries({
  event: disruptions,
  buffer: [0, 5, 10, 15, 20],
  need: [600, 1200, 1800, 2400],
  reserve: [0, 500, 1000],
})) {
  list.forEach((v, i) =>
    $(key).add(
      new Option(
        key === 'event' ? v : n(v) + (key === 'buffer' ? ' %' : ' u.'),
        key === 'event' ? i : v,
      ),
    ),
  )
}
let run,
  enabled = false,
  version = 0
function render() {
  version++
  const settings = Object.fromEntries(fields.map((k) => [k, +$(k).value]))
  const d = airPlan(settings),
    weeks = trial(settings)
  run = {
    protocol: 'air-01',
    synthetic: true,
    seed: 24015,
    settings,
    incident: disruptions[settings.event],
    example: d,
    weeks,
  }
  const [fixed, adjusted, air] = d.strategies
  const harm = air.originGap - adjusted.originGap
  $('results').innerHTML =
    '<small>RESULTADO / UNA SEMANA SIMULADA</small><div class="cards">' +
    card('Faltante neto cubierto', d.net, 'unidades entre ambas sedes') +
    card('Usado en Córdoba', d.used, n(d.held) + ' unidades en cuarentena') +
    card(
      'Transporte incremental',
      'USD ' + n(d.cost),
      d.net > 0
        ? 'USD ' + n(d.cost / d.net) + ' por unidad neta'
        : 'Sin beneficio neto medible',
    ) +
    '</div><p class="' +
    (harm || d.held ? 'warn' : 'mint') +
    '">' +
    (harm
      ? 'Al trasladar el lote quedaron ' +
        n(harm) +
        ' unidades más sin cubrir en origen. Se descuentan del resultado.'
      : d.held
        ? 'El receptor aisló la carga. Ninguna unidad se cuenta como utilizada.'
        : !d.sent
          ? 'No se asignaron cajas. Revisá la reserva, los cupos y los horarios.'
          : 'El plan no aumentó el faltante en origen en este ejemplo.') +
    '</p>'
  $('flights').innerHTML = d.flights
    .map((f) =>
      cells([
        f.id,
        clock(f.cutoff),
        clock(f.dep),
        clock(f.arr),
        clock(f.delivery),
        f.kg + ' kg · ' + f.volume + ' L',
        f.reason || '<b class="mint">' + f.boxes + ' cajas</b>',
        n(f.cost),
      ]),
    )
    .join('')
  $('path').innerHTML =
    card('1 · Demanda prevista', d.prediction, 'unidades en Buenos Aires') +
    card('2 · Producción', d.planned, 'unidades tras redondear a cajas') +
    card(
      '3 · Asignación',
      d.sent,
      'unidades en ' + d.flights.filter((x) => x.boxes).length + ' vuelos',
    ) +
    card('4 · Recepción', d.sent, n(d.held) + ' retenidas por calidad') +
    card(
      '5 · Uso en destino',
      d.used,
      n(d.need - d.used) + ' aún faltan en Córdoba',
    )
  $('audit').innerHTML =
    '<p>La demanda observada en origen fue de ' +
    n(d.local) +
    ' unidades. Córdoba necesitaba ' +
    n(d.need) +
    '. La última columna suma los faltantes de ambas sedes.</p>' +
    matrix(
      [
        'Estrategia',
        'Producción',
        'Usado en origen',
        'Usado en destino',
        'Excedente en origen',
        'Cuarentena',
        'Faltante total',
      ],
      d.strategies.map((s, i) => [
        names[i],
        ...[s.produced, s.localUsed, s.used, s.extra, s.held, s.shortfall].map(
          n,
        ),
      ]),
    )
  const total = (fn) => weeks.reduce((s, w) => s + fn(w), 0)
  const count = weeks.filter(
    (w) => w.strategies[2].originGap > w.strategies[1].originGap,
  ).length
  const mae = (k) => total((w) => Math.abs(w[k] - w.local)) / weeks.length
  $('metrics').innerHTML =
    '<div class="cards">' +
    card(
      'Saldo neto acumulado',
      total((w) => w.net),
      'unidades adicionales cubiertas',
    ) +
    card(
      'Semanas con perjuicio local',
      count + ' / 52',
      'más faltantes tras reasignar',
    ) +
    card(
      'Error medio absoluto',
      mae('prediction'),
      'unidades · promedio móvil ' + n(mae('mean')),
    ) +
    '</div>' +
    matrix(
      [
        'Estrategia',
        'Producción',
        'Excedente',
        'Cuarentena',
        'Faltante en origen',
        'Faltante total',
      ],
      names.map((name, i) => [
        name,
        ...['produced', 'extra', 'held', 'originGap', 'shortfall'].map((k) =>
          n(total((w) => w.strategies[i][k])),
        ),
      ]),
    )
  $('response').textContent = enabled
    ? 'Listo para solicitar una explicación.'
    : 'Explicación remota inactiva. No hay credencial disponible.'
  $('explain').disabled = !enabled
}
function reset() {
  for (const key of fields) $(key).value = initialAir[key]
  render()
}
$('settings').onchange = render
$('restore').onclick = reset
$('evidence').onclick = () => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(run, null, 2)], { type: 'application/json' }),
  )
  a.download = 'remedy-corredor.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
reset()
fetch('/api/copilot')
  .then((r) => r.json())
  .then((x) => {
    for (const m of x.models) $('model').add(new Option(m.name, m.id))
    enabled = x.enabled
    render()
  })
  .catch(
    () => ($('response').textContent = 'Servidor de análisis no disponible.'),
  )
$('model').onchange = render
$('explain').onclick = async () => {
  const v = ++version
  $('explain').disabled = true
  $('response').textContent = 'Consultando…'
  try {
    const r = await fetch('/api/copilot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        remote: true,
        model: $('model').value,
        question: '',
        air: run.settings,
      }),
    })
    const x = await r.json()
    if (version === v)
      $('response').textContent = x.answer
        ? x.source + ' · Interpretación para revisar\n' + x.answer
        : x.error || 'Sin respuesta del modelo.'
  } catch {
    if (version === v) $('response').textContent = 'Error de conexión.'
  } finally {
    if (version === v) $('explain').disabled = !enabled
  }
}
