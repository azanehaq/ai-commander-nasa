// 40 lifetime achievements. Each one reads its progress from the save, so nothing extra has to be counted or migrated.
import { BY_KOI, PLANETS } from './album'
import { bossBeaten, starsTotal } from './campaign'
import type { Save } from './save'
import { SECTORS, SLOTS } from './tuning'

export const GROUPS = ['Discovery', 'Skill', 'Campaign', 'Dedication'] as const
export interface Achievement { id: string; group: (typeof GROUPS)[number]; name: string; text: string; target: number; coins: number; value: (s: Save) => number }

const cards = (s: Save) => Object.keys(s.album).length
const epics = (s: Save) => Object.keys(s.album).filter((k) => BY_KOI.get(k)?.rarity === 'epic').length
const bosses = (s: Save) => SECTORS.filter((x) => bossBeaten(s, x.id)).length
const parts = (s: Save) => SLOTS.reduce((a, k) => a + s.owned[k], 0)

type Tier = [target: number, coins: number, name: string]
/** One achievement per tier, all with the same counter. `text` gets the target number. */
const series = (id: string, group: Achievement['group'], text: (n: string) => string, value: Achievement['value'], tiers: Tier[]): Achievement[] =>
  tiers.map(([target, coins, name]) => ({ id: `${id}-${target}`, group, name, text: text(target.toLocaleString('en-US')), target, coins, value }))

export const ACHIEVEMENTS: Achievement[] = [
  ...series('planets', 'Discovery', (n) => `Find ${n} planets`, (s) => s.stats.planets, [[50, 10, 'First Light'], [300, 20, 'Planet Spotter'], [1000, 40, 'World Counter'], [3000, 80, 'Galaxy Census']]),
  ...series('cards', 'Discovery', (n) => `Collect ${n} album cards`, cards, [[5, 10, 'New Album'], [15, 20, 'Collector'], [30, 40, 'Curator'], [PLANETS.length, 100, 'Complete Atlas']]),
  ...series('epic', 'Discovery', (n) => `Collect ${n} epic cards`, epics, [[5, 30, 'Faint Signals']]),

  ...series('combo', 'Skill', (n) => `Hit ${n} planets in a row`, (s) => s.stats.bestCombo, [[10, 10, 'In the Groove'], [25, 25, 'Unbroken'], [50, 60, 'Flawless']]),
  ...series('perfect', 'Skill', (n) => `Get ${n} PERFECT hits`, (s) => s.stats.perfects, [[25, 10, 'Sharp Eye'], [250, 25, 'Steady Hand'], [1000, 60, 'Clockwork']]),
  ...series('predict', 'Skill', (n) => `Predict ${n === '1' ? 'a transit' : `${n} transits`} in data gaps`, (s) => s.predictedTotal, [[1, 10, 'Educated Guess'], [15, 25, 'Orbit Reader'], [75, 60, 'Oracle']]),
  ...series('ai', 'Skill', (n) => `Beat the AI Scientist ${n} times`, (s) => s.stats.outsmarted, [[5, 15, 'Second Opinion'], [30, 40, 'Peer Review']]),
  ...series('score', 'Skill', (n) => `Score ${n} in one run`, (s) => s.stats.bestScore, [[10_000, 20, 'Five Digits'], [30_000, 60, 'Star Performer']]),

  ...series('stars', 'Campaign', (n) => `Earn ${n} stars on the map`, starsTotal, [[5, 10, 'Setting Out'], [30, 30, 'Pathfinder'], [70, 60, 'Navigator'], [105, 150, 'Every Last Star']]),
  ...series('boss', 'Campaign', (n) => `Beat ${n === '1' ? 'a boss star' : `${n} boss stars`}`, bosses, [[1, 20, 'Giant Slayer'], [3, 50, 'Crown Collector'], [5, 100, 'To the Origin']]),
  ...series('parts', 'Campaign', (n) => `Buy ${n} upgrades`, parts, [[6, 10, 'Tinkerer'], [18, 60, 'Fully Loaded']]),

  ...series('runs', 'Dedication', (n) => `Finish ${n} runs`, (s) => s.runs, [[10, 10, 'Regular'], [100, 50, 'Veteran']]),
  ...series('missions', 'Dedication', (n) => `Complete ${n} run missions`, (s) => s.missionsCompleted, [[25, 15, 'By the Book'], [150, 50, 'Mission Expert']]),
  ...series('streak', 'Dedication', (n) => `Play the Daily Star ${n} days in a row`, (s) => s.daily.bestStreak, [[3, 20, 'Three in a Row'], [7, 50, 'Full Week']]),
  ...series('chest', 'Dedication', (n) => `Open ${n} daily chests`, (s) => s.stats.chests, [[5, 30, 'Treasure Hunter']]),
  ...series('weekly', 'Dedication', (n) => `Clear ${n === '1' ? 'a weekly star' : `${n} weekly stars`}`, (s) => s.stats.weeklies, [[1, 15, 'Event Horizon'], [4, 40, 'Every Week']]),
]

/** Pays every achievement that was reached but not yet paid. */
export function award(save: Save): { save: Save; unlocked: Achievement[] } {
  const have = new Set(save.achievements)
  const unlocked = ACHIEVEMENTS.filter((a) => !have.has(a.id) && a.value(save) >= a.target)
  if (!unlocked.length) return { save, unlocked }
  return {
    save: { ...save, coins: save.coins + unlocked.reduce((n, a) => n + a.coins, 0), achievements: [...save.achievements, ...unlocked.map((a) => a.id)] },
    unlocked,
  }
}
