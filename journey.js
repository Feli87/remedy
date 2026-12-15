import { sites } from './engine.js'
import { pairs } from './year.js'
export const regions = [
  ['América del Sur', [-60, -20], [0, 1, 2, 3, 4]],
  ['América del Norte', [-90, 34], [5, 6, 7]],
  ['África', [14, 4], [13, 14, 15, 16, 17, 18, 19]],
  ['Europa', [4, 47], [8, 9, 10, 11, 12]],
  ['Asia', [110, 23], [20, 21, 22, 23]],
  ['Oceanía', [160, -33], [24, 25, 26]],
  ['Antártida', [165, -71], [27]],
]
const $ = (id) => document.getElementById(id)
const fmt = (n) => n.toLocaleString('es-AR')
const names = [
  'Planificación',
  'Producción',
  'Reserva',
  'Transporte',
  'Recepción',
  'Uso final',
]
const city = (i) => sites[i][0]
export function coverage(days) {
  const totals = regions.map(() => ({ used: 0, demand: 0 }))
  return days.map((d) =>
    regions.map(([, , indexes], i) => {
      const t = totals[i]
      for (const k of indexes) {
        t.used += d.nodes[k].used
        t.demand += d.nodes[k].demand
      }
      return { ...t, rate: t.demand ? t.used / t.demand : 0 }
    }),
  )
}
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')
// Original section diagrams. The same moving crate connects the scenes.
function diagram(step, route) {
  const crate =
    '<g id="crate"><path fill="#f5f1e8" d="M0 0L36 -17 72 0 36 17Z"/><path fill="#d94e1f" d="M0 0V39L36 57V17Z"/><path fill="#9d3919" d="M36 17L72 0V39L36 57Z"/><path stroke="#f5f1e8" stroke-width="5" d="M17 17v20M9 23l17 8"/></g>'
  const plus =
    '<path stroke="#e85a2c" stroke-width="14" d="M0 -24V24M-24 0H24"/>'
  const truck =
    '<g id="truck"><path fill="#242321" d="M0 0h134v82H0z M134 30h47l26 29v23h-73z"/><path fill="#eee6d4" d="M149 40h26l14 16h-40Z"/><path stroke="#d94e1f" stroke-width="5" d="M0 72h207"/><circle cx="36" cy="87" r="16" fill="#121212"/><circle cx="171" cy="87" r="16" fill="#121212"/><g transform="translate(67 36) scale(.65)">' +
    plus +
    '</g></g>'
  const lines = repeat(
    7,
    (i) => '<path opacity=".23" d="M55 ' + (70 + i * 36) + 'H565"/>',
  )
  const clinic =
    '<g transform="translate(366 100)"><path fill="#242321" d="M0 0h157v172H0z"/><g transform="translate(78 40)">' +
    plus +
    '</g>' +
    repeat(
      8,
      (i) =>
        '<rect fill="#77756e" x="' +
        (16 + (i % 4) * 34) +
        '" y="' +
        (82 + Math.floor(i / 4) * 25) +
        '" width="20" height="12"/>',
    ) +
    '<path d="M60 172v-34h37v34"/></g>'
  const scenes = [
    lines +
      repeat(
        12,
        (i) =>
          '<rect x="' +
          (70 + i * 39) +
          '" y="' +
          (284 - [70, 98, 56, 112, 126, 90, 133, 164, 112, 124, 150, 182][i]) +
          '" width="24" height="' +
          [70, 98, 56, 112, 126, 90, 133, 164, 112, 124, 150, 182][i] +
          '" fill="' +
          (i > 8 ? '#e15b2b' : '#77766f') +
          '" stroke="none"/>',
      ) +
      '<path d="M60 214L555 106" stroke="#f5f1e8" stroke-width="3"/><g id="motion"><path d="M0 -38v76" stroke="#ff6532"/><circle r="6" fill="#ff6532" cy="0"/></g>',
    '<path fill="#242321" d="M54 246V113L139 65V113L224 65V113L309 65V113H360V246Z"/>' +
      repeat(
        9,
        (i) =>
          '<rect fill="#989487" x="' +
          (78 + i * 30) +
          '" y="135" width="16" height="32"/>',
      ) +
      '<rect x="60" y="250" rx="14" width="510" height="30"/>' +
      repeat(17, (i) => '<circle cx="' + (78 + i * 29) + '" cy="265" r="7"/>') +
      '<g id="motion"><use href="#crate"/></g>',
    repeat(
      2,
      (k) =>
        '<g transform="translate(' +
        (55 + 300 * k) +
        ' 60)"><path d="M0 220V0H203V220M0 104H203M0 216H203"/>' +
        repeat(
          k ? 2 : 4,
          (i) =>
            '<use href="#crate" x="' +
            (18 + (i % 2) * 90) +
            '" y="' +
            (40 + Math.floor(i / 2) * 112) +
            '"/>',
        ) +
        '</g>',
    ) + '<g id="motion"><use href="#crate"/></g>',
    route.road
      ? '<path d="M25 261H595M25 284H595" stroke-dasharray="14 6"/><g id="motion">' +
        truck +
        '</g>'
      : '<path stroke-dasharray="5 8" d="M60 260Q310 -100 560 260"/><path d="M26 276H116M505 276H595"/><g id="motion"><path fill="#f5f1e8" d="M65 0Q62 -6 50 -7L8 -8 -28 -59 -40 -59 -21 -7 -49 -5 -63 -23 -70 -23 -63 0 -70 23 -63 23 -49 5 -21 7 -40 59 -28 59 8 8 50 7Q62 6 65 0Z"/><circle fill="#e75b2d" r="6"/></g>',
    clinic + '<path d="M22 274H582"/><g id="motion">' + truck + '</g>',
    '<g transform="translate(-220 0)">' +
      clinic +
      '</g><use href="#crate" x="395" y="159"/><circle cx="430" cy="177" r="100" stroke="#645e56"/><g id="motion"><circle cx="430" cy="177" r="100" stroke="#ed612d" stroke-width="6" stroke-dasharray="628" transform="rotate(-90 430 177)"/></g>',
  ]
  return (
    '<defs>' +
    crate +
    '</defs><g fill="none" stroke="#aba697" stroke-width="1.4" stroke-linejoin="round">' +
    scenes[step] +
    '</g>'
  )
}
export function mountStory({ pause, seek, current, focus }) {
  let mode = 'globe',
    data,
    totals,
    baseline,
    route,
    step = 0,
    fraction = 0,
    frame = 0,
    time = 0
  const stop = () => {
    cancelAnimationFrame(frame)
    frame = 0
    $('narrate').textContent = '▶ Reproducir'
  }
  const toggle = () => {
    if (frame) stop()
    else {
      if (step === 5 && fraction >= 1) show(0)
      time = performance.now()
      $('narrate').textContent = 'Ⅱ Pausar'
      frame = requestAnimationFrame(tick)
    }
  }
  function tick(now) {
    fraction += Math.min(250, now - time) / (1000 * Number($('pace').value))
    time = now
    if (fraction >= 1) {
      fraction = 1
      move()
      if (step === 5) {
        stop()
        return
      }
      show(step + 1)
    }
    move()
    frame = requestAnimationFrame(tick)
  }
  function move() {
    const t = fraction,
      m = $('motion')
    if (!m) return
    const values = [
      [67 + t * 468, 212 - t * 102],
      [90 + t * 370, 192],
      [170 + t * 300, 152],
      route.road
        ? [40 + t * 324, 158]
        : [60 + t * 500, 260 - 720 * t * (1 - t)],
      [20 + 124 * t, 170],
    ]
    if (step === 5)
      m.firstElementChild.setAttribute(
        'stroke-dashoffset',
        628 *
          (1 - (t * route.trace.reduce((sum, x) => sum + x.used, 0)) / route.n),
      )
    else {
      const [x, y] = values[step]
      m.setAttribute(
        'transform',
        'translate(' +
          x +
          ' ' +
          y +
          ') rotate(' +
          (step === 3 && !route.road
            ? (Math.atan2(1440 * t - 720, 500) * 180) / Math.PI
            : 0) +
          ')',
      )
    }
    $('chapters').children[step].style.setProperty('--progress', t * 100 + '%')
  }
  function show(index) {
    step = index
    fraction = 0
    const r = route,
      d = data.days[r.day - 1],
      a = d.nodes[r.a.i],
      b = d.nodes[r.b.i],
      used = r.trace.reduce((s, t) => s + t.used, 0)
    const details = [
      [
        'Estimar la necesidad',
        'El simulador calcula la demanda de referencia de ' +
          city(b.i) +
          ' para este ciclo y descuenta la producción local.',
        r.reference - b.production,
        'unidades previstas sin cubrir',
      ],
      [
        'Preparar el lote',
        'La sede de ' +
          city(a.i) +
          ' produce para su zona. Solo puede ofrecer lo que excede la protección de origen.',
        a.production,
        'unidades producidas en origen',
      ],
      [
        'Proteger el origen',
        'Se reservan ' +
          fmt(Math.min(r.floor, a.production)) +
          ' unidades en ' +
          city(a.i) +
          '. El envío se limita por el excedente, la necesidad y el cupo de ' +
          fmt(r.capacity) +
          ' unidades.',
        r.n,
        'unidades asignadas',
      ],
      [
        r.road ? 'Salir por carretera' : 'Aprovechar un vuelo',
        city(a.i) +
          ' → ' +
          city(b.i) +
          '. El movimiento representa una conexión simulada, sin horarios comerciales ni contratación real.',
        r.cost,
        'USD de transporte simulado',
      ],
      [
        r.held ? 'Aislar la carga' : 'Recibir y verificar',
        r.held
          ? 'La incidencia de calidad impide incorporar la carga al inventario disponible.'
          : 'El control simulado libera la carga en ' +
            city(b.i) +
            '. La recepción por sí sola todavía no acredita consumo.',
        r.n - r.held,
        'unidades liberadas',
      ],
      [
        r.held ? 'Sigue en cuarentena' : 'Comprobar el uso',
        'Al cierre del día ' +
          r.end +
          ', del envío de ' +
          fmt(r.n) +
          ' unidades, ' +
          fmt(r.held) +
          ' siguen retenidas y ' +
          fmt(r.n - r.held - used) +
          ' vencieron sin uso. Cada unidad cuenta una sola vez.',
        used,
        'unidades del lote utilizadas',
      ],
    ]
    const [title, msg, value, unit] = details[step]
    $('chapter').textContent = title
    $('message').textContent = msg
    $('unit').textContent = unit
    $('amount').textContent = fmt(value)
    $('stepnum').textContent = '0' + (step + 1) + ' / 06　·　' + r.id
    $('scene').innerHTML = diagram(step, r)
    if (step === 5 && r.held)
      $('scene').insertAdjacentHTML(
        'beforeend',
        '<circle cx="430" cy="177" r="100" fill="none" stroke="#ed612d" stroke-width="5" stroke-dasharray="9 8"/>',
      )
    $('lotId').textContent =
      'Días ' + r.day + '–' + r.end + ' · ' + city(a.i) + ' → ' + city(b.i)
    $('chapters').innerHTML = names
      .map(
        (s, i) =>
          '<button aria-pressed="' +
          (i === step) +
          '" data-step="' +
          i +
          '">0' +
          (i + 1) +
          ' ' +
          s +
          '</button>',
      )
      .join('')
    $('prevChapter').disabled = step === 0
    $('nextChapter').disabled = step === 5
    move()
  }
  function pick(i, exact) {
    stop()
    const list = data.moves.filter((m) => m.a.i === pairs[i][0])
    route = exact || list.find((m) => m.day >= current().day) || list.at(-1)
    $('corridor').value = i
    $('story').classList.toggle('empty', !route)
    if (!route) {
      $('storyNote').textContent =
        'Sin envíos para este corredor. La protección de origen y el tamaño mínimo de caja dejan el saldo sin despachar. Probá una reserva menor o seleccioná otro corredor.'
      return
    }
    $('storyNote').textContent =
      'Diagramas ilustrativos sin escala. Las cifras corresponden al lote simulado. Se sigue un envío desde el día ' +
      route.day +
      ' hasta el cierre de su ciclo. El relato no modifica la fecha del globo.' +
      (i === 13 ? ' Base científica ficticia, sin itinerario real.' : '')
    show(0)
  }
  function update(d) {
    if (mode !== 'equity' || !totals) return
    const rows = totals[d.day - 1]
    const control = baseline[d.day - 1]
    const missing = control.reduce((sum,r)=>sum+r.demand-r.used,0)
    $('without').textContent = fmt(missing)
    $('withMoves').textContent = fmt(d.unmet)
    $('net').textContent = fmt(Math.abs(missing-d.unmet))
    $('deltaLabel').firstChild.nodeValue = missing < d.unmet ? 'Aumento neto' : 'Reducción neta'
    const losses = rows.flatMap((r,i)=>control[i].used > r.used ?
      [regions[i][0]+' ('+fmt(control[i].used-r.used)+' unidades menos)'] : [])
    $('loss').textContent = losses.length
      ? 'La cobertura empeora en '+losses.join(', ')+'.'
      : 'Hasta este día, ninguna región cubre menos demanda que sin traslados.'
    rows.forEach((r, i) => {
      const el = $('bars').children[i]
      el.style.setProperty('--share', 100 * r.rate + '%')
      el.querySelector('b').textContent =
        (100 * r.rate).toFixed(1).replace('.', ',') + ' %'
      el.querySelector('em').textContent = fmt(r.demand - r.used) + ' faltan'
    })
    const i = rows.reduce((k, r, j) => (r.rate < rows[k].rate ? j : k), 0)
    $('insight').textContent =
      'Día ' +
      d.day +
      ' · Menor cobertura proporcional en las sedes de ' +
      regions[i][0] +
      '. Se cubrieron ' +
      fmt(rows[i].used) +
      ' de ' +
      fmt(rows[i].demand) +
      ' unidades solicitadas.'
  }
  function switchMode(next, exact) {
    pause()
    stop()
    mode = next
    history.replaceState(null, '', '#' + (next === 'globe' ? 'map' : next))
    for (const b of document.querySelectorAll('[data-mode]'))
      b.setAttribute('aria-pressed', String(b.dataset.mode === mode))
    $('stage').hidden = mode !== 'globe'
    $('equity').hidden = mode !== 'equity'
    $('story').hidden = mode !== 'journey'
    $('region').hidden = mode !== 'globe'
    $('player').hidden = mode === 'journey'
    if (mode === 'journey')
      pick(
        exact
          ? pairs.findIndex(([i]) => i === exact.a.i)
          : +$('corridor').value,
        exact,
      )
    if (mode === 'globe') focus(regions[+$('region').value]?.[1] || [-25, 11])
    update(current())
  }
  for (const b of document.querySelectorAll('[data-mode]'))
    b.onclick = () => switchMode(b.dataset.mode)
  pairs.forEach(([a, b], i) =>
    $('corridor').add(new Option(city(a) + ' → ' + city(b), i)),
  )
  regions.forEach(([name], i) => {
    $('region').add(new Option(name, i))
    const el = document.createElement('button')
    el.innerHTML = '<span>' + name + '</span><div></div><b></b><em></em>'
    el.onclick = () => {
      $('region').value = i
      switchMode('globe')
      $('views').scrollIntoView()
    }
    $('bars').append(el)
  })
  $('region').onchange = () => {
    pause()
    focus(regions[+$('region').value]?.[1] || [-25, 11])
  }
  $('corridor').onchange = () => pick(+$('corridor').value)
  $('chapters').onclick = (e) => {
    if (e.target.dataset.step !== undefined) {
      stop()
      show(+e.target.dataset.step)
    }
  }
  $('prevChapter').onclick = () => {
    stop()
    show(step - 1)
  }
  $('nextChapter').onclick = () => {
    stop()
    show(step + 1)
  }
  $('narrate').onclick = toggle
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
  })
  return {
    watch: (r) => {
      switchMode('journey', r)
      $('views').scrollIntoView()
    },
    update,
    refresh: (d, base) => {
      data = d
      baseline = coverage(base.days)
      totals = coverage(d.days)
      if (mode === 'journey') pick(+$('corridor').value)
    },
  }
}
