import { mountStory } from './journey.js'
import { evaluate, titles } from './director.js'
import { year, events, airports } from './year.js'
import { sites } from './engine.js'
import { globe } from './globe.js'
const $ = (id) => document.getElementById(id)
const n = (x) => x.toLocaleString('es-AR')
const row = (label, v) =>
  '<div class="row"><span>' + label + '</span><b>' + n(v) + '</b></div>'
function table(head, rows) {
  return (
    '<div class="gridtable"><table><thead><tr>' +
    head.map((h) => '<th>' + h + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        (values) =>
          '<tr>' +
          values.map((x) => '<td>' + n(x) + '</td>').join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table></div>'
  )
}
const city = (i) => sites[i][0]
events.forEach((e, i) => $('event').add(new Option(e, i)))
sites.forEach((s, i) => $('site').add(new Option(s[0], i)))
let data,
  base,
  pos = 0.48,
  playing = false,
  last = 0,
  displayed = -1,
  draw = () => {},
  selected = -1
const current = () => data.days[Math.min(364, Math.floor(pos))]
function inventory() {
  const d = current().nodes[+$('site').value]
  $('inventory').innerHTML = table(
    [
      'Inicio',
      'Producción',
      'Salida',
      'Ingreso liberado',
      'Retenido aparte',
      'Uso',
      'Vencido',
      'Cierre',
      'Faltante',
    ],
    [
      [
        d.opening,
        d.production,
        d.sent,
        d.received,
        d.held,
        d.used,
        d.expired,
        d.closing,
        d.demand - d.used,
      ],
    ],
  )
}
let views
function paint() {
  const d = current()
  if (d.day !== displayed) {
    displayed = d.day
    monitor(d)
    views?.update(d)
    selected = -1
    $('day').value = d.day
    $('date').textContent =
      'Día ' +
      d.day +
      ' / 365 · ' +
      new Date(Date.UTC(2027, 0, d.day)).toLocaleDateString('es-AR', {
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC',
      })
    $('kpi').innerHTML =
      '<strong class="mint">' +
      n(d.used - base.days[d.day - 1].used) +
      '</strong><p>Usos adicionales acumulados</p>' +
      row('Stock al cierre', d.stock) +
      row('Faltante acumulado', d.unmet) +
      row('Vencido acumulado', d.waste) +
      row('En cuarentena', d.held)
    $('legs').innerHTML =
      d.legs
        .map(
          (r, i) =>
            '<button class="route" data-leg="' +
            i +
            '">' +
            (r.road ? '▪ ' : '✈ ') +
            airports[r.a.i] +
            ' → ' +
            airports[r.b.i] +
            ' · ' +
            n(r.n) +
            ' u.<span>' +
            city(r.a.i) +
            ' → ' +
            city(r.b.i) +
            '</span><span>' +
            (r.held ? 'En cuarentena' : 'Ver trazabilidad ↗') +
            '</span></button>',
        )
        .join('') || '<p>Sin despachos. Continúa el consumo de existencias.</p>'
    $('count').textContent =
      d.legs.length + ' / ' + n(d.legs.reduce((s, l) => s + l.n, 0)) + ' u.'
    $('note').textContent =
      +$('event').value && d.day >= 121 && d.day <= 180
        ? 'Incidente activo · ' + events[+$('event').value].split(' ·')[0]
        : 'Datos ficticios · Seleccioná un envío para seguir el lote.'
    inventory()
  }
  if (!$('stage').hidden)
    draw(d.legs, selected, false, [], pos >= 365 ? 1 : pos % 1, false)
}
function pause() {
  playing = false
  $('play').textContent = pos >= 365 ? '↺ Repetir' : '▶ Reproducir'
}
function seek(day) {
  pos = Math.max(1, Math.min(day, 365)) - 0.52
  pause()
  selected = -1
  paint()
}
function tick(now) {
  if (!playing) return
  if (now - last >= 40) {
    pos = Math.min(
      365,
      pos + (Math.min(250, now - last) * Number($('speed').value)) / 1000,
    )
    last = now
    if (+$('event').value && displayed < 121 && pos >= 120) {
      seek(121)
      $('note').textContent =
        'Pausa automática por incidente. Elegí Evaluar decisiones o reanudá la reproducción.'
      return
    }
    paint()
    if (pos >= 365) pause()
  }
  if (playing) requestAnimationFrame(tick)
}
$('play').onclick = () => {
  if (playing) return pause()
  if (pos >= 365) pos = 0
  playing = true
  last = performance.now()
  $('play').textContent = 'Ⅱ Pausar'
  requestAnimationFrame(tick)
}
$('day').oninput = () => seek(+$('day').value)
$('back').onclick = () => seek(current().day - 1)
$('next').onclick = () => seek(current().day + 1)
$('site').onchange = () => {
  pause()
  inventory()
}
$('compare').onclick = () => {
  pause()
  $('balance').scrollIntoView()
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
for (let i = 0; i < 12; i++) {
  const btn = document.createElement('button')
  btn.textContent = 'ENE FEB MAR ABR MAY JUN JUL AGO SEP OCT NOV DIC'.split(
    ' ',
  )[i]
  btn.onclick = () =>
    seek(1 + (Date.UTC(2027, i, 1) - Date.UTC(2027, 0, 1)) / 86400000)
  $('months').append(btn)
}
$('legs').onclick = (e) => {
  const button = e.target.closest('[data-leg]')
  if (!button) return
  pause()
  selected = +button.dataset.leg
  const d = current(),
    r = d.legs[selected],
    a = d.nodes[r.a.i],
    b = d.nodes[r.b.i]
  draw(d.legs, selected, false, [], pos % 1, true)
  $('detail').innerHTML =
    '<small>' +
    r.id +
    ' · DÍA ' +
    r.day +
    '</small><h2>' +
    city(a.i) +
    ' → ' +
    city(b.i) +
    '</h2><p>' +
    (r.road
      ? 'Camión directo'
      : 'Retiro → ' +
        airports[a.i] +
        ' → vuelo → ' +
        airports[b.i] +
        ' → entrega') +
    '</p>' +
    row('Cupo', r.capacity) +
    row('Retiro en origen', r.n) +
    row('Recepción liberada', r.n - r.held) +
    row('Cuarentena', r.held) +
    row('Transporte USD', r.cost) +
    '<p>Seguimiento completo del lote hasta el día ' +
    r.end +
    ', incluida la proyección posterior al despacho.</p>' +
    table(
      ['Día', 'Uso', 'Saldo', 'Vencido'],
      r.trace.map((t) => [t.day, t.used, t.remaining, t.expired]),
    ) +
    '<button class="cta" id="watchLot">Ver viaje del lote →</button><button id="follow">Ver cierre en destino →</button>'
  const modal = document.querySelector('dialog')
  $('watchLot').onclick = () => {
    modal.close()
    views.watch(r)
  }
  $('follow').onclick = () => {
    modal.close()
    $('site').value = b.i
    seek(r.end)
    inventory()
    $('ledger').scrollIntoView()
  }
  modal.showModal()
  modal.scrollTop = 0
}
function calculate(day) {
  const i = +$('event').value,
    reserve = parseInt($('reserve').value)
  data = year(i, reserve, true, decisions)

  base = year(i, reserve, false)
  const a = data.days[364],
    b = base.days[364]
  $('annual').innerHTML =
    table(
      [
        'Estrategia',
        'Producción',
        'Uso',
        'Faltante',
        'Vencido',
        'Retenido',
        'Stock final',
        'Transporte USD',
      ],
      [b, a].map((d, i) => [
        i ? 'Con red' : 'Sin traslados',
        d.made,
        d.used,
        d.unmet,
        d.waste,
        d.held,
        d.stock,
        d.cost,
      ]),
    ) +
    '<p>Con ' +
    data.moves.length +
    ' envíos, el consumo simulado cambia en ' +
    n(a.used - b.used) +
    ' unidades. La diferencia de vencimientos es de ' +
    n(b.waste - a.waste) +
    ' unidades. Una retención de calidad no equivale a uso.</p>'
  displayed = -1
  seek(day ?? (i ? 121 : 1))
  views?.refresh(data, base)
  views?.update(current())
}
$('event').onchange = restart
$('reserve').onchange = () => {
  const day = current().day
  restart()
  seek(day)
}
$('export').onclick = () => {
  pause()
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify({
          simulation: true,
          protocol: 'year-02',
          decisions,
          log,
          scenario: events[+$('event').value],
          reservePercent: parseInt($('reserve').value),
          sites,
          airports,
          days: data.days,
          control: base.days,
        }),
      ],
      { type: 'application/json' },
    ),
  )
  a.download = 'remedy-365.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
