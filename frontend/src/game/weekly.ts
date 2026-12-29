// Weekly star: one event per ISO week with two modifiers at once. Same sky for every player; tries are not limited.
import { hash } from './album'
import { weekId } from './daily'
import type { RunSetup } from './run'
import { NODE_MODS, WEEKLY_COMBOS, WEEKLY_NAMES } from './tuning'

export interface WeeklyState { week: string; score: number; stars: number }

export function weeklyEvent(week = weekId()) {
  const seed = hash(`weekly-star:${week}`)
  const n = Number(week.slice(0, 4)) * 53 + Number(week.slice(6)) // consecutive weeks take consecutive combos
  const [a, b] = WEEKLY_COMBOS[n % WEEKLY_COMBOS.length]
  return {
    week, seed, name: WEEKLY_NAMES[seed % WEEKLY_NAMES.length], mods: [a, b] as const,
    run: { ...NODE_MODS[a].mods, ...NODE_MODS[b].mods } satisfies RunSetup['mods'],
  }
}
