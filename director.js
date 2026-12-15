import { year, pairs, events } from './year.js'
export const titles = {
  normal: 'Mantener el plan',
  adaptive: 'Reserva adaptativa',
  protect: 'Proteger 30 %',
  save: 'Sin margen extra',
  screen: 'Pausar corredores afectados',
}
export function evaluate({ day, event, reserve, decisions = [] }) {
  if (
    !Number.isInteger(day) ||
    day < 1 ||
    day >= 365 ||
    !Array.isArray(decisions) ||
    decisions.some((d) => d.start + 13 > day)
  )
    throw Error('window')
  const end = Math.min(day + 14, 365),
    until = Math.min(365, end + 6)
  const options = ['normal', 'adaptive', 'protect', 'save']
  if (event === 3 && day >= 121 && day < 180) options.push('screen')
  let ref
  const rows = options.map((policy) => {
    const series = year(
      event,
      reserve,
      true,
      policy === 'normal'
        ? decisions
        : [...decisions, { start: day + 1, policy }],
    ).days
    const before = series[day - 1],
      after = series[until - 1],
      diff = (k) => after[k] - before[k]
    const origins = pairs.map(([i]) =>
      series
        .slice(day, until)
        .reduce((s, d) => s + d.nodes[i].demand - d.nodes[i].used, 0),
    )
    ref ??= origins
    const harm = origins.flatMap((v, i) => (v > ref[i] ? [pairs[i][0]] : []))
    return {
      policy,
      title: titles[policy],
      origin: origins.reduce((s, x) => s + x, 0),
      harm,
      unmet: diff('unmet'),
      held: diff('held'),
      cost: diff('cost'),
      waste: diff('waste'),
      used: diff('used'),
    }
  })
  for (const r of rows) r.safe = !r.harm.length && r.held <= rows[0].held
  const choice = rows
    .filter((r) => r.safe)
    .sort((a, b) => a.unmet - b.unmet || a.held - b.held || a.cost - b.cost)[0]
  return {
    day,
    end,
    until,
    scenario: events[event],
    rows,
    suggested: choice.policy,
  }
}
