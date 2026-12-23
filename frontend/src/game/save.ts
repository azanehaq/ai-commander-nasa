// The one save object. Versioned so it can be migrated (and later moved to the CrazyGames SDK data module).
import { STARTER, type Loadout } from './parts'
import { MAX_SECTOR, PRICES, RANKS, SLOTS, type Slot } from './tuning'

export const SAVE_KEY = 'ai-commander-planet-hunter'
export const SAVE_VERSION = 2

/** One album card. `at`: UTC day it was found. `seen`: opened in the album since it was found. */
export interface CardState { at: string; seen: boolean; dupes: number }
export interface DailyState { lastPlayed: string | null; streak: number; bestStreak: number; lastScore: number; lastStars: number }

export interface SectorBest { score: number; stars: number }

export interface Save {
  version: typeof SAVE_VERSION
  coins: number
  owned: Loadout // highest tier owned per slot; every lower tier is owned too
  equipped: Loadout
  unlockedSectors: number // highest sector ever unlocked
  sector: number // last selected sector
  best: Record<number, SectorBest>
  careerScore: number
  rank: string
  runs: number
  firstRunDone: boolean
  hangarHintSeen: boolean
  settings: { sound: boolean; shake: boolean }
  // ---- added in version 2 ----
  album: Record<string, CardState>
  milestones: number // album milestones already rewarded
  daily: DailyState
  rankRewarded: number // highest rank index already rewarded
}

export function freshSave(): Save {
  return {
    version: SAVE_VERSION, coins: 0, owned: { ...STARTER }, equipped: { ...STARTER }, unlockedSectors: 1, sector: 1,
    best: {}, careerScore: 0, rank: RANKS[0].name, runs: 0, firstRunDone: false, hangarHintSeen: false,
    settings: { sound: true, shake: true },
    album: {}, milestones: 0, daily: { lastPlayed: null, streak: 0, bestStreak: 0, lastScore: 0, lastStars: 0 }, rankRewarded: 0,
  }
}

/** Upgrades any older or partial save to the current shape. Unknown/broken data falls back to defaults. */
export function migrate(raw: unknown): Save {
  const s = freshSave()
  if (!raw || typeof raw !== 'object') return s
  const r = raw as Partial<Save>
  // v1 -> v2 added album, milestones, daily and rankRewarded. A v1 player keeps everything else; their current rank
  // counts as already rewarded so nobody gets a surprise payout for ranks earned before rewards existed.
  const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
  const tier = (v: unknown) => Math.max(0, Math.min(3, Math.floor(num(v, 0))))
  for (const slot of SLOTS) {
    s.owned[slot] = tier(r.owned?.[slot])
    s.equipped[slot] = Math.min(s.owned[slot], tier(r.equipped?.[slot]))
  }
  s.coins = Math.max(0, Math.floor(num(r.coins, 0)))
  s.unlockedSectors = Math.max(MAX_SECTOR[s.owned.rocket], Math.floor(num(r.unlockedSectors, 1)))
  s.sector = Math.max(1, Math.min(5, Math.floor(num(r.sector, 1))))
  s.best = typeof r.best === 'object' && r.best ? r.best : {}
  s.careerScore = Math.max(0, num(r.careerScore, 0))
  s.rank = rankFor(s.careerScore).name
  s.runs = Math.max(0, Math.floor(num(r.runs, 0)))
  s.firstRunDone = !!r.firstRunDone
  s.hangarHintSeen = !!r.hangarHintSeen
  s.settings = { sound: r.settings?.sound !== false, shake: r.settings?.shake !== false }
  const v = num(r.version, 1)
  if (v >= 2) {
    const album = typeof r.album === 'object' && r.album ? r.album : {}
    for (const [koi, c] of Object.entries(album)) {
      if (c && typeof c === 'object') s.album[koi] = { at: String(c.at ?? ''), seen: !!c.seen, dupes: Math.max(0, num(c.dupes, 0)) }
    }
    s.milestones = Math.max(0, Math.floor(num(r.milestones, 0)))
    const d = r.daily
    s.daily = {
      lastPlayed: typeof d?.lastPlayed === 'string' ? d.lastPlayed : null,
      streak: Math.max(0, Math.floor(num(d?.streak, 0))), bestStreak: Math.max(0, Math.floor(num(d?.bestStreak, 0))),
      lastScore: Math.max(0, num(d?.lastScore, 0)), lastStars: Math.max(0, Math.floor(num(d?.lastStars, 0))),
    }
    s.rankRewarded = Math.floor(num(r.rankRewarded, 0))
  } else {
    s.rankRewarded = rankFor(s.careerScore).index
  }
  s.rankRewarded = Math.max(0, Math.min(rankFor(s.careerScore).index, s.rankRewarded))
  return s
}

export function loadSave(): Save {
  try {
    return migrate(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null'))
  } catch {
    return freshSave()
  }
}

export function writeSave(s: Save) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)) } catch { /* storage blocked (private mode / iframe) */ }
}

export function rankFor(career: number) {
  let i = 0
  while (i + 1 < RANKS.length && career >= RANKS[i + 1].min) i++
  return { name: RANKS[i].name, index: i, next: RANKS[i + 1] ?? null }
}

/** Buys the next tier of a slot and equips it. Returns the new save, or null if not allowed. */
export function buy(s: Save, slot: Slot): Save | null {
  const tier = s.owned[slot] + 1
  const cost = PRICES[slot][tier]
  if (cost === undefined || s.coins < cost) return null
  const owned = { ...s.owned, [slot]: tier }
  return {
    ...s, coins: s.coins - cost, owned, equipped: { ...s.equipped, [slot]: tier },
    unlockedSectors: Math.max(s.unlockedSectors, MAX_SECTOR[owned.rocket]),
  }
}

export function equip(s: Save, slot: Slot, tier: number): Save {
  if (tier > s.owned[slot]) return s
  return { ...s, equipped: { ...s.equipped, [slot]: tier } }
}
