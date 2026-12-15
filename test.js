import test from 'node:test'
import assert from 'node:assert/strict'
import { forecast, plan } from './engine.js'
test('forecast projects a linear series', () =>
  assert.equal(forecast([1, 2, 3, 4]), 5))
test('identical inputs reproduce results', () =>
  assert.deepEqual(plan(), plan()))
for (let scenario = 0; scenario < 4; scenario++)
  test('flow constraints ' + scenario, () => {
    for (const days of [30, 60, 90, 120])
      for (const budget of [0, 10000, 20000, 80000]) {
        const d = plan({ days, budget, scenario })
        assert.ok(d.cost <= budget && d.saved <= d.risk && d.saved <= d.gap)
        assert.equal(
          d.saved,
          d.routes.reduce((s, r) => s + r.n, 0),
        )
        assert.equal(
          Math.round(d.cost * 100),
          d.routes.reduce((s, r) => s + r.n * r.fee, 0),
        )
        for (const r of d.routes) {
          assert.ok(
            r.a.p === r.b.p &&
              r.a.i !== r.b.i &&
              r.eta < r.a.expiry &&
              r.a.expiry <= days,
          )
          if (scenario === 2) assert.ok(r.km <= 3500)
        }
        for (const l of d.lots) {
          assert.ok(l.left >= 0 && l.gap >= 0)
          assert.equal(
            l.excess - l.left,
            d.routes.filter((r) => r.a === l).reduce((s, r) => s + r.n, 0),
          )
          assert.equal(
            l.need - l.gap,
            d.routes.filter((r) => r.b === l).reduce((s, r) => s + r.n, 0),
          )
        }
      }
  })
import { compare, explain } from './copilot.js'
test('Recalcula sin confiar en cifras del navegador', () => {
  const r = compare({
    scenario: 0,
    days: 90,
    budget: 80000,
    mode: 'budget',
    units: 0,
  })
  assert.equal(r.alt.budget, 64000)
  assert.equal(r.base.units, plan().saved)
  assert.equal(r.base.units, r.alt.units)
  assert.throws(() =>
    compare({ scenario: 0, days: 90, budget: -1, mode: 'routes' }),
  )
})
test('Adaptador NVIDIA con transporte simulado', async () => {
  const answer = await explain('dummy', 'Comparar', {}, async (url, req) => {
    assert.equal(url, 'https://integrate.api.nvidia.com/v1/chat/completions')
    assert.ok(!req.body.includes('dummy'))
    return Response.json({ choices: [{ message: { content: 'Resultado' } }] })
  })
  assert.equal(answer, 'Resultado')
  await assert.rejects(
    () =>
      explain(
        'dummy',
        'Comparar',
        {},
        async () => new Response('', { status: 429 }),
      ),
    /429/,
  )
})

import { models, baseline, experiment, score, cases } from './research.js'
test('Referencia y abstenciones', () => {
  assert.equal(baseline.correct, 7)
  assert.equal(baseline.falseActions, 3)
  assert.throws(() => score(['stop']))
  assert.throws(() => score(Array(12).fill('other')))
  assert.equal(score(Array(12).fill('stop')).correct, 3)
})
test('Ensayo simulado sin enviar etiquetas', async () => {
  for (const { id } of models) {
    const r = await experiment('dummy', id, async (url, init) => {
      const body = JSON.parse(init.body)
      assert.equal(body.model, id)
      assert.deepEqual(
        JSON.parse(body.messages[1].content),
        cases.map((x) => x[0]),
      )
      return Response.json({
        choices: [
          { message: { content: JSON.stringify(cases.map((x) => x[1])) } },
        ],
      })
    })
    assert.equal(r.correct, 12)
  }
  await assert.rejects(() => experiment('dummy', 'unknown'), /invalid/)
  await assert.rejects(
    () => experiment('dummy', models[0].id, async () => Response.json({})),
    /format/,
  )
})
test('Ninguna propuesta alcanza 365 días restantes', () => {
  for (const days of [30, 60, 90, 120])
    assert.ok(plan({ days }).routes.every((r) => r.a.expiry - r.eta < 365))
})

