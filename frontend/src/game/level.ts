// Commander level: XP from runs, the level curve, ranks and what each level gives. Numbers live in tuning.ts.
import { bossBeaten } from './campaign'
import type { RunMode, RunStats } from './run'
import type { Save } from './save'
import {
  levelCoins, MAX_LEVEL, PAINTS, RANK_REWARD, RANKS, SLOW_BONUS_LEVELS, XP_DAILY, XP_PER_PLANET, XP_PER_STAR,
  XP_RUN, xpToNext, type Paint,
} from './tuning'

/** Total XP at which each level starts (index = level). */
const START = [0, 0]
for (let l = 2; l <= MAX_LEVEL; l++) START[l] = START[l - 1] + xpToNext(l - 1)
export const xpForLevel = (level: number) => START[Math.max(1, Math.min(MAX_LEVEL, level))]

export interface LevelInfo { level: number; into: number; need: number; share: number; max: boolean }
export function levelInfo(xp: number): LevelInfo {
  let level = 1
  while (level < MAX_LEVEL && xp >= START[level + 1]) level++
  if (level === MAX_LEVEL) return { level, into: 0, need: 0, share: 1, max: true }
  const into = xp - START[level], need = xpToNext(level)
  return { level, into, need, share: into / need, max: false }
}

export function rankFor(level: number) {
  let i = 0
  while (i + 1 < RANKS.length && level >= RANKS[i + 1].minLevel) i++
  return { name: RANKS[i].name, index: i }
}

export function runXp(stats: RunStats, stars: number, mode: RunMode): number {
  if (mode === 'practice') return 0
  return Math.round(XP_RUN + Math.sqrt(stats.score) + stats.hits * XP_PER_PLANET + stars * XP_PER_STAR + (mode === 'daily' ? XP_DAILY : 0))
}

export interface LevelReward { level: number; coins: number; rank: string | null; unlock: string | null }
const unlockAt = (level: number) => {
  const paint = PAINTS.find((p) => p.level === level)
  return paint && level > 1 ? `${paint.name} paint` : SLOW_BONUS_LEVELS.includes(level) ? '+1 slow-mo every run' : null
}
export function levelReward(level: number): LevelReward {
  const rank = RANKS.findIndex((r) => r.minLevel === level)
  return { level, coins: levelCoins(level) + (rank > 0 ? RANK_REWARD[rank] : 0), rank: rank > 0 ? RANKS[rank].name : null, unlock: unlockAt(level) }
}
export const paintUnlocked = (p: Paint, save: Pick<Save, 'xp' | 'nodes' | 'stats'>) =>
  p.weekly ? save.stats.weeklies >= p.weekly : p.boss ? bossBeaten(save, p.boss) : levelInfo(save.xp).level >= (p.level ?? 1)
/** The next level after `level` that unlocks something besides coins. */
export function nextUnlock(level: number): LevelReward | null {
  for (let l = level + 1; l <= MAX_LEVEL; l++) if (unlockAt(l)) return levelReward(l)
  return null
}
export const bonusSlow = (level: number) => SLOW_BONUS_LEVELS.filter((l) => level >= l).length
