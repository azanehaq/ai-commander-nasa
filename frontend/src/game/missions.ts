// Per-run missions: 3 objectives rolled deterministically from the run seed and scaled to the sector.
import { BY_KOI } from './album'
import { makeRng } from './rng'
import type { Kind } from './signal'
import { MISSION_COINS, MISSIONS_PER_RUN, MISSION_XP } from './tuning'

export type MissionKind =
  | 'hits'
  | 'category'
  | 'combo'
  | 'perfects'
  | 'avoidTrap'
  | 'livesLeft'
  | 'survive'
  | 'outsmart'
  | 'noSlow'
  | 'predict'

export interface RunMission {
  id: string
  kind: MissionKind
  /** Short HUD label for Observe (compact, <= 18 chars). */
  short: string
  /** Full readable text for Launch and Results. */
  label: string
  target: number
  /** Category name when kind === 'category'. */
  category?: string
  /** Trap kind when kind === 'avoidTrap'. */
  trap?: Exclude<Kind, 'planet' | 'flat'>
  /** True for conditions only finalized when the run ends (don't tick mid-run). */
  hold: boolean
  coins: number
  xp: number
}

export interface MissionSnapshot {
  survived: boolean
  over: boolean
  hits: number
  perfects: number
  bestCombo: number
  outsmarted: number
  lives: number
  slowUsed: number
  predicted: number
  wrongKinds: Partial<Record<Kind | 'none', number>>
  found: string[]
}

export interface MissionProgress {
  mission: RunMission
  current: number
  target: number
  /** 'done' = completed, 'fail' = impossible to finish, 'active' = in progress. */
  status: 'done' | 'fail' | 'active'
}

const TRAP_LABEL: Record<Exclude<Kind, 'planet' | 'flat'>, [string, string]> = {
  eclipse: ['No binaries', 'Tap 0 eclipsing binaries'],
  spot: ['No starspots', 'Tap 0 starspots'],
  spike: ['No glitches', 'Tap 0 glitches'],
  flare: ['No flares', 'Tap 0 flares'],
}

const CAT_SHORT: Record<string, string> = {
  'Hot Jupiter': 'Hot Jupiters',
  'Neptune-like': 'Neptunes',
  'Super-Earth / sub-Neptune': 'Super-Earths',
  'Rocky': 'Rocky worlds',
}

/** Events of a whole run, counted before it starts (see forecast.ts). */
export interface Forecast { planets: number; byCategory: Record<string, number>; gaps: number; aiMistakes: number }

export interface MissionOpts {
  seed: number
  sector: number
  firstRun: boolean
  aiHints: boolean
  roster: string[]
  /** What this run's sky really contains, so no mission can be impossible. */
  sky?: Forecast
  /** Max lives available for this run (defaults to 3). */
  maxLives?: number
}