const log = [],
  decisions = []
let proposal = null,
  run = 1,
  epoch = 0,
  remoteReady = false
function params() {
  return {
    event: +$('event').value,
    reserve: parseInt($('reserve').value),
    day: current().day,
    decisions: decisions.map((d) => ({ ...d })),
  }
}
function record(action, policy = null) {
  log.push({
    seq: log.length + 1,
    run,
    action,
    policy,
    at: new Date().toISOString(),
    ...params(),
    comparison: proposal,
  })
  $('history').innerHTML = table(
    ['Registro', 'Corrida', 'Día', 'Acción', 'Opción'],
    log
      .slice(-6)
      .reverse()
      .map((x) => [x.seq, x.run, x.day, x.action, titles[x.policy] || '—']),
  )
}
function monitor(d) {
  const lastDecision = decisions.at(-1)
  const active = lastDecision && lastDecision.start + 13 > d.day
  const incident = +$('event').value && d.day >= 121 && d.day <= 180
  const unavailable = active || d.day === 365
  const message = incident ? events[+$('event').value] : 'Operación habitual'
  const unmet = d.nodes.reduce((s, x) => s + x.demand - x.used, 0)
  $('signal').textContent =
    'Día ' +
    d.day +
    ' · ' +
    message +
    '. Faltante de hoy: ' +
    n(unmet) +
    ' unidades. ' +
    (d.policy === 'normal' ? 'Regla base.' : titles[d.policy] + '. ') +
    (d.day === 365
      ? ' Fin de simulación.'
      : active
        ? ' Próxima revisión en el día ' +
          Math.min(365, lastDecision.start + 13) +
          '.'
        : '')
  $('preview').disabled = !!unavailable
  $('undo').disabled = !decisions.length
  $('notice').textContent = ''
  if (proposal) {
    proposal = null
    epoch++
    $('advice').hidden = true
  }
}
function preview() {
  pause()
  if ($('preview').disabled) return
  const p = evaluate(params())
  proposal = p
  epoch++
  $('notice').textContent = ''
  $('advice').hidden = false
  const best = p.rows.find((r) => r.policy === p.suggested),
    base = p.rows[0]
  $('forecast').innerHTML =
    '<small>PROPUESTA LOCAL · DÍAS ' +
    (p.day + 1) +
    '–' +
    p.end +
    '</small><h2>' +
    best.title +
    '</h2><p>Proyección hasta el día ' +
    p.until +
    ' frente al plan actual. ' +
    n(base.unmet - best.unmet) +
    ' unidades menos de faltante, ' +
    n(base.held - best.held) +
    ' menos retenidas y ' +
    n(best.cost - base.cost) +
    ' USD de variación en transporte.</p>' +
    table(
      [
        'Opción',
        'Faltante total',
        'En origen',
        'Retenido',
        'Vencido',
        'USD',
        'Evaluación',
      ],
      p.rows.map((r) => [
        r.title,
        r.unmet,
        r.origin,
        r.held,
        r.waste,
        r.cost,
        !r.safe ? 'Bloqueada' : r === best ? 'Sugerida' : 'Alternativa',
      ]),
    )
  $('policy').replaceChildren(
    ...p.rows.map((r) => new Option(r.title, r.policy)),
  )
  $('policy').value = p.suggested
  $('explain').disabled = !remoteReady
  $('reason').textContent = remoteReady
    ? 'Se requiere una consulta para verificar el modelo.'
    : 'Sin credencial disponible. Análisis local activo.'
  check()
  record('Evaluación', p.suggested)
}
function check() {
  const r = proposal.rows.find((x) => x.policy === $('policy').value)
  const b = proposal.rows[0]
  const delta = (k) => (r[k] > b[k] ? '+' : '') + n(r[k] - b[k])
  $('delta').textContent =
    'Cambio de la opción seleccionada frente al plan. Faltante ' +
    delta('unmet') +
    ' · Vencido ' +
    delta('waste') +
    ' · Retenido ' +
    delta('held') +
    ' · Transporte USD ' +
    delta('cost') +
    '. ' +
    (r.waste > b.waste
      ? 'Atención: aumentan los vencimientos. Una retención no equivale a un descarte.'
      : '')
  $('accept').disabled = !r.safe || r.policy === 'normal'
  $('risk').textContent = r.safe
    ? r.policy === 'normal'
      ? 'Mantener el plan no requiere intervención.'
      : 'Se aplicará solo en esta simulación desde el próximo día.'
    : 'Bloqueada. ' +
      (r.harm.length
        ? 'Aumenta el faltante en ' + r.harm.map(city).join(', ') + '. '
        : '') +
      (r.held > proposal.rows[0].held ? 'Aumenta las retenciones.' : '')
}
$('policy').onchange = check
$('review').onclick = () => {
  pause()
  if (!$('preview').disabled) preview()
  $('director').scrollIntoView()
}
$('preview').onclick = preview
$('incident').onclick = () => {
  $('event').value = 3
  $('reserve').value = '10%'
  restart()
  preview()
  $('director').scrollIntoView()
}
$('accept').onclick = () => {
  if (!proposal || proposal.day !== current().day) return
  const policy = $('policy').value
  if (
    !proposal.rows.some(
      (r) => r.policy === policy && r.safe && policy !== 'normal',
    )
  )
    return
  const day = proposal.day
  decisions.push({ start: day + 1, policy })
  record('Aplicada', policy)
  calculate(day + 1)
  $('notice').textContent =
    titles[policy] +
    ' aplicada desde el día ' +
    (day + 1) +
    '. El balance anual ya refleja el cambio.'
}
$('reject').onclick = () => {
  if (!proposal) return
  record('Descartada', $('policy').value)
  monitor(current())
  $('notice').textContent = 'Descartada. La simulación se mantiene sin cambios.'
}
$('undo').onclick = () => {
  if (!decisions.length) return
  pause()
  const last = decisions.pop()
  record('Deshecha', last.policy)
  calculate(last.start - 1)
  $('notice').textContent =
    'Restaurado el plan anterior al día ' + last.start + '.'
}
function restart() {
  decisions.length = 0
  run++
  calculate()
  record('Nueva corrida')
  $('notice').textContent =
    'Nueva corrida. El registro conserva las pruebas anteriores.'
}
$('download').onclick = () => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          { protocol: 'director-01', simulation: true, log, current: params() },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    ),
  )
  a.download = 'remedy-decisiones.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
