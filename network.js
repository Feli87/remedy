// GloBalSync — motor de la red de sedes en aeropuertos. Puro y determinista (sin DOM ni azar real).
//
// Qué es real: la lista de aeropuertos (OurAirports) y la vida media del flúor-18 (109,77 min).
// Qué es sintético: frecuencias, horarios, tiempos de escala, stocks, pedidos y plazos.
// Ver docs/GLOBALSYNC.md.

export const LEVELS = ['L0 · Local', 'L1 · Nacional', 'L2 · Regional', 'L3 · Global']

// Supuestos operativos (minutos). Sintéticos, visibles en la página de método.
export const RULES = {
  approval: 15, // un operador aprueba cada envío IMPORTANTE
  pickup: 45, // del depósito de la sede a la terminal de carga
  lastMile: 45, // de la sede de destino al hospital o centro
  cutoffDomestic: 60, // la carga debe estar en terminal antes del despegue
  cutoffIntl: 90,
  handlingDomestic: 30, // descarga y entrega en destino
  handlingIntl: 60, // con despacho aduanero preparado por la red
  connectDomestic: 60, // escala mínima
  connectIntl: 90,
  groundKm: 200, // L0: si origen y destino están a menos de esto, va por tierra
  groundKmh: 70,
  baseDomestic: 36 * 60, // sin red: logística estándar desde el depósito nacional
  baseIntl: 7 * 24 * 60, // sin red: importación por vía estándar
}

// Puertas internacionales elegidas a mano para este prototipo (el resto de los hubs vuela dentro de su país).
export const GATEWAYS = {
  AR: ['EZE'], BR: ['GRU', 'GIG'], CL: ['SCL'], PY: ['ASU'], BO: ['VVI'], PE: ['LIM'], CO: ['BOG'],
  UY: ['MVD'], EC: ['UIO'], VE: ['CCS'], US: ['ATL', 'MIA', 'BOS', 'SEA'], FR: ['CDG'], JP: ['NRT'],
  KE: ['NBO'], IN: ['BOM'], AU: ['SYD'], MX: ['MEX'], NL: ['AMS'], DE: ['FRA'], ES: ['MAD'],
  ZA: ['JNB'], ET: ['ADD'], AE: ['DXB'], SG: ['SIN'], GB: ['LHR'], CA: ['YYZ'],
}

// Nombres en castellano de las sedes de los escenarios (OurAirports trae muchos en inglés o sin tildes).
export const CITY_ES = {
  BOG: 'Bogotá', CDG: 'París', COR: 'Córdoba', CPC: 'San Martín de los Andes', EZE: 'Buenos Aires (Ezeiza)',
  FRA: 'Fráncfort', JNB: 'Johannesburgo', LHR: 'Londres', LPB: 'La Paz', MEX: 'Ciudad de México',
  MVD: 'Montevideo', NRT: 'Tokio (Narita)', PRA: 'Paraná', RGL: 'Río Gallegos', SCL: 'Santiago de Chile',
  SYD: 'Sídney', VVI: 'Santa Cruz de la Sierra', CTC: 'San Fernando del Valle de Catamarca',
}

export const F18_HALF_LIFE = 109.77 // minutos, dato físico

export const PRODUCTS = {
  antiofidico: { name: 'Suero antiofídico', cold: '2–8 °C', unit: ['frasco', 'frascos'] },
  plaquetas: { name: 'Plaquetas', cold: '20–24 °C en agitación', unit: ['unidad', 'unidades'] },
  f18: { name: 'FDG con flúor-18 (PET)', cold: 'blindaje de plomo', unit: ['dosis', 'dosis'] },
  sarampion: { name: 'Vacuna contra el sarampión', cold: '2–8 °C', unit: ['dosis ×100', 'dosis ×100'] },
  potabilizadora: { name: 'Kit potabilizador', cold: 'ambiente', unit: ['kit', 'kits'] },
  huerfano: { name: 'Medicamento huérfano', cold: '2–8 °C', unit: ['tratamiento', 'tratamientos'] },
  repuesto: { name: 'Tubo de rayos X para tomógrafo', cold: 'ambiente, frágil', unit: ['pieza', 'piezas'] },
  celulas: { name: 'Células madre de donante', cold: '2–8 °C, en mano', unit: ['bolsa', 'bolsas'] },
  leche: { name: 'Leche humana de banco', cold: '−18 °C', unit: ['litro', 'litros'] },
  insulina: { name: 'Insulina', cold: '2–8 °C', unit: ['caja', 'cajas'] },
}

