// Counts what a run will contain by playing its curve once without a player. Works because events depend only on the
// seed and the run's configuration, never on input.
import curves from '../data/curves.json'
import { BY_KOI } from './album'
import { Engine } from './engine'
import type { Forecast } from './missions'
import { runConfig, type RunSetup } from './run'
import type { Curve } from './signal'

export function forecast(setup: RunSetup): Forecast {
  const g = new Engine(curves as Curve[], { ...runConfig(setup), missions: [] })
  const f: Forecast = { planets: 0, byCategory: {}, gaps: 0, aiMistakes: 0 }
  const counted = new Set<object>()
  while (!g.over) {
    g.update(0.1)
    for (const e of g.events) {
      if (counted.has(e) || e.center > g.pos) continue
      counted.add(e)
      if (e.hint && e.hint.planet !== (e.kind === 'planet')) f.aiMistakes++
      if (e.kind !== 'planet') continue
      const category = BY_KOI.get(e.curve!.koi)!.category
      f.planets++
      f.byCategory[category] = (f.byCategory[category] ?? 0) + 1
      if (e.inGap) f.gaps++
    }
  }
  return f
}