import { airPlan, initialAir, trial, disruptions } from './air.js'
test('Corredor: cierre, reasignación y descarga', () => {
  const d = airPlan()
  assert.deepEqual(
    d.flights.map((f) => f.boxes),
    [0, 14, 1, 0],
  )
  assert.equal(d.cost, 540)
  const pick = (event) => airPlan({ ...initialAir, event })
  assert.equal(pick(1).sent, 700)
  for (const event of [2, 3, 4]) assert.equal(pick(event).sent, 0)
  assert.equal(pick(5).used, 0)
  assert.equal(pick(5).held, d.sent)
  assert.equal(pick(6).net, 0)
  assert.throws(() => airPlan({ ...initialAir, need: -1 }))
})
test('Conservación de inventario y restricciones en 420 combinaciones', () => {
  for (let event = 0; event < disruptions.length; event++)
    for (const buffer of [0, 5, 10, 15, 20])
      for (const reserve of [0, 500, 1000])
        for (const need of [600, 1200, 1800, 2400]) {
          const d = airPlan({ event, buffer, reserve, need })
          assert.ok(d.sent <= d.available && d.sent <= d.need)
          assert.equal(d.sent, d.held + d.used)
          for (const f of d.flights)
            if (f.boxes) {
              assert.ok(f.boxes * 10 <= f.kg && f.boxes * 50 <= f.volume)
              assert.ok(
                f.cutoff >= d.ready && f.delivery <= d.deadline && !f.reason,
              )
            }
          for (const s of d.strategies) {
            assert.equal(s.produced, s.localUsed + s.used + s.extra + s.held)
            assert.equal(s.shortfall, d.local + d.need - s.localUsed - s.used)
          }
        }
})
test('El consumo futuro no modifica la asignación y la prueba se reproduce', () => {
  const a = trial(initialAir),
    b = trial({ ...initialAir, event: 6 })
  assert.equal(a.length, 52)
  assert.deepEqual(a, trial(initialAir))
  assert.deepEqual(
    a.map((x) => x.prediction),
    b.map((x) => x.prediction),
  )
  assert.deepEqual(
    a.map((x) => x.cost),
    b.map((x) => x.cost),
  )
})

import { year } from './year.js'
test('365 días · balance por sede y por lote con todos los escenarios y reservas', () => {
  for (let e = 0; e < 4; e++) {
    const control = year(e, 10, false)
    for (const reserve of [0, 10, 20, 30]) {
      const data = year(e, reserve)
      assert.equal(data.days.length, 365)
      for (const [idx, d] of data.days.entries()) {
        assert.equal(d.made, d.used + d.stock + d.waste + d.held)
        assert.equal(d.demand, d.used + d.unmet)
        assert.equal(d.demand, control.days[idx].demand)
        assert.equal(d.made, control.days[idx].made)
        if (e === 2 && d.day >= 121 && d.day <= 180)
          assert.ok(d.legs.every((r) => r.road))
        for (const s of d.nodes) {
          assert.equal(
            s.opening,
            idx ? data.days[idx - 1].nodes[s.i].closing : 0,
          )
          assert.equal(
            s.opening + s.production + s.received,
            s.closing + s.sent + s.expired + s.used,
          )
          assert.ok(s.closing >= 0 && s.demand >= s.used)
        }
      }
      for (const r of data.moves) {
        assert.ok(r.n <= r.capacity)
        assert.equal(r.trace.length, r.end - r.day + 1)
        assert.equal(
          r.n,
          r.held + r.trace.reduce((s, t) => s + t.used + t.expired, 0),
        )
      }
    }
  }
})