fetch('/api/copilot')
  .then((r) => r.json())
  .then((info) => {
    for (const m of info.models) $('llm').add(new Option(m.name, m.id))
    remoteReady = info.enabled
    $('explain').disabled = !remoteReady
    if (remoteReady)
      $('reason').textContent = 'Acceso pendiente de verificación.'
  })
  .catch(() => {
    $('reason').textContent = 'Proveedor no disponible.'
  })
$('explain').onclick = async () => {
  if (!proposal || !remoteReady) return
  const id = ++epoch
  $('explain').disabled = true
  $('reason').textContent = 'Consultando…'
  try {
    const response = await fetch('/api/copilot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: $('llm').value,
        question: '',
        remote: true,
        director: params(),
      }),
    })
    const x = await response.json()
    if (id !== epoch) return
    $('reason').textContent = x.answer
      ? x.source + ' · Lectura para revisar. ' + x.answer
      : x.error || 'Sin respuesta disponible.'
    record(x.answer ? 'Lectura NVIDIA' : 'Sin lectura')
    log.at(-1).explanation = $('reason').textContent
  } catch {
    if (id === epoch) $('reason').textContent = 'Error de conexión.'
  } finally {
    if (id === epoch) $('explain').disabled = false
  }
}

calculate()
views = mountStory({
  pause,
  seek,
  current,
  focus: (camera) =>
    draw(current().legs, -1, false, [], pos % 1, false, camera),
})
views.refresh(data, base)
views.update(current())
record('Inicio')
function openView() {
  const mode = { journey: 'journey', equity: 'equity', map: 'globe' }[
    location.hash.slice(1)
  ]
  if (typeof mode === 'string') {
    document.querySelector('[data-mode=' + mode + ']').click()
    $('views').scrollIntoView()
  }
}
window.addEventListener('hashchange', openView)
openView()
if (location.hash === '#director') {
  preview()
  $('director').scrollIntoView()
}
draw = await globe($('planet'), (i) => {
  pause()
  $('site').value = i
  inventory()
  $('ledger').scrollIntoView()
})
paint()
