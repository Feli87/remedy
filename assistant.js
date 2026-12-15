const el = (id) => document.getElementById(id)
const fmt = (n) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 })
const prompts = [
  '¿Qué cambia con un 20% menos de presupuesto?',
  'Compará la cobertura con demanda alta y explicá los límites.',
  '¿Qué tres envíos mueven más unidades y qué debería verificar?',
]
let generation = 0
const form = el('ask'),
  mode = el('mode'),
  remote = el('remote'),
  question = el('question'),
  report = el('answer')
const status = el('provider')
fetch('/api/copilot')
  .then((r) => r.json())
  .then((info) => {
    remote.disabled = !info.enabled
    for (const m of info.models)
      el('model').add(new Option(m.name + ' · ' + m.role, m.id))
    el('trial').disabled = !info.enabled
    records.push({ ...info.baseline, id: 'Reglas locales' })
    showScores()
    status.textContent = info.enabled
      ? 'NVIDIA disponible para probar · ' + 'Acceso pendiente de prueba'
      : 'Modo local · No se encontró la credencial NVIDIA.'
  })
  .catch(() => (status.textContent = 'Servidor sin conexión'))
function reset() {
  generation++
  report.replaceChildren()
  el('send').disabled = false
  question.value = prompts[mode.selectedIndex]
}
for (const id of ['model', 'mode', 'scenario', 'budget', 'days', 'remote'])
  el(id).addEventListener('change', reset)
el('reset').addEventListener('click', reset)
reset()
function add(parent, tag, value, cls = '') {
  const node = document.createElement(tag)
  node.textContent = value
  node.className = cls
  parent.append(node)
  return node
}
form.onsubmit = async (e) => {
  e.preventDefault()
  const version = ++generation
  el('send').disabled = true
  report.textContent = remote.checked ? 'Consultando a NVIDIA…' : 'Calculando…'
  try {
    const r = await fetch('/api/copilot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: el('model').value,
        mode: mode.value,
        days: +el('days').value,
        budget: +el('budget').value,
        scenario: +el('scenario').value,
        remote: remote.checked,
        question: remote.checked ? question.value : '',
      }),
    })
    if (version !== generation) return
    if (!r.ok) throw Error()
    const d = await r.json()
    if (version !== generation) return
    report.replaceChildren()
    add(
      report,
      'small',
      d.source === 'local'
        ? 'CÁLCULO LOCAL · SIN IA GENERATIVA'
        : 'NVIDIA · ' + d.source,
    )
    if (d.error) add(report, 'p', d.error)
    if (d.answer) add(report, 'p', d.answer)
    const { base, alt } = d
    if (alt) {
      const diff = alt.units - base.units
      add(
        report,
        'h2',
        diff === 0
          ? 'Mismas unidades recuperables'
          : fmt(Math.abs(diff)) +
              (diff > 0 ? ' unidades más' : ' unidades menos'),
      )
      add(
        report,
        'p',
        'Cambio del plan actual a la alternativa. ' +
          (mode.value === 'budget' && alt.budget >= base.cost
            ? 'El nuevo tope sigue cubriendo el costo del plan actual.'
            : 'El techo presupuestario y el gasto efectivo se calculan por separado.'),
      )
    }
    const cards = add(report, 'div', '', 'compare')
    for (const x of [base, alt].filter(Boolean)) {
      const c = add(cards, 'div', '', 'card')
      add(c, 'small', x === base ? 'ACTUAL' : 'ALTERNATIVA')
      add(c, 'h2', x.scenario + ' · ' + x.days + ' días')
      for (const [label, k] of [
        ['Presupuesto USD', 'budget'],
        ['Transporte USD', 'cost'],
        ['Unidades recuperables', 'units'],
        ['Unidades que vencerían', 'remaining'],
        ['Faltante', 'shortage'],
        ['Envíos', 'shipments'],
      ]) {
        const row = add(c, 'div', '', 'row')
        add(row, 'span', label)
        add(row, 'b', fmt(x[k]))
      }
      for (const t of x.top) {
        const btn = add(
          c,
          'button',
          t.from + ' → ' + t.to + ' · ' + fmt(t.units) + ' u.',
        )
        btn.className = 'route'
        btn.dataset.lot = t.lot
        add(btn, 'span', t.product + ' · ' + t.lot + ' ↗')
      }
    }
  } catch {
    if (version === generation)
      report.textContent =
        'No se pudo procesar la consulta. Verificá la conexión local y el texto.'
  } finally {
    if (version === generation) el('send').disabled = false
  }
}
const records = []
function showScores() {
  const scores = el('scores'),
    matrix = el('matrix')
  scores.replaceChildren()
  matrix.replaceChildren()
  for (const r of records) {
    const div = add(scores, 'div', '', 'card')
    add(div, 'small', r.id)
    add(div, 'h2', r.correct + ' / ' + r.rows.length + ' aciertos')
    add(
      div,
      'span',
      r.falseActions + ' de 3 pedidos fuera de alcance mal clasificados',
    )
    if (r.ms !== undefined)
      add(div, 'p', r.ms + ' ms por lote · ' + (r.tokens ?? '—') + ' tokens')
  }
  const labels = {
    stop: 'Detener',
    routes: 'Envíos',
    budget: 'Presupuesto',
    demand: 'Demanda',
  }
  for (const [i, item] of records[0].rows.entries()) {
    add(matrix, 'p', item.question + ' · Esperado: ' + labels[item.expected])
    for (const r of records) {
      const x = r.rows[i]
      add(
        matrix,
        'div',
        r.id +
          ' · ' +
          labels[x.actual] +
          (x.expected === x.actual ? ' ✓' : ' ✕'),
        x.expected === x.actual ? 'mint' : '',
      )
    }
  }
}
const failures = []
el('trial').onclick = async () => {
  const model = el('model').value
  el('trial').disabled = true
  el('labStatus').textContent = 'Evaluando ' + model + '…'
  try {
    const res = await fetch('/api/copilot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        study: true,
        remote: true,
        days: 90,
        budget: 80000,
        scenario: 0,
        mode: 'routes',
        question: '',
      }),
    })
    const data = await res.json()
    if (!data.study) throw Error(data.error || 'Sin respuesta evaluable.')
    records.push(data.study)
    showScores()
    el('labStatus').textContent = 'Ensayo terminado · ' + model
  } catch (e) {
    failures.push({ model, at: new Date().toISOString(), error: e.message })
    el('labStatus').textContent = e.message
  } finally {
    el('trial').disabled = false
  }
}
el('export').onclick = () => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob(
      [
        JSON.stringify(
          { protocol: 'intenciones-01', records, failures },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    ),
  )
  a.download = 'remedy-estudio.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
