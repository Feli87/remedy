import { trial, initialAir } from './air.js'
import { forecast } from './engine.js'
export function backtest(series, window = 12) {
  if (
    !Array.isArray(series) ||
    !Number.isInteger(window) ||
    window < 2 ||
    series.length <= window ||
    series.some((x) => !Number.isFinite(x) || x < 0)
  )
    throw Error('Serie inválida')
  return series.slice(window).map((actual, i) => {
    const past = series.slice(i, i + window)
    return {
      week: i + window + 1,
      actual,
      previous: past.at(-1),
      average: Math.round(past.reduce((a, b) => a + b, 0) / window),
      linear: forecast(past),
    }
  })
}
export const names = {
  previous: 'Última semana',
  average: 'Promedio móvil',
  linear: 'Regresión lineal',
}
export function metrics(rows) {
  return Object.keys(names)
    .map((key) => {
      const errors = rows.map((x) => x[key] - x.actual)
      const avg = (fn) => errors.reduce((s, e) => s + fn(e), 0) / errors.length
      return {
        key,
        mae: avg(Math.abs),
        bias: avg((x) => x),
        rmse: Math.sqrt(avg((x) => x * x)),
        under: errors.filter((e) => e < 0).length,
      }
    })
    .sort((a, b) => a.mae - b.mae)
}
export function sample() {
  const past = trial(initialAir).map((r) => r.local)
  return backtest(past)
}
