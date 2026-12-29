// The one save object. Versioned so it can be migrated. Stored in the CrazyGames data module when there is one.
import { cloudStore } from '../platform/crazygames'
import { STARTER, type Loadout } from './parts'
import { NODE_BY_ID, NODES } from './campaign'
import type { DailyMissionState } from './dailyMissions'
import { levelInfo, paintUnlocked, xpForLevel } from './level'
import { cleanName } from './name'
import type { WeeklyState } from './weekly'
import { MAX_SECTOR, OLD_RANK_SCORES, PAINTS, PRICES, RANKS, SLOTS, XP_RUN, type Slot } from './tuning'

const SAVE_KEY = 'ai-commander-planet-hunter'
const MOVED_KEY = `${SAVE_KEY}:moved` // set once the localStorage save was copied to the data module
export const SAVE_VERSION = 7

/** One album card. `at`: UTC day it was found. `seen`: opened in the album since it was found. */
export interface CardState { at: string; seen: boolean; dupes: number }
export interface DailyState { lastPlayed: string | null; streak: number; bestStreak: number; lastScore: number; lastStars: number }

export interface SectorBest { score: number; stars: number }

/** Counters over all runs, for achievements and daily missions. */
export interface LifetimeStats {
  planets: number; perfects: number; outsmarted: number; bestCombo: number; bestScore: number
  lasted: number // runs that lasted at least NODE_CLEAR_SECONDS
  dailies: number; weeklies: number; chests: number
}
const NO_STATS: LifetimeStats = { planets: 0, perfects: 0, outsmarted: 0, bestCombo: 0, bestScore: 0, lasted: 0, dailies: 0, weeklies: 0, chests: 0 }

export interface Save {
  version: typeof SAVE_VERSION
  coins: number
  owned: Loadout // highest tier owned per slot; every lower tier is owned too
  equipped: Loadout
  unlockedSectors: number // highest sector ever unlocked
  sector: number // last selected sector
  best: Record<number, SectorBest>
  careerScore: number
  runs: number
  firstRunDone: boolean
  hangarHintSeen: boolean
  settings: { sound: boolean; shake: boolean }
  // ---- added in version 2 ----
  album: Record<string, CardState>
  milestones: number // album milestones already rewarded
  daily: DailyState
  // ---- added in version 3 ----
  xp: number
  levelRewarded: number // highest level already rewarded
  name: string | null // commander name typed on this device; CrazyGames usernames are never stored
  nameAsked: boolean // the name question was answered or skipped
  paint: string // spacecraft paint id
  // ---- added in version 4 ----
  missionsCompleted: number
  // ---- added in version 5 ----
  gapHintSeen: boolean
  predictedTotal: number
  // ---- added in version 6 ----
  nodes: Record<string, SectorBest> // star map: best score and stars per star
  selectedNode: string | null // picked on the map; null = the next one
  // ---- added in version 7 ----
  stats: LifetimeStats
  achievements: string[] // ids already paid
  dailyMissions: DailyMissionState
  weekly: WeeklyState
}

export function freshSave(): Save {
  return {
    version: SAVE_VERSION, coins: 0, owned: { ...STARTER }, equipped: { ...STARTER }, unlockedSectors: 1, sector: 1,
    best: {}, careerScore: 0, runs: 0, firstRunDone: false, hangarHintSeen: false,
    settings: { sound: true, shake: true },
    album: {}, milestones: 0, daily: { lastPlayed: null, streak: 0, bestStreak: 0, lastScore: 0, lastStars: 0 },
    xp: 0, levelRewarded: 1, name: null, nameAsked: false, paint: PAINTS[0].id,
    missionsCompleted: 0,
    gapHintSeen: false, predictedTotal: 0,
    nodes: {}, selectedNode: null,
    stats: { ...NO_STATS }, achievements: [], dailyMissions: { day: '', start: [], claimed: false }, weekly: { week: '', score: 0, stars: 0 },
  }
}

