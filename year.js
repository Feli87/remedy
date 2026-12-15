import { sites } from './engine.js'
export const airports = [
  'EZE',
  'GRU',
  'LIM',
  'BOG',
  'SCL',
  'MEX',
  'ATL',
  'YYZ',
  'MAD',
  'LIS',
  'CDG',
  'BER',
  'LHR',
  'DSS',
  'LOS',
  'NBO',
  'CAI',
  'LAD',
  'CPT',
  'CMN','HND','MNL','BOM','SIN','SYD','AKL','CHC','POL',
]
export const pairs = [
  [0, 15],
  [1, 13],
  [8, 9],
  [6, 14],
  [2, 4],
  [10, 11],
  [12, 16],
  [3, 17],
  [5, 7],
  [19, 18],[20,21],[22,23],[24,25],[26,27],
]
export const events = [
  'Red habitual',
  'Demanda +40% · días 121–180',
  'Sin vuelos · días 121–180',
  'Control de calidad · días 121–180',
]
export function year(event = 0, reserve = 10, enabled = true, decisions = []) {
  if (
    !Number.isInteger(event) ||
    !events[event] ||
    ![0, 10, 20, 30].includes(reserve)
  )
    throw Error('scenario')
  if (
    !Array.isArray(decisions) ||
    decisions.length > 365 ||
    decisions.some(
      (x, i) =>
        !Number.isInteger(x.start) ||
        x.start < 2 ||
        x.start > 365 ||
        (i > 0 && decisions[i - 1].start + 14 > x.start) ||
        !['adaptive', 'protect', 'save', 'screen'].includes(x.policy),
    )
  )
    throw Error('decisions')
  const days = [],
    moves = []
  let made = 0,
    demand = 0,
    used = 0,
    waste = 0,
    held = 0,
    cost = 0
  const state = sites.map(() => ({ local: 0, received: 0 }))
  const schedules = pairs.map((_, j) => ({ first: 1 + (j % 7), end: 0 }))
  for (let day = 1; day <= 365; day++) {
    const active = decisions.findLast((x) => day >= x.start)
    const policy = active && day < active.start + 14 ? active.policy : 'normal'
    const shock = day >= 121 && day <= 180
    const legs = [],
      nodes = sites.map((s, i) => ({
        i,
        opening: state[i].local + state[i].received,
        production: 0,
        sent: 0,
        received: 0,
        held: 0,
        expired: 0,
        demand: 0,
        used: 0,
        closing: 0,
      }))
    for (const [j, [i, k]] of pairs.entries()) {
      const s = schedules[j],
        a = nodes[i],
        b = nodes[k],
        source = state[i],
        dest = state[k]
      const cycle = (day - s.first + 7) % 7
      const rate = j===13?12:100+10*j
      if (day === 1 || cycle === 0) {
        const length = Math.min(
          day === 1 && cycle !== 0 ? 7 - cycle : 7,
          366 - day,
        )
        s.end = day + length - 1
        s.transfer = null
        a.production = Math.round(rate * length * 1.36)
        b.production = Math.round(rate * length * 0.55)
        made += a.production + b.production
        source.local = a.production
        dest.local = b.production
        const road = j === 2 || j === 5
        const capacity = 200 + 50 * ((day + j) % 6)
        const samples = days.slice(-7).map((d) => d.nodes[i].demand)
        const avg = samples.length
          ? samples.reduce((a, b) => a + b) / samples.length
          : rate
        const target =
          policy === 'protect' ? 30 : policy === 'save' ? 0 : reserve
        const floor =
          policy === 'adaptive'
            ? Math.ceil(length * avg * 1.05)
            : Math.ceil((rate * length * (100 + target)) / 100)
        const excess = Math.max(0, source.local - floor)
        const n =
          Math.floor(
            Math.min(capacity, excess, rate * length - b.production) / 10,
          ) * 10
        if (
          enabled &&
          !(policy === 'screen' && event === 3 && shock && j % 2 === 0) &&
          n > 0 &&
          length > 1 &&
          !(shock && event === 2 && !road)
        ) {
          const route = {
            id: 'RY-' + String(moves.length + 1).padStart(4, '0'),
            a: { i },
            b: { i: k },
            day,
            end: s.end,
            n,
            road,
            capacity, floor, reference:rate*length,
            cost: Math.round((road ? 20 : 60) + n * (road ? 0.08 : 0.18)),
            held: shock && event === 3 && j % 2 === 0 ? n : 0,
            trace: [],
          }
          s.transfer = route
          moves.push(route)
          source.local -= n
          a.sent = n
          cost += route.cost
        }
      }
      const r = s.transfer
      if (r && day === r.day) {
        legs.push(r)
        b.held = r.held
        held += r.held
        dest.received = b.received = r.n - r.held
      }
      for (const [node, stock] of [
        [a, source],
        [b, dest],
      ]) {
        node.demand = Math.round(
          rate *
            (1 +
              0.15 * Math.sin(0.18 * day + j) +
              0.07 * Math.cos(day * 2.1 + node.i)) *
            (shock && event === 1 ? 1.4 : 1),
        )
        const incoming = Math.min(node.demand, stock.received)
        const own = Math.min(stock.local, node.demand - incoming)
        stock.received -= incoming
        stock.local -= own
        node.used = incoming + own
        used += node.used
        demand += node.demand
        if (r && node === b)
          r.trace.push({
            day,
            used: incoming,
            remaining: day === s.end ? 0 : stock.received,
            expired: day === s.end ? stock.received : 0,
          })
        if (day === s.end) {
          node.expired = stock.local + stock.received
          waste += node.expired
          stock.local = stock.received = 0
        }
        node.closing = stock.local + stock.received
      }
    }
    days.push({
      day,
      legs,
      policy,
      nodes,
      made,
      demand,
      used,
      waste,
      held,
      cost,
      unmet: demand - used,
      stock: nodes.reduce((s, x) => s + x.closing, 0),
    })
  }
  return { days, moves }
}
