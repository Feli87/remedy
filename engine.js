export const sites = [
  ['Buenos Aires', 'Argentina', -58, -34],
  ['São Paulo', 'Brasil', -46, -23],
  ['Lima', 'Perú', -77, -12],
  ['Bogotá', 'Colombia', -74, 4],
  ['Santiago', 'Chile', -70, -33],
  ['Ciudad de México', 'México', -99, 19],
  ['Atlanta', 'Estados Unidos', -84, 34],
  ['Toronto', 'Canadá', -79, 44],
  ['Madrid', 'España', -4, 40],
  ['Lisboa', 'Portugal', -9, 38],
  ['París', 'Francia', 2, 49],
  ['Berlín', 'Alemania', 13, 52],
  ['Londres', 'Reino Unido', 0, 51],
  ['Dakar', 'Senegal', -17, 15],
  ['Lagos', 'Nigeria', 3, 6],
  ['Nairobi', 'Kenia', 37, -1],
  ['El Cairo', 'Egipto', 31, 30],
  ['Luanda', 'Angola', 13, -9],
  ['Ciudad del Cabo', 'Sudáfrica', 18, -34],
  ['Casablanca', 'Marruecos', -7, 34],
 ['Tokio','Japón',139.7,35.7],
 ['Manila','Filipinas',121,14.6],
 ['Mumbai','India',72.9,19.1],
 ['Singapur','Singapur',103.8,1.35],
 ['Sídney','Australia',151,-34],
 ['Auckland','Nueva Zelanda',174.8,-36.9],
 ['Christchurch','Nueva Zelanda',172.6,-43.5],
 ['Base Austral','Antártida',166.6,-77.7],
]
export const products = [
  'Paracetamol',
  'Ibuprofeno',
  'Metformina',
  'Loratadina',
  'Omeprazol',
  'Ácido fólico',
  'Amlodipina',
  'Sales de rehidratación',
]
export const scenarios = [
  'Red habitual',
  'Demanda +40%',
  'Transporte limitado',
  'Exceso de producción',
]
export function forecast(history) {
  const m = history.length,
    c = (m - 1) / 2,
    mean = history.reduce((x, y) => x + y, 0) / m
  const slope =
    history.reduce((s, x, i) => s + (i - c) * (x - mean), 0) /
    history.reduce((s, x, i) => s + (i - c) ** 2, 0)
  return Math.max(0, Math.round(mean + (m - c) * slope))
}
function distance(i, j) {
  const [, , x, y] = sites[i],
    [, , a, b] = sites[j],
    r = Math.PI / 180
  return Math.round(
    12742 *
      Math.asin(
        Math.sqrt(
          Math.sin(((y - b) * r) / 2) ** 2 +
            Math.cos(y * r) *
              Math.cos(b * r) *
              Math.sin(((x - a) * r) / 2) ** 2,
        ),
      ),
  )
}
export function plan({ days = 90, scenario = 0, budget = 80000 } = {}) {
  let seed = 57
  const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32
  const lots = sites.flatMap((site, i) =>
    products.map((name, p) => {
      const base = i===27? 4 : 70 + rand() * 350,
        trend = i===27?0:(rand() - 0.45) * 5
      const history = Array.from({ length: 12 }, (_, k) =>
        Math.round(base + trend * k + rand() * (i===27?2:30)),
      )
      const daily = Math.round(forecast(history) * (scenario === 1 ? 1.4 : 1))
      const expiry = 15 + Math.floor(rand() * 120)
      const stock = Math.round(
        base * (18 + rand() * 110) * (scenario === 3 ? 1.45 : 1),
      )
      const excess = expiry <= days ? Math.max(0, stock - daily * expiry) : 0
      const need = Math.max(0, daily * days - Math.min(stock, daily * expiry))
      return {
        id: 'RM-' + (1001 + i * products.length + p),
        i,
        p,
        name,
        history,
        daily,
        expiry,
        stock,
        excess,
        need,
        left: excess,
        gap: need,
      }
    }),
  )
  let remaining = budget * 100,
    routes = []
  const options = []
  for (const a of lots)
    if (a.excess && a.i!==27)
      for (const b of lots)
        if (a.p === b.p && a.i !== b.i && b.need && (b.i!==27||a.i===26)) {
          const km = distance(a.i, b.i),
            eta = 2 + Math.ceil(km / 1450),
            fee = 4 + Math.ceil(km / 1000)
          if (a.expiry > eta && (scenario !== 2 || km <= 3500))
            options.push({ a, b, km, eta, fee })
        }
  // Assign consumption days explicitly so two arrivals cannot fulfill the same demand.
  const allocated = new Map()
  for (const opt of options.sort(
    (x, y) => x.a.expiry - y.a.expiry || x.fee - y.fee || x.km - y.km,
  )) {
    const { a, b, eta, fee } = opt
    if (!a.left || !b.gap || remaining < fee) continue
    if (!allocated.has(b.id))
      allocated.set(
        b.id,
        Array.from({ length: days }, (_, d) =>
          d >= b.expiry
            ? b.daily
            : Math.max(0, Math.min(b.daily, (d + 1) * b.daily - b.stock)),
        ),
      )
    const slots = allocated.get(b.id)
    let n = 0
    for (let d = eta; d < a.expiry && a.left && remaining >= fee; d++) {
      const take = Math.min(a.left, slots[d], Math.floor(remaining / fee))
      slots[d] -= take
      a.left -= take
      b.gap -= take
      remaining -= fee * take
      n += take
    }
    if (n) routes.push({ ...opt, n, cost: (n * fee) / 100 })
  }
  const sum = (k) => lots.reduce((s, l) => s + l[k], 0)
  return {
    lots,
    routes: routes.sort((x, y) => y.n - x.n),
    risk: sum('excess'),
    gap: sum('need'),
    saved: sum('excess') - sum('left'),
    cost: (budget * 100 - remaining) / 100,
  }
}