/** Upgrades any older or partial save to the current shape. Unknown/broken data falls back to defaults. */
function migrate(raw: unknown): Save {
  const s = freshSave()
  if (!raw || typeof raw !== 'object') return s
  const r = raw as Partial<Save>
  // v1->v2: album/milestones/daily. v2->v3: levels/name/paint. v3->v4: missionsCompleted. v4->v5: gapHintSeen/predictedTotal.
  // v5->v6: star map; a sector already survived counts as cleared up to its boss.
  // v6->v7: lifetime stats, achievements, daily missions, weekly star. Stats start from what the old save can prove.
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
  s.runs = Math.max(0, Math.floor(num(r.runs, 0)))
  s.firstRunDone = !!r.firstRunDone
  s.hangarHintSeen = !!r.hangarHintSeen
  s.settings = { sound: r.settings?.sound !== false, shake: r.settings?.shake !== false }
  const v = num(r.version, 1)
  if (v >= 6) {
    for (const [id, n] of Object.entries(r.nodes ?? {})) {
      if (NODE_BY_ID.has(id) && n) s.nodes[id] = { score: Math.max(0, num(n.score, 0)), stars: Math.max(0, Math.min(3, Math.floor(num(n.stars, 0)))) }
    }
    s.selectedNode = r.selectedNode && NODE_BY_ID.has(r.selectedNode) ? r.selectedNode : null
  } else {
    for (const n of NODES) {
      const best = s.best[n.sector]
      if (!n.boss && best?.stars >= 1) s.nodes[n.id] = n.index === 1 ? { ...best } : { score: 0, stars: 1 }
    }
  }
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
  }
  if (v >= 7) {
    for (const k of Object.keys(NO_STATS) as (keyof LifetimeStats)[]) s.stats[k] = Math.max(0, num(r.stats?.[k], 0))
    s.achievements = Array.isArray(r.achievements) ? r.achievements.filter((a) => typeof a === 'string') : []
    const m = r.dailyMissions
    if (m && Array.isArray(m.start)) s.dailyMissions = { day: String(m.day), start: m.start.map((n) => num(n, 0)), claimed: !!m.claimed }
    if (r.weekly) s.weekly = { week: String(r.weekly.week), score: Math.max(0, num(r.weekly.score, 0)), stars: Math.max(0, Math.min(3, num(r.weekly.stars, 0))) }
  } else {
    const best = Object.values(s.best)
    s.stats.planets = Object.values(s.album).reduce((a, c) => a + 1 + c.dupes, 0)
    s.stats.bestScore = Math.max(0, s.daily.lastScore, ...best.map((b) => num(b?.score, 0)))
    s.stats.bestCombo = v < 6 && best.some((b) => b?.stars === 3) ? 10 : 0 // three stars needed a combo of 10 back then
    s.stats.dailies = s.daily.bestStreak
  }
  if (v >= 3) {
    s.xp = Math.max(0, num(r.xp, 0))
    s.levelRewarded = Math.max(1, Math.min(levelInfo(s.xp).level, Math.floor(num(r.levelRewarded, 1))))
    s.name = typeof r.name === 'string' ? cleanName(r.name) : null
    s.nameAsked = !!r.nameAsked
    const paint = PAINTS.find((p) => p.id === r.paint)
    if (paint && paintUnlocked(paint, s)) s.paint = paint.id
  } else {
    // Older players start at the level their career is worth, never below the rank they already had. Those levels count
    // as rewarded: their ranks were paid when they were earned.
    const rank = OLD_RANK_SCORES.filter((min) => s.careerScore >= min).length - 1
    const perRun = XP_RUN + 60 + Math.sqrt(s.careerScore / Math.max(1, s.runs)) // 60: typical planets and stars
    s.xp = Math.round(Math.max(s.runs * perRun, xpForLevel(RANKS[rank].minLevel)))
    s.levelRewarded = levelInfo(s.xp).level
  }
  if (v >= 4) {
    s.missionsCompleted = Math.max(0, Math.floor(num(r.missionsCompleted, 0)))
  }
  if (v >= 5) {
    s.gapHintSeen = !!r.gapHintSeen
    s.predictedTotal = Math.max(0, Math.floor(num(r.predictedTotal, 0)))
  }
  return s
}

const parse = (raw: string | null): unknown => { try { return JSON.parse(raw ?? 'null') } catch { return null } }
const local = {
  get: (key: string) => { try { return localStorage.getItem(key) } catch { return null } },
  set: (key: string, v: string) => { try { localStorage.setItem(key, v) } catch { /* storage blocked (private mode / iframe) */ } },
}
let cloudFailed = false // the data module threw (switched off, limit reached): use localStorage for this session

/** Reads the save from the platform's data module if there is one, otherwise from localStorage. */
export function loadSave(): Save {
  const cloud = cloudStore()
  if (cloud && !cloudFailed) {
    try {
      const raw = cloud.getItem(SAVE_KEY)
      if (raw !== null) return migrate(parse(raw))
      // Nothing in the cloud yet: bring over the progress saved in this browser, once
      const old = local.get(SAVE_KEY)
      if (old === null || local.get(MOVED_KEY)) return freshSave()
      const s = migrate(parse(old))
      cloud.setItem(SAVE_KEY, JSON.stringify(s))
      local.set(MOVED_KEY, '1')
      return s
    } catch { cloudFailed = true }
  }
  return migrate(parse(local.get(SAVE_KEY)))
}

export function writeSave(s: Save) {
  const json = JSON.stringify(s)
  const cloud = cloudStore()
  if (cloud && !cloudFailed) {
    try { cloud.setItem(SAVE_KEY, json); return } catch { cloudFailed = true }
  }
  local.set(SAVE_KEY, json)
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

/** Pays for something other than a part. Returns the new save, or null if there are not enough coins. */
export function spend(s: Save, coins: number): Save | null {
  return s.coins < coins ? null : { ...s, coins: s.coins - coins }
}

export function equip(s: Save, slot: Slot, tier: number): Save {
  if (tier > s.owned[slot]) return s
  return { ...s, equipped: { ...s.equipped, [slot]: tier } }
}