/** Rolls 3 missions deterministically from the seed. First run always gets 3 welcoming, easy missions. */
export function rollMissions(opts: MissionOpts): RunMission[] {
  const s = Math.max(1, Math.min(5, opts.sector))
  const coins = MISSION_COINS[s - 1]
  const xp = MISSION_XP
  if (opts.firstRun) {
    return [
      { id: 'hits-first', kind: 'hits', short: 'Find 5 planets', label: 'Find 5 planets', target: 5, hold: false, coins, xp },
      { id: 'perf-first', kind: 'perfects', short: '1 PERFECT', label: 'Get 1 PERFECT hit', target: 1, hold: false, coins, xp },
      { id: 'surv-first', kind: 'survive', short: 'Finish run', label: 'Finish the run', target: 1, hold: true, coins, xp },
    ]
  }

  const rng = makeRng(opts.seed ^ 0x4d495353)
  const pool: RunMission[] = []

  const hitTarget = 10 + (s - 1) * 3 + Math.floor(rng() * 4)
  pool.push({
    id: `hits-${hitTarget}`, kind: 'hits',
    short: `Find ${hitTarget}`, label: `Find ${hitTarget} planets`, target: hitTarget, hold: false, coins, xp,
  })

  // A count mission never asks for more than half of what the run offers
  const cats = [...new Set(opts.roster.map((k) => BY_KOI.get(k)?.category).filter(Boolean) as string[])]
    .filter((c) => !opts.sky || opts.sky.byCategory[c] >= 10)
  if (cats.length > 0) {
    const cat = cats[Math.floor(rng() * cats.length)]
    const n = 2 + Math.floor(rng() * 3) + (s >= 4 ? 1 : 0)
    const shortCat = CAT_SHORT[cat] ?? cat
    pool.push({
      id: `cat-${shortCat}-${n}`, kind: 'category', category: cat,
      short: `${n} ${shortCat}`, label: `Find ${n} ${shortCat}`, target: n, hold: false, coins, xp,
    })
  }

  const comboTarget = 5 + (s - 1) * 2 + Math.floor(rng() * 3)
  pool.push({
    id: `combo-${comboTarget}`, kind: 'combo',
    short: `Combo ${comboTarget}`, label: `Reach a ${comboTarget} combo`, target: comboTarget, hold: false, coins, xp,
  })

  const perfTarget = 3 + (s - 1) * 2 + Math.floor(rng() * 3)
  pool.push({
    id: `perf-${perfTarget}`, kind: 'perfects',
    short: `${perfTarget} PERFECT`, label: `Get ${perfTarget} PERFECT hits`, target: perfTarget, hold: false, coins, xp,
  })

  const traps: Exclude<Kind, 'planet' | 'flat'>[] = ['eclipse', 'spot', 'spike', 'flare']
  const trap = traps[Math.floor(rng() * traps.length)]
  const [trapShort, trapLabel] = TRAP_LABEL[trap]
  pool.push({
    id: `avoid-${trap}`, kind: 'avoidTrap', trap,
    short: trapShort, label: trapLabel, target: 1, hold: true, coins, xp,
  })

  const lifeTarget = Math.min(Math.max(2, opts.maxLives ?? 3), 2 + (s >= 3 ? 1 : 0))
  pool.push({
    id: `lives-${lifeTarget}`, kind: 'livesLeft',
    short: `${lifeTarget}+ lives`, label: `Finish with ${lifeTarget}+ lives`, target: lifeTarget, hold: true, coins, xp,
  })

  pool.push({
    id: 'survive', kind: 'survive',
    short: 'Survive run', label: 'Survive the full run', target: 1, hold: true, coins, xp,
  })

  pool.push({
    id: 'no-slow', kind: 'noSlow',
    short: 'No slow-mo', label: 'Use no slow-motion', target: 1, hold: true, coins, xp,
  })

  if (opts.aiHints && (!opts.sky || opts.sky.aiMistakes >= 2)) {
    pool.push({
      id: 'outsmart-1', kind: 'outsmart',
      short: 'Beat AI 1x', label: 'Beat the AI at least once', target: 1, hold: false, coins, xp,
    })
  }

  const gaps = opts.sky?.gaps ?? 0
  if (gaps >= 2) {
    const pTarget = gaps >= 4 ? 2 : 1
    pool.push({
      id: `predict-${pTarget}`, kind: 'predict',
      short: `Predict ${pTarget}`, label: `Predict ${pTarget} transit${pTarget === 1 ? '' : 's'} in a gap`,
      target: pTarget, hold: false, coins: coins + 4, xp,
    })
  }

  // Pick 3 distinct missions, guaranteeing at least 1 mid-run "goal" mission (hold === false) for instant feedback.
  const goals = pool.filter((m) => !m.hold)
  const rest = pool.filter((m) => m.hold)
  const shuffle = <T,>(arr: T[]) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
    }
    return arr
  }
  shuffle(goals)
  shuffle(rest)
  const picked: RunMission[] = []
  if (goals.length) picked.push(goals.shift()!)
  const combined = shuffle([...goals, ...rest])
  while (picked.length < MISSIONS_PER_RUN && combined.length) picked.push(combined.shift()!)
  return picked
}

/** Evaluates a list of missions against the live or final run state. */
export function evaluateMissions(missions: RunMission[], snap: MissionSnapshot): MissionProgress[] {
  return missions.map((mission) => {
    let current = 0
    let status: MissionProgress['status'] = 'active'
    switch (mission.kind) {
      case 'hits':
        current = snap.hits
        status = current >= mission.target ? 'done' : snap.over ? 'fail' : 'active'
        break
      case 'category':
        current = snap.found.filter((k) => BY_KOI.get(k)?.category === mission.category).length
        status = current >= mission.target ? 'done' : snap.over ? 'fail' : 'active'
        break
      case 'combo':
        current = snap.bestCombo
        status = current >= mission.target ? 'done' : snap.over ? 'fail' : 'active'
        break
      case 'perfects':
        current = snap.perfects
        status = current >= mission.target ? 'done' : snap.over ? 'fail' : 'active'
        break
      case 'outsmart':
        current = snap.outsmarted
        status = current >= mission.target ? 'done' : snap.over ? 'fail' : 'active'
        break
      case 'predict':
        current = snap.predicted
        status = current >= mission.target ? 'done' : snap.over ? 'fail' : 'active'
        break
      case 'avoidTrap': {
        const hits = mission.trap ? (snap.wrongKinds[mission.trap] ?? 0) : 0
        current = hits === 0 ? 1 : 0
        if (hits > 0) status = 'fail'
        else if (snap.over) status = snap.survived ? 'done' : 'fail'
        break
      }
      case 'livesLeft':
        current = snap.lives
        if (snap.lives < mission.target) status = 'fail'
        else if (snap.over) status = snap.survived ? 'done' : 'fail'
        break
      case 'survive':
        current = snap.survived ? 1 : 0
        if (snap.over) status = snap.survived ? 'done' : 'fail'
        break
      case 'noSlow':
        current = snap.slowUsed === 0 ? 1 : 0
        if (snap.slowUsed > 0) status = 'fail'
        else if (snap.over) status = snap.survived ? 'done' : 'fail'
        break
    }
    return { mission, current, target: mission.target, status }
  })
}
