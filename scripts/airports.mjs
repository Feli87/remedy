// Genera airports.json desde el CSV público de OurAirports (dominio público):
//   curl -LO https://davidmegginson.github.io/ourairports-data/airports.csv
//   node scripts/airports.mjs airports.csv
// Se quedan los aeropuertos con vuelos regulares y código IATA. `large_airport` es hub.
import { readFileSync, writeFileSync } from 'node:fs'

function parse(text) {
  const rows = []
  let row = [], field = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (ch === '"') quoted = false
      else field += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(field); field = '' }
    else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = '' }
    else if (ch !== '\r') field += ch
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows
}

const file = process.argv[2]
if (!file) throw Error('Uso: node scripts/airports.mjs airports.csv')
const [head, ...rows] = parse(readFileSync(file, 'utf8'))
const col = Object.fromEntries(head.map((h, i) => [h, i]))
const round = (x) => Math.round(Number(x) * 100) / 100
const out = rows
  .filter((r) => ['large_airport', 'medium_airport'].includes(r[col.type]) &&
    r[col.scheduled_service] === 'yes' && /^[A-Z]{3}$/.test(r[col.iata_code]))
  .map((r) => [
    r[col.iata_code],
    r[col.name],
    r[col.municipality] || r[col.name],
    r[col.iso_country],
    r[col.continent],
    round(r[col.longitude_deg]),
    round(r[col.latitude_deg]),
    r[col.type] === 'large_airport' ? 1 : 0,
  ])
  .sort((a, b) => (a[0] < b[0] ? -1 : 1))
writeFileSync('airports.json', JSON.stringify({
  source: 'OurAirports (https://ourairports.com/data/), dominio público',
  fields: ['iata', 'nombre', 'ciudad', 'pais', 'continente', 'lon', 'lat', 'hub'],
  airports: out,
}))
console.log(out.length + ' aeropuertos, ' + out.filter((a) => a[7]).length + ' hubs')
