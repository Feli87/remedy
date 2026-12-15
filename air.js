import { forecast } from './engine.js'
export const disruptions = [
  'Operación normal',
  'Primer vuelo cancelado',
  'Bodegas completas',
  'Demora en destino',
  'Sin conformidad del receptor',
  'Incidencia de calidad',
  'Demanda local inesperada',
]
export const initialAir = { event: 0, buffer: 15, need: 1800, reserve: 0 }
const history = [
  9500, 9900, 9600, 10400, 9800, 10100, 9700, 10000, 9900, 10300, 9800, 10000,
]
// Fixture: times in local minutes from midnight. One handling unit = 100 packs.
const schedule = [
  ['RM 101', 480, 560, 220, 1200, 2],
  ['RM 203', 600, 680, 140, 900, 3],
  ['RM 305', 690, 770, 80, 350, 2],
  ['RM 407', 840, 920, 200, 1100, 1],
]
export function airPlan(settings = initialAir, past = history, actual = 9600) {
  const { event, buffer, need, reserve } = settings
  if (
    ![0, 500, 1000].includes(reserve) ||
    !Number.isInteger(event) ||
    !disruptions[event] ||
    ![0, 5, 10, 15, 20].includes(buffer) ||
    ![600, 1200, 1800, 2400].includes(need)
  )
    throw Error('invalid')
  const prediction = forecast(past)
  const local = event === 6 ? actual + 2000 : actual
  const fixed = 12000,
    planned = Math.ceil((prediction * (100 + buffer)) / 10000) * 100
  const ready = 450,
    deadline = 960
  const available = Math.max(0, planned - prediction - reserve)
  let left = Math.floor(Math.min(available, need) / 100)
  const flights = schedule.map(([id, dep, arr, weight, volume, price], idx) => {
    const kg = event === 2 ? 0 : weight
    const cutoff = dep - 90,
      delivery = arr + 120 + (event === 3 ? 240 : 0)
    const capacity = Math.floor(Math.min(kg / 10, volume / 50))
    const reason =
      event === 4
        ? 'Falta aceptación'
        : event === 1 && idx === 1
          ? 'Cancelado'
          : cutoff < ready
            ? 'Cierre previo a la carga'
            : !capacity
              ? 'Sin cupo'
              : delivery > deadline
                ? 'Entrega tardía'
                : !left
                  ? 'Sin saldo asignable'
                  : ''
    const boxes = reason ? 0 : Math.min(left, capacity)
    left -= boxes
    return {
      id,
      dep,
      arr,
      cutoff,
      delivery,
      kg,
      volume,
      capacity,
      reason,
      boxes,
      cost: boxes ? 50 + price * boxes * 10 : 0,
    }
  })
  const sent = flights.reduce((s, f) => s + f.boxes * 100, 0)
  const cost = flights.reduce((s, f) => s + f.cost, 0)
  const held = event === 5 ? sent : 0
  const used = sent - held
  function totals(produced, out = 0, received = 0) {
    const stock = produced - out
    const localUsed = Math.min(stock, local),
      originGap = local - localUsed
    return {
      produced,
      localUsed,
      originGap,
      used: received,
      extra: stock - localUsed,
      shortfall: originGap + need - received,
      held: out - received,
    }
  }
  const strategies = [
    totals(fixed),
    totals(planned),
    totals(planned, sent, used),
  ]
  return {
    prediction,
    local,
    need,
    ready,
    deadline,
    available,
    planned,
    flights,
    sent,
    cost,
    held,
    used,
    strategies,
    net: strategies[1].shortfall - strategies[2].shortfall,
  }
}
export function trial(settings) {
  // Expanding synthetic series with rolling 12-period forecasts and one-period holdout.
  let seed = 24015
  const observations = Array.from({ length: 64 }, (_, t) => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return Math.round(
      9900 + 500 * Math.sin(t / 4) + (seed / 2 ** 32 - 0.5) * 1800,
    )
  })
  return observations.slice(12).map((actual, i) => {
    const past = observations.slice(i, i + 12)
    const { prediction, local, strategies, net, cost } = airPlan(
      settings,
      past,
      actual,
    )
    return {
      period: i + 1,
      prediction,
      mean: Math.round(past.reduce((a, b) => a + b) / 12),
      local,
      strategies,
      net,
      cost,
    }
  })
}
