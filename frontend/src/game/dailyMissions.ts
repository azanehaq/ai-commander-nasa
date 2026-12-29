// Three missions per UTC day, the same for everyone. They count over all runs of the day; all three open a chest.
import { hash } from './album'
import { today } from './daily'
import { grant } from './progress'
import { makeRng } from './rng'
import type { Save } from './save'
import { CHEST_COINS, CHEST_XP, DAILY_MISSION_POOL } from './tuning'

export type DailyKind = keyof typeof DAILY_MISSION_POOL
/** `start`: each mission's counter when the day began; progress is what was added since. */
export interface DailyMissionState { day: string; start: number[]; claimed: boolean }
export interface DailyMission { kind: DailyKind; label: string; target: number }

const COUNTER: Record<DailyKind, (s: Save) => number> = {
  planets: (s) => s.stats.planets, perfects: (s) => s.stats.perfects, missions: (s) => s.missionsCompleted, runs: (s) => s.runs,
  points: (s) => s.careerScore, lasted: (s) => s.stats.lasted, daily: (s) => s.stats.dailies,
}

export function dailyMissions(day = today()): DailyMission[] {
  const rng = makeRng(hash(`daily-missions:${day}`))
  const kinds = Object.keys(DAILY_MISSION_POOL) as DailyKind[]
  return Array.from({ length: 3 }, () => {
    const [kind] = kinds.splice(Math.floor(rng() * kinds.length), 1)
    const { targets, label } = DAILY_MISSION_POOL[kind]
    const target = targets[Math.floor(rng() * targets.length)]
    return { kind, target, label: label.replace('#', target.toLocaleString('en-US')) }
  })
}

/** Starts a new day's missions if the saved ones are from another day. A chest that is ready but not opened is never lost: it waits. */
export function rollDay(save: Save, day = today()): Save {
  if (save.dailyMissions.day === day || (save.dailyMissions.day && dailyProgress(save).ready)) return save
  return { ...save, dailyMissions: { day, start: dailyMissions(day).map((m) => COUNTER[m.kind](save)), claimed: false } }
}

export function dailyProgress(save: Save) {
  const { day, start, claimed } = save.dailyMissions
  const list = dailyMissions(day).map((m, i) => ({ ...m, current: Math.max(0, Math.min(m.target, COUNTER[m.kind](save) - (start[i] ?? 0))) }))
  const done = list.filter((m) => m.current >= m.target).length
  return { list, done, claimed, ready: done === list.length && !claimed }
}

export function openChest(save: Save): Save | null {
  if (!dailyProgress(save).ready) return null
  const next = { ...save, dailyMissions: { ...save.dailyMissions, claimed: true }, stats: { ...save.stats, chests: save.stats.chests + 1 } }
  return grant(next, CHEST_COINS, CHEST_XP)
}