import { evaluate } from './director.js'
test('Dirección · alternativas, previsión y conciliación diaria', () => {
  for (const event of [0, 1, 2, 3])
    for (const reserve of [0, 10, 20, 30]) {
      const p = evaluate({ event, reserve, day: 121 })
      const normal = year(event, reserve)
      for (const r of p.rows) {
        const sim = year(
          event,
          reserve,
          true,
          r.policy === 'normal' ? [] : [{ start: 122, policy: r.policy }],
        )
        assert.deepEqual(sim.days[120], normal.days[120])
        const close = sim.days[p.until - 1],
          before = sim.days[120]
        for (const k of ['unmet', 'cost', 'held', 'waste', 'used'])
          assert.equal(r[k], close[k] - before[k])
        assert.equal(sim.days[135].policy, 'normal')
        assert.equal(
          close.made,
          close.stock + close.used + close.waste + close.held,
        )
        if (r.policy === p.suggested)
          assert.ok(r.safe && r.harm.length === 0 && r.held <= p.rows[0].held)
      }
    }
})
test('Dirección · cierre del año, historial y bloqueo de solapamientos', () => {
  const p = evaluate({ event: 3, reserve: 10, day: 121 })
  assert.equal(p.suggested, 'screen')
  assert.equal(p.rows.find((r) => r.policy === 'save').safe, false)
  assert.equal(evaluate({ day: 364, event: 1, reserve: 10 }).until, 365)
  assert.throws(() => evaluate({ day: 365, event: 1, reserve: 10 }))
  assert.throws(() =>
    evaluate({
      day: 124,
      event: 1,
      reserve: 10,
      decisions: [{ start: 122, policy: 'adaptive' }],
    }),
  )
  assert.throws(() =>
    year(0, 10, true, [
      { start: 2, policy: 'save' },
      { start: 7, policy: 'protect' },
    ]),
  )
})
import { backtest, metrics, sample } from './validation.js'
test('Pronósticos sin acceso al futuro', () => {
  const xs = Array.from({ length: 16 }, (_, i) => 100 + i)
  const x = backtest(xs)
  assert.equal(x[0].linear, 112)
  xs[12] = 9999
  assert.equal(backtest(xs)[0].linear, x[0].linear)
  assert.equal(metrics(x)[0].mae, 0)
  assert.equal(sample().length, 40)
  assert.throws(() => backtest([1, 2]))
})

import { regions, coverage } from './journey.js'
import { pairs } from './year.js'
test('regional coverage reconciles with global totals', () => {
  assert.equal(pairs.length, 14)
  assert.equal(regions.length, 7)
  assert.deepEqual(
    regions.flatMap((r) => r[2]).sort((a, b) => a - b),
    Array.from({ length: 28 }, (_, i) => i),
  )
  const { days } = year(3, 10)
  coverage(days).forEach((rows, i) => {
    for (const key of ['used', 'demand'])
      assert.equal(
        rows.reduce((a, b) => a + b[key], 0),
        days[i][key],
      )
  })
})

// ——— GloBalSync ———————————————————————————————————————————————————————
import { readFileSync } from 'node:fs'
import * as gs from './network.js'
const gsNet = gs.indexAirports(JSON.parse(readFileSync(new URL('./airports.json', import.meta.url), 'utf8')))

test('GloBalSync: todos los aeropuertos de los escenarios existen', () => {
  for (const sc of gs.SCENARIOS) {
    for (const code of [sc.depot, ...sc.stock.map((l) => l.iata), ...sc.requests.map((r) => r.dest), ...(sc.closures || []).map((c) => c.iata)])
      assert.ok(gsNet.byCode.has(code), sc.id + ': falta ' + code)
    for (const [c, gates] of Object.entries(gs.GATEWAYS)) for (const g of gates) assert.ok(gsNet.byCode.get(g)?.country === c, g)
  }
})

test('GloBalSync: resultados reproducibles', () => {
  for (const sc of gs.SCENARIOS) assert.deepEqual(gs.simulate(gsNet, sc.id), gs.simulate(gsNet, sc.id))
})