const H = 60, D = 24 * H

// ——— Datos de aeropuertos ———————————————————————————————————————————

export function indexAirports(data) {
  const list = data.airports.map(([iata, name, city, country, continent, lon, lat, hub]) =>
    ({ iata, name, city: CITY_ES[iata] || city, country, continent, lon, lat, hub: !!hub }))
  const byCode = new Map(list.map((a) => [a.iata, a]))
  const hubsByCountry = new Map()
  for (const a of list) if (a.hub) {
    if (!hubsByCountry.has(a.country)) hubsByCountry.set(a.country, [])
    hubsByCountry.get(a.country).push(a)
  }
  return { list, byCode, hubsByCountry }
}

export function km(a, b) {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2
  return Math.round(12742 * Math.asin(Math.sqrt(h)))
}

export function level(a, b, groundKm = RULES.groundKm) {
  if (a.iata === b.iata || km(a, b) < groundKm) return 0
  if (a.country === b.country) return 1
  if (a.continent === b.continent) return 2
  return 3
}

function hash(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const isGateway = (a) => (GATEWAYS[a.country] || []).includes(a.iata)

// Frecuencia diaria sintética según el tipo de tramo.
function frequency(a, b) {
  if (a.country === b.country) return a.hub && b.hub ? 6 : 3
  return a.continent === b.continent ? 4 : 2
}

export function flightMinutes(a, b) {
  return Math.round((25 + (km(a, b) / 780) * 60) / 5) * 5
}

// Próxima salida desde `t` (minutos desde el inicio) para el tramo a→b. Cabotaje opera 06:00–23:00.
export function nextDeparture(a, b, t, startHour) {
  const f = frequency(a, b), domestic = a.country === b.country
  const open = domestic ? 6 * H : 0, close = domestic ? 23 * H : D
  const step = Math.floor((close - open) / f), offset = hash(a.iata + b.iata) % step
  for (let day = Math.floor((t + startHour * H) / D) - 1; day < 400; day++)
    for (let k = 0; k < f; k++) {
      const clock = open + offset + k * step
      const dep = day * D + clock - startHour * H
      if (dep >= t) return dep
    }
  return Infinity
}

// ——— Rutas ————————————————————————————————————————————————————————————

function nearestHubs(net, a, n = 3) {
  return (net.hubsByCountry.get(a.country) || []).filter((h) => h.iata !== a.iata)
    .map((h) => [km(a, h), h]).sort((x, y) => x[0] - y[0]).slice(0, n).map((x) => x[1])
}

function canFly(a, b) {
  if (a.iata === b.iata) return false
  if (a.country === b.country) return a.hub || b.hub // las sedes chicas vuelan a un hub, no entre sí
  return isGateway(a) && isGateway(b)
}

const closedAt = (closures, code, t) => closures.some((c) => c.iata === code && t >= c.from && t < c.to)

/**
 * Llegada más temprana de `from` a `to` saliendo de la sede en `ready` (minutos).
 * Dijkstra dependiente del tiempo sobre un grafo chico: origen, destino, hubs cercanos y puertas.
 * Devuelve { arrival, legs } con la llegada a la sede de destino (sin la última milla) o null.
 */
export function route(net, from, to, ready, { startHour = 8, closures = [], groundKm = RULES.groundKm, groundKmh = RULES.groundKmh } = {}) {
  if (from.iata === to.iata) return { arrival: ready, legs: [] }
  const dist = km(from, to)
  if (dist < groundKm) {
    const arrival = ready + Math.round(30 + (dist / groundKmh) * 60)
    return { arrival, legs: [{ from: from.iata, to: to.iata, dep: ready, arr: arrival, mode: 'tierra', km: dist }] }
  }
  const pool = new Map()
  const add = (a) => a && pool.set(a.iata, a)
  ;[from, to, ...nearestHubs(net, from), ...nearestHubs(net, to)].forEach(add)
  if (from.country !== to.country)
    for (const c of [from.country, to.country])
      for (const g of GATEWAYS[c] || (net.hubsByCountry.get(c) || []).map((h) => h.iata)) add(net.byCode.get(g))
  const nodes = [...pool.values()]
  const best = new Map([[from.iata, { t: ready, legs: [], first: true }]])
  const done = new Set()
  while (true) {
    let cur = null
    for (const [code, v] of best) if (!done.has(code) && (!cur || v.t < cur[1].t)) cur = [code, v]
    if (!cur) return null
    const [code, state] = cur
    if (code === to.iata) return { arrival: state.t, legs: state.legs }
    done.add(code)
    const a = pool.get(code)
    for (const b of nodes) {
      if (done.has(b.iata) || !canFly(a, b)) continue
      const intl = a.country !== b.country
      const wait = state.first
        ? (intl ? RULES.cutoffIntl : RULES.cutoffDomestic)
        : (intl || state.intl ? RULES.connectIntl : RULES.connectDomestic)
      let dep = nextDeparture(a, b, state.t + wait, startHour), arr
      for (let guard = 0; guard < 40; guard++) {
        arr = dep + flightMinutes(a, b)
        if (!closedAt(closures, a.iata, dep) && !closedAt(closures, b.iata, arr)) break
        dep = nextDeparture(a, b, dep + 1, startHour)
      }
      if (!Number.isFinite(dep) || closedAt(closures, a.iata, dep) || closedAt(closures, b.iata, arr)) continue
      const isLast = b.iata === to.iata
      const t = arr + (isLast ? (intl || state.intl ? RULES.handlingIntl : RULES.handlingDomestic) : 0)
      const prev = best.get(b.iata)
      if (!prev || t < prev.t)
        best.set(b.iata, { t, intl: intl || state.intl, legs: [...state.legs, { from: a.iata, to: b.iata, dep, arr, mode: 'aire', km: km(a, b) }] })
    }
  }
}

// ——— Escenarios ———————————————————————————————————————————————————————

function seeded(seed) {
  let s = seed >>> 0
  return () => (s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 2 ** 32
}

// Pedidos repartidos en el horizonte con una semilla por escenario.
function requests(seed, dests, n, { product, from = 0, span, units = [1, 3], deadline }) {
  const rand = seeded(seed), out = []
  for (let i = 0; i < n; i++) {
    const at = Math.round((from + rand() * span) / 5) * 5
    const u = units[0] + Math.floor(rand() * (units[1] - units[0] + 1))
    out.push({ at, dest: dests[Math.floor(rand() * dests.length)], product, units: u, deadline: at + deadline })
  }
  return out.sort((a, b) => a.at - b.at || a.deadline - b.deadline)
}

const lot = (iata, product, units, expiry, extra = {}) => ({ iata, product, units, expiry, ...extra })

export const SCENARIOS = [
  {
    id: 'antiofidico', title: 'Antiofídico en el norte', level: 'L0–L1', region: 'NOA y NEA, Argentina',
    focus: [-63, -26, 4.2], startHour: 8, horizon: 4 * D, depot: 'EZE',
    story: 'Verano en el norte: los accidentes con serpientes se concentran en pocas semanas. El suero existe, pero está repartido en pocas sedes y cada hora cuenta.',
    stock: [lot('EZE', 'antiofidico', 60, 400 * D), lot('TUC', 'antiofidico', 10, 300 * D), lot('RES', 'antiofidico', 8, 30 * D),
      lot('COR', 'antiofidico', 12, 200 * D), lot('SLA', 'antiofidico', 4, 12 * D), lot('PSS', 'antiofidico', 6, 9 * D)],
    requests: requests(11, ['SLA', 'JUJ', 'TUC', 'SDE', 'RES', 'PSS', 'IGR', 'CTC', 'FMA', 'CNQ'], 16,
      { product: 'antiofidico', span: 3.5 * D, units: [2, 4], deadline: 8 * H }),
  },
  {
    id: 'plaquetas', title: 'Plaquetas en un fin de semana largo', level: 'L1', region: 'Argentina',
    focus: [-64, -36, 2.7], startHour: 8, horizon: 4 * D, depot: 'AEP',
    story: 'Las plaquetas duran pocos días. Un banco con excedente el viernes y otro sin stock el domingo: el mismo problema de REMEDY, entre ciudades con vuelo.',
    stock: [lot('AEP', 'plaquetas', 40, 3 * D), lot('COR', 'plaquetas', 18, 2 * D), lot('ROS', 'plaquetas', 14, 1.5 * D),
      lot('MDZ', 'plaquetas', 16, 4 * D), lot('NQN', 'plaquetas', 6, 2.5 * D), lot('TUC', 'plaquetas', 10, 1 * D),
      lot('MDQ', 'plaquetas', 8, 3.5 * D), lot('SLA', 'plaquetas', 6, 2 * D)],
    requests: requests(23, ['USH', 'REL', 'CRD', 'RGL', 'BHI', 'SDE', 'JUJ', 'BRC', 'NQN', 'PSS'], 18,
      { product: 'plaquetas', span: 3.5 * D, units: [1, 3], deadline: 24 * H }),
  },
  {
    id: 'f18', title: 'Radiofármaco para PET', level: 'L0–L1', region: 'Argentina',
    focus: [-64, -33, 2.9], startHour: 5, horizon: 2 * D, depot: 'AEP', decay: true,
    // Turnos aprobados de antemano, camionetas dedicadas hasta 350 km a 90 km/h y entrega directa al servicio.
    rules: { approval: 0, pickup: 20, groundKm: 350, groundKmh: 90, lastMile: 30 },
    story: 'El flúor-18 pierde la mitad de su actividad cada 110 minutos. Cada dosis sale del ciclotrón con 8 veces lo necesario: hay unos 330 minutos de puerta a puerta. La red cubre lo que la física permite; lo que queda afuera necesita un ciclotrón propio.',
    // Tres tandas por día y por ciclotrón (05:00, 09:00 y 13:00). 8× la dosis = sirve hasta 3 vidas medias.
    stock: [0, 1].flatMap((d) => [0, 4 * H, 8 * H].flatMap((h) => ['AEP', 'COR', 'MDZ', 'TUC'].map((c) =>
      lot(c, 'f18', 6, d * D + h + Math.round(3 * F18_HALF_LIFE), { made: d * D + h })))),
    // Turnos de PET entre las 10:00 y las 17:00 (inicio 05:00 → t = 5 h); el pedido se conoce 6 h antes.
    requests: requests(37, ['ROS', 'SFN', 'MDQ', 'BHI', 'NQN', 'SLA', 'SDE', 'USH', 'PSS', 'RES', 'CRD'], 20,
      { product: 'f18', span: 2 * D - 1, units: [1, 2], deadline: 0 })
      .map((r) => {
        const appt = Math.floor(r.at / D) * D + 5 * H + Math.round((r.at % D) * (7 * H) / D / 5) * 5
        return { ...r, at: appt - 6 * H, deadline: appt }
      }).sort((a, b) => a.at - b.at || a.deadline - b.deadline),
  },
  {
    id: 'sarampion', title: 'Brote de sarampión', level: 'L2', region: 'Sudamérica',
    focus: [-62, -18, 1.6], startHour: 8, horizon: 5 * D, depot: 'GRU',
    story: 'Un brote obliga a vacunar rápido alrededor de cada caso. Las dosis existen en la región, pero en otros países. La red cruza fronteras con el despacho ya preparado.',
    stock: [lot('GRU', 'sarampion', 80, 200 * D), lot('EZE', 'sarampion', 30, 90 * D), lot('SCL', 'sarampion', 25, 60 * D),
      lot('BOG', 'sarampion', 20, 40 * D), lot('LIM', 'sarampion', 10, 25 * D), lot('MVD', 'sarampion', 12, 15 * D)],
    requests: requests(41, ['ASU', 'VVI', 'LPB', 'LIM', 'UIO', 'GYE', 'CCS', 'SLA', 'POA'], 14,
      { product: 'sarampion', span: 4 * D, units: [3, 8], deadline: 72 * H }),
  },
  {
    id: 'inundacion', title: 'Inundación en el Litoral', level: 'L1–L2', region: 'Litoral argentino y países vecinos',
    focus: [-59, -29, 3.8], startHour: 8, horizon: 4 * D, depot: 'AEP',
    closures: [{ iata: 'SFN', from: 0, to: 36 * H }, { iata: 'PRA', from: 0, to: 48 * H }, { iata: 'RES', from: 12 * H, to: 30 * H }],
    story: 'El agua cierra aeropuertos y corta el agua potable. La red esquiva las pistas cerradas y entrega por la sede abierta más cercana, con el último tramo por tierra.',
    stock: [lot('AEP', 'potabilizadora', 120, 999 * D), lot('COR', 'potabilizadora', 40, 999 * D), lot('ASU', 'potabilizadora', 30, 999 * D),
      lot('POA', 'potabilizadora', 35, 999 * D), lot('ROS', 'potabilizadora', 15, 999 * D)],
    requests: requests(53, ['SFN', 'PRA', 'RES', 'CNQ', 'FMA', 'PSS', 'ROS'], 15,
      { product: 'potabilizadora', span: 3 * D, units: [5, 15], deadline: 48 * H }),
  },
  {
    id: 'huerfano', title: 'Medicamento huérfano', level: 'L3', region: 'Mundo',
    focus: [-20, 10, 1], startHour: 8, horizon: 10 * D, depot: 'BOS',
    story: 'Para una enfermedad rara hay pocos tratamientos en el mundo. Hoy nadie sabe que hay uno sin usar del otro lado del océano. La red sí.',
    stock: [lot('BOS', 'huerfano', 6, 300 * D), lot('CDG', 'huerfano', 3, 40 * D), lot('NRT', 'huerfano', 2, 20 * D), lot('GRU', 'huerfano', 1, 12 * D)],
    requests: requests(61, ['EZE', 'NBO', 'BOM', 'SYD', 'MEX', 'SCL', 'JNB'], 9,
      { product: 'huerfano', span: 8 * D, units: [1, 1], deadline: 96 * H }),
  },
  {
    id: 'repuesto', title: 'Tomógrafo parado', level: 'L1–L3', region: 'América',
    focus: [-70, 0, 1.25], startHour: 8, horizon: 6 * D, depot: 'MIA',
    story: 'Un tomógrafo sin su tubo deja de atender. La pieza es cara y hay pocas. Cada hora que llega antes es un día de estudios que se recupera.',
    stock: [lot('MIA', 'repuesto', 5, 999 * D), lot('GRU', 'repuesto', 2, 999 * D), lot('EZE', 'repuesto', 1, 999 * D), lot('BOG', 'repuesto', 1, 999 * D)],
    requests: requests(71, ['NQN', 'SLA', 'LIM', 'SCL', 'BOG', 'USH', 'UIO', 'CWB'], 8,
      { product: 'repuesto', span: 5 * D, units: [1, 1], deadline: 48 * H }),
  },
  {
    id: 'celulas', title: 'Células madre de un donante lejano', level: 'L3', region: 'Mundo',
    focus: [-30, 20, 1], startHour: 6, horizon: 6 * D, depot: 'FRA',
    story: 'El donante compatible vive en otro continente. Las células viajan en mano y tienen una ventana de horas. Es el tramo global más exigente de la red.',
    stock: [lot('FRA', 'celulas', 1, 2 * D + 6 * H, { made: 6 * H }), lot('SEA', 'celulas', 1, 3 * D, { made: D }), lot('MAD', 'celulas', 1, 4 * D, { made: 2 * D }),
      lot('LHR', 'celulas', 1, 5 * D, { made: 3 * D })],
    requests: [
      { at: 6 * H, dest: 'EZE', product: 'celulas', units: 1, deadline: 6 * H + 66 * H },
      { at: D, dest: 'SCL', product: 'celulas', units: 1, deadline: D + 66 * H },
      { at: 2 * D, dest: 'MEX', product: 'celulas', units: 1, deadline: 2 * D + 66 * H },
      { at: 3 * D, dest: 'BOG', product: 'celulas', units: 1, deadline: 3 * D + 66 * H },
    ],
    pinned: true, // cada bolsa es para un paciente: se asigna en orden, no se elige
  },
  {
    id: 'leche', title: 'Leche humana para prematuros', level: 'L0–L1', region: 'Argentina',
    focus: [-64, -34, 2.7], startHour: 8, horizon: 5 * D, depot: 'AEP',
    story: 'Un banco de leche con excedente y una neonatología sin donantes, a 800 km. Congelada viaja bien; lo que falta es saber que existe.',
    stock: [lot('AEP', 'leche', 30, 20 * D), lot('COR', 'leche', 12, 6 * D), lot('ROS', 'leche', 10, 4 * D), lot('MDZ', 'leche', 8, 3 * D), lot('TUC', 'leche', 6, 2 * D)],
    requests: requests(83, ['RES', 'SDE', 'SLA', 'NQN', 'BHI', 'MDQ', 'CNQ', 'JUJ'], 14,
      { product: 'leche', span: 4.5 * D, units: [1, 3], deadline: 30 * H }),
  },
  {
    id: 'insulina', title: 'Insulina tras un corte de luz', level: 'L0–L1', region: 'Comahue y Cuyo',
    focus: [-68, -38, 3.6], startHour: 8, horizon: 3 * D, depot: 'AEP',
    story: 'Un corte de luz de dos días rompe la cadena de frío de farmacias y hogares. Las sedes vecinas reponen antes de que se note el faltante.',
    stock: [lot('MDZ', 'insulina', 40, 120 * D), lot('BHI', 'insulina', 25, 90 * D), lot('COR', 'insulina', 30, 60 * D), lot('AEP', 'insulina', 80, 200 * D),
      lot('NQN', 'insulina', 6, 2 * D), lot('BRC', 'insulina', 4, 1 * D)],
    requests: requests(97, ['NQN', 'BRC', 'CPC', 'RGL', 'MDZ', 'BHI'], 16,
      { product: 'insulina', span: 2.5 * D, units: [3, 10], deadline: 12 * H }),
  },
]

// ——— Simulación ————————————————————————————————————————————————————————

/**
 * Corre un escenario. network=true: la red ve todo el stock y vuela; false: solo stock propio y depósito
 * nacional por logística estándar. Devuelve envíos, pedidos y métricas.
 */
export function simulate(net, scenario, { network = true, reserve = 0.2 } = {}) {
  const sc = typeof scenario === 'string' ? SCENARIOS.find((s) => s.id === scenario) : scenario
  if (!sc) throw Error('escenario')
  const rules = { ...RULES, ...(sc.rules || {}) }
  const opts = { startHour: sc.startHour, closures: sc.closures || [], groundKm: rules.groundKm, groundKmh: rules.groundKmh }
  const lots = sc.stock.map((l, i) => ({ ...l, id: i, left: l.units, made: l.made ?? 0 }))
  const initial = new Map()
  for (const l of lots) initial.set(l.iata, (initial.get(l.iata) || 0) + l.units)
  const keep = (iata) => (iata === sc.depot ? 0 : Math.floor((initial.get(iata) || 0) * reserve))
  const onHand = (iata, t) => lots.filter((l) => l.iata === iata && l.made <= t).reduce((s, l) => s + l.left, 0)
  const ships = [], reqs = []
  const routeCache = new Map()
  const cachedRoute = (a, b, ready) => {
    const k = a.iata + b.iata + ready
    if (!routeCache.has(k)) routeCache.set(k, route(net, a, b, ready, opts))
    return routeCache.get(k)
  }
  const ordered = [...sc.requests].map((r, i) => ({ ...r, n: i })).sort((a, b) => a.at - b.at || a.deadline - b.deadline)
  for (const r of ordered) {
    const dest = net.byCode.get(r.dest)
    let need = r.units
    const out = []
    while (need > 0) {
      const options = []
      for (const l of lots) {
        if (!l.left || l.product !== r.product) continue
        if (sc.pinned && l.id !== r.n) continue // cada bolsa tiene su paciente
        const origin = net.byCode.get(l.iata)
        const local = l.iata === r.dest
        const ready = Math.max(r.at, l.made)
        let arrival, legs = [], lvl = 0
        if (local) {
          arrival = ready + rules.lastMile
        } else if (network) {
          const rt = cachedRoute(origin, dest, ready + rules.approval + rules.pickup)
          if (!rt) continue
          arrival = rt.arrival + rules.lastMile
          legs = rt.legs
          lvl = level(origin, dest, rules.groundKm)
        } else {
          if (l.iata !== sc.depot) continue // sin red: solo el depósito de referencia, por vía estándar
          arrival = ready + (origin.country === dest.country ? RULES.baseDomestic : RULES.baseIntl)
          lvl = level(origin, dest)
          legs = [{ from: origin.iata, to: dest.iata, dep: ready, arr: arrival - RULES.lastMile, mode: 'estándar', km: km(origin, dest) }]
        }
        if (arrival >= l.expiry) continue // llegaría vencido (o sin actividad suficiente)
        const avail = local ? l.left : Math.min(l.left, network ? Math.max(0, onHand(l.iata, ready) - keep(l.iata)) : l.left)
        if (avail <= 0) continue
        options.push({ l, arrival, legs, lvl, avail, local })
      }
      if (!options.length) break
      const onTime = options.filter((o) => o.arrival <= r.deadline)
      // A tiempo primero; entre esas, el lote que vence antes (aprovechamiento); después, la llegada.
      const pick = (onTime.length ? onTime : options).sort((a, b) =>
        onTime.length ? a.l.expiry - b.l.expiry || a.arrival - b.arrival : a.arrival - b.arrival)[0]
      const n = Math.min(need, pick.avail)
      pick.l.left -= n
      need -= n
      const ship = {
        req: r.n, product: r.product, units: n, from: pick.l.iata, to: r.dest, level: pick.lvl,
        approvedAt: r.at + (pick.local ? 0 : rules.approval), arrival: pick.arrival, legs: pick.legs,
        onTime: pick.arrival <= r.deadline, lotExpiry: pick.l.expiry,
        activity: sc.decay ? Math.round(8 * 2 ** (-(pick.arrival - pick.l.made) / F18_HALF_LIFE) * 100) / 100 : null,
      }
      ships.push(ship)
      out.push(ship)
    }
    const arrival = out.length ? Math.max(...out.map((s) => s.arrival)) : null
    reqs.push({ ...r, served: r.units - need, arrival, onTime: need === 0 && arrival <= r.deadline, ships: out.length })
  }
  const expired = lots.filter((l) => l.expiry <= sc.horizon).reduce((s, l) => s + l.left, 0)
  const flights = new Set(ships.flatMap((s) => s.legs.filter((g) => g.mode === 'aire').map((g) => g.from + g.to + g.dep)))
  const levels = [0, 0, 0, 0]
  for (const s of ships) levels[s.level]++
  const served = reqs.filter((r) => r.arrival !== null)
  return {
    scenario: sc.id, network, ships, requests: reqs,
    metrics: {
      requests: reqs.length,
      onTime: reqs.filter((r) => r.onTime).length,
      unitsAsked: reqs.reduce((s, r) => s + r.units, 0),
      unitsServed: reqs.reduce((s, r) => s + r.served, 0),
      avgResponse: served.length ? Math.round(served.reduce((s, r) => s + (r.arrival - r.at), 0) / served.length) : null,
      expired,
      flights: flights.size,
      km: ships.reduce((s, x) => s + x.legs.reduce((k, g) => k + g.km, 0), 0),
      levels,
    },
  }
}

export function compare(net, id, opts) {
  return { base: simulate(net, id, { ...opts, network: false }), net: simulate(net, id, { ...opts, network: true }) }
}

// Reloj legible: minutos desde el inicio → "Día 2 · 14:30".
export function clock(t, startHour = 8) {
  const m = Math.round(t + startHour * H), d = Math.floor(m / D) + 1, hh = Math.floor((m % D) / H), mm = m % H
  return 'Día ' + d + ' · ' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0')
}

export function duration(min) {
  if (min == null) return '—'
  const h = Math.floor(min / H), m = Math.round(min % H)
  return h >= 48 ? Math.round(min / D * 10) / 10 + ' días' : h ? h + ' h ' + String(m).padStart(2, '0') + ' min' : m + ' min'
}
