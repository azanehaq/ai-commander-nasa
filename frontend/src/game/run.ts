// Glue between the hangar (loadout, sector), the launch event and the engine: run setup and run rewards.
import type { RunConfig } from './engine'
import type { RunMission } from './missions'
import type { Loadout } from './parts'
import type { Kind } from './signal'
import {
  AI_OUTSMART_COINS, COIN_MUL, COINS_FIRST_RUN, COINS_PER_PERFECT, COINS_PER_PLANET, COINS_PER_STAR, COINS_SURVIVED,
  LIVES, LOOK_AHEAD, MISSIONS_PER_RUN, NODE_CLEAR_SECONDS, NODE_STAR_ACCURACY, NOISE_MUL, SECTORS, SHIELD_BONUS_COINS, SLOW_CHARGES, SLOW_SECONDS, STAR_ACCURACY, STAR_COMBO,
  STORM_PENALTY, type RunMods,
} from './tuning'

/** Outcome of the optional launch quick event. */
export type LaunchMod = { kind: 'storm' | 'debris'; success: boolean } | null

/** normal: hangar run. daily: today's scored Daily Star. practice: Daily Star replay, no rewards. weekly: the week's event. */
export type RunMode = 'normal' | 'daily' | 'practice' | 'weekly'
export interface RunSetup {
  loadout: Loadout; sector: number; teach: boolean; aiHints: boolean; launch: LaunchMod; seed: number
  mode: RunMode; roster: string[]
  day?: string // UTC day of a Daily Star, ISO week of a weekly star
  bonusSlow: number // extra slow-motion charges from the commander level
  missions?: RunMission[]
  gapHintSeen?: boolean
  node?: string // star map id; missing for Daily Star runs
  mods?: RunMods
  label?: string
}

export function runConfig(s: RunSetup): RunConfig {
  const l = s.loadout
  const bonus = s.launch?.success
  return {
    seed: s.seed,
    teach: s.teach,
    sector: SECTORS[s.sector - 1],
    lookAhead: LOOK_AHEAD[l.telescope],
    noiseMul: NOISE_MUL[l.camera] * (s.mods?.noise ?? 1),
    lives: LIVES[l.solar] + (bonus && s.launch?.kind === 'storm' ? 1 : 0),
    slowCharges: Math.max(0, SLOW_CHARGES[l.orbit] + s.bonusSlow - (s.launch?.kind === 'debris' && !bonus ? 1 : 0)),
    slowSeconds: SLOW_SECONDS[l.orbit],
    aiHints: s.aiHints,
    roster: s.roster,
    label: s.label ?? (s.mode === 'normal' ? undefined : s.mode === 'weekly' ? 'WEEKLY STAR' : s.mode === 'daily' ? 'DAILY STAR' : 'DAILY STAR · PRACTICE'),
    missions: s.missions,
    gapHintSeen: s.gapHintSeen,
    mods: s.mods,
  }
}

export interface RunStats {
  survived: boolean; score: number; hits: number; perfects: number; planetsSeen: number; wrongTaps: number
  accuracy: number; bestCombo: number; outsmarted: number; found: string[]
  seconds?: number; livesLeft?: number; slowUsed?: number; predicted?: number; sawGap?: boolean; wrongKinds?: Partial<Record<Kind | 'none', number>>
}

export interface CoinLine { label: string; coins: number }
export interface Reward { stars: number; starsWhy: [boolean, boolean, boolean]; coins: number; lines: CoinLine[] }

/** The three stars. On the star map: last a minute (a boss: survive); survive with 2 missions or good accuracy; survive with every mission. */
function starsWhy(r: RunStats, setup: RunSetup, missionsDone: number): [boolean, boolean, boolean] {
  const accurate = r.planetsSeen > 0 && r.accuracy >= NODE_STAR_ACCURACY
  // The first flight always counts: nobody starts the game with a star they have to repeat
  if (setup.node || setup.mode === 'weekly') return [setup.teach || r.survived || (!setup.mods?.boss && (r.seconds ?? 0) >= NODE_CLEAR_SECONDS), r.survived && (missionsDone >= 2 || accurate), r.survived && missionsDone >= MISSIONS_PER_RUN]
  return [r.survived, r.planetsSeen > 0 && r.accuracy >= STAR_ACCURACY, r.bestCombo >= STAR_COMBO]
}

export function reward(r: RunStats, setup: RunSetup, firstRun: boolean, missionsDone = 0): Reward {
  const why = starsWhy(r, setup, missionsDone)
  const stars = why.filter(Boolean).length
  const sector = SECTORS[setup.sector - 1]
  const antenna = COIN_MUL[setup.loadout.antenna]
  const lines: CoinLine[] = []
  const add = (label: string, coins: number) => { if (coins) lines.push({ label, coins: Math.round(coins) }) }

  const planets = r.hits * COINS_PER_PLANET + r.perfects * COINS_PER_PERFECT
  add(`${r.hits} planet${r.hits === 1 ? '' : 's'}${r.perfects ? `, ${r.perfects} perfect` : ''}`, planets)
  if (antenna > 1) add(`Antenna x${antenna}`, planets * (antenna - 1))
  add('Survived the run', r.survived ? COINS_SURVIVED : 0)
  add(`${stars} star${stars === 1 ? '' : 's'}`, stars * COINS_PER_STAR)
  add('Beat the AI', r.outsmarted * AI_OUTSMART_COINS)
  let subtotal = lines.reduce((a, l) => a + l.coins, 0)
  if (sector.coinMul > 1) { add(`Sector ${sector.id} x${sector.coinMul}`, subtotal * (sector.coinMul - 1)); subtotal = lines.reduce((a, l) => a + l.coins, 0) }

  if (setup.launch?.kind === 'debris' && setup.launch.success) add('Dodged the debris', SHIELD_BONUS_COINS)
  if (setup.launch?.kind === 'storm' && !setup.launch.success) add('Solar storm damage', -subtotal * STORM_PENALTY)
  if (firstRun) add('Welcome bonus', COINS_FIRST_RUN)
  return { stars, starsWhy: why, coins: Math.max(0, lines.reduce((a, l) => a + l.coins, 0)), lines }
}