test('GloBalSync: niveles por tramo', () => {
  const c = (x) => gsNet.byCode.get(x)
  assert.equal(gs.level(c('EZE'), c('AEP')), 0)
  assert.equal(gs.level(c('AEP'), c('USH')), 1)
  assert.equal(gs.level(c('EZE'), c('GRU')), 2)
  assert.equal(gs.level(c('EZE'), c('MAD')), 3)
})

for (const sc of gs.SCENARIOS)
  for (const network of [false, true])
    test('GloBalSync ' + sc.id + (network ? ' con red' : ' sin red'), () => {
      const r = gs.simulate(gsNet, sc.id, { network })
      const rules = { ...gs.RULES, ...(sc.rules || {}) }
      // Conservación: nunca se entrega más de lo que había ni más de lo pedido.
      const byLot = new Map()
      for (const l of sc.stock) byLot.set(l.iata + l.product, (byLot.get(l.iata + l.product) || 0) + l.units)
      const sent = new Map()
      for (const s of r.ships) sent.set(s.from + s.product, (sent.get(s.from + s.product) || 0) + s.units)
      for (const [k, n] of sent) assert.ok(n <= byLot.get(k), 'stock ' + k)
      for (const q of r.requests) {
        assert.ok(q.served <= q.units)
        assert.equal(q.served, r.ships.filter((s) => s.req === q.n).reduce((a, s) => a + s.units, 0))
        if (q.onTime) assert.ok(q.arrival <= q.deadline && q.served === q.units)
      }
      for (const s of r.ships) {
        assert.ok(s.arrival < s.lotExpiry, 'llega vencido')
        assert.equal(s.onTime, s.arrival <= sc.requests[s.req].deadline)
        // Los tramos son continuos, en orden y no usan aeropuertos cerrados.
        let at = s.legs[0]?.from ?? s.from, t = -Infinity
        for (const g of s.legs) {
          assert.equal(g.from, at)
          assert.ok(g.dep >= t && g.arr > g.dep)
          for (const c of sc.closures || []) {
            if (g.mode !== 'aire') continue
            assert.ok(!(g.from === c.iata && g.dep >= c.from && g.dep < c.to), 'despega de pista cerrada')
            assert.ok(!(g.to === c.iata && g.arr >= c.from && g.arr < c.to), 'aterriza en pista cerrada')
          }
          at = g.to
          t = g.arr
        }
        if (s.legs.length) assert.equal(at, s.to)
        if (!network) assert.ok(s.from === s.to || s.from === sc.depot, 'sin red solo stock propio o depósito')
        if (network && s.from !== s.to) assert.ok(s.approvedAt === sc.requests[s.req].at + rules.approval)
        if (sc.decay) assert.ok(s.activity >= 1, 'actividad insuficiente al llegar')
      }
    })

test('GloBalSync: la red nunca empeora el resultado', () => {
  for (const sc of gs.SCENARIOS) {
    const { base, net } = gs.compare(gsNet, sc.id)
    assert.ok(net.metrics.onTime >= base.metrics.onTime, sc.id)
    assert.ok(net.metrics.expired <= base.metrics.expired, sc.id)
  }
})

test('GloBalSync: decaimiento del flúor-18', () => {
  assert.equal(Math.round(8 * 2 ** (-3 * gs.F18_HALF_LIFE / gs.F18_HALF_LIFE)), 1)
  const r = gs.simulate(gsNet, 'f18')
  for (const s of r.ships) assert.ok(s.arrival - 0 <= s.lotExpiry)
})

test('GloBalSync: la reserva local se respeta', () => {
  const sc = gs.SCENARIOS.find((s) => s.id === 'insulina')
  const r = gs.simulate(gsNet, sc, { reserve: 0.5 })
  for (const l of sc.stock) {
    if (l.iata === sc.depot) continue
    const out = r.ships.filter((s) => s.from === l.iata && s.to !== l.iata).reduce((a, s) => a + s.units, 0)
    assert.ok(out <= l.units - Math.floor(l.units * 0.5), l.iata)
  }
})
