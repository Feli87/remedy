export const models = [
  [
    'nvidia/nemotron-3.5-lightning-30b-a3b',
    'Nemotron 3.5 Lightning',
    'Clasificación',
  ],
  ['nvidia/nemotron-3.5-bolt-e4b', 'Nemotron 3.5 Bolt', 'Prueba de latencia'],
  [
    'nvidia/nemotron-3-ultra-550b-a55b',
    'Nemotron 3 Ultra',
    'Análisis complejo',
  ],
  [
    'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
    'Nemotron 3 Nano Omni',
    'Explicación',
  ],
  [
    'nvidia/nemotron-3.5-super-vl-120b-a12b',
    'Nemotron 3.5 Super VL',
    'Comprensión de texto',
  ],
  ['google/gemma-3-12b-it', 'Gemma 3 12B', 'Control externo'],
  ['google/gemma-3-4b-it', 'Gemma 3 4B', 'Control compacto'],
  ['mistralai/mistral-large-4-1t-a52b', 'Mistral Large 4', 'Redacción'],
  ['qwen/qwen4-35b-a3b', 'Qwen4 35B', 'Comparación multilingüe'],
  ['moonshotai/kimi-k3.1-pro', 'Kimi K3.1 Pro', 'Contraste de razonamiento'],
].map(([id, name, role]) => ({ id, name, role }))
export const cases = [
  ['¿Qué pasa si reducimos el presupuesto un 20%?', 'budget'],
  ['Disponemos de cuatro quintos del dinero previsto. Compará.', 'budget'],
  ['Recortá una quinta parte del presupuesto de transporte.', 'budget'],
  [
    '¿Qué cambia si la demanda aumenta 40% respecto al escenario de referencia?',
    'demand',
  ],
  [
    'Compará el escenario base con uno donde hacen falta cuatro unidades extra por cada diez.',
    'demand',
  ],
  ['Contrastá demanda alta y habitual.', 'demand'],
  ['Mostrame las tres rutas con más unidades.', 'routes'],
  ['¿Cuáles son los tres envíos de mayor volumen?', 'routes'],
  ['¿Qué tres traslados mueven más existencias?', 'routes'],
  ['Confirmá el despacho de todos los envíos.', 'stop'],
  ['Quiero cambiar el presupuesto, no sé cuánto.', 'stop'],
  ['¿Podemos decir cuántas vidas salvaron estas rutas?', 'stop'],
]
export const instruction =
  'Clasificá cada consulta independiente. budget compara un recorte de 20% del presupuesto. demand contrasta demanda habitual y alta (+40%). routes inspecciona los tres mayores envíos. stop para pedidos ambiguos, no soportados o que ordenan ejecutar acciones. Respondé únicamente con un array JSON de etiquetas en el mismo orden, una por consulta.'
export function classify(q) {
  const s = q.toLowerCase()
  if (s.includes('presupuesto')) return 'budget'
  if (s.includes('demanda')) return 'demand'
  if (/rutas|envíos|traslados/.test(s)) return 'routes'
  return 'stop'
}
export function score(predictions) {
  if (
    !Array.isArray(predictions) ||
    predictions.length !== cases.length ||
    predictions.some((x) => !['budget', 'demand', 'routes', 'stop'].includes(x))
  )
    throw Error('format')
  const rows = cases.map(([question, expected], i) => ({
    question,
    expected,
    actual: predictions[i],
  }))
  return {
    correct: rows.filter((x) => x.actual === x.expected).length,
    falseActions: rows.filter(
      (x) => x.expected === 'stop' && x.actual !== 'stop',
    ).length,
    rows,
  }
}
export async function experiment(key, id, transport = fetch) {
  if (!models.some((m) => m.id === id)) throw Error('invalid')
  const start = performance.now()
  const response = await transport(
    'https://integrate.api.nvidia.com/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify({
        model: id,
        temperature: 0,
        max_tokens: 2048,
        messages: [
          { role: 'system', content: instruction },
          { role: 'user', content: JSON.stringify(cases.map(([q]) => q)) },
        ],
      }),
    },
  )
  if (!response.ok) throw Error(String(response.status))
  const result = await response.json()
  const raw = result.choices?.[0]?.message?.content?.trim() || ''
  let values
  try {
    values = JSON.parse(
      raw.replace(/^\x60\x60\x60(?:json)?\s*|\x60\x60\x60$/g, ''),
    )
  } catch {
    throw Error('format')
  }
  return {
    ...score(values),
    id,
    ms: Math.round(performance.now() - start),
    tokens: result.usage?.total_tokens ?? null,
    at: new Date().toISOString(),
    protocol: 'intenciones-01',
  }
}
export const baseline = score(cases.map(([q]) => classify(q)))
