// Static parts catalog and loadout checks. Ported from backend/app/engine.py (COMPONENTS, evaluate_design)
// and simplified to two constraints: mass vs rocket capacity, and power demand vs solar generation.
// Tiers 0-2 keep the old part names; tier 3 is new. Numbers live in tuning.ts.
import {
  BUS, COIN_MUL, LIVES, LOOK_AHEAD, MASS, MAX_SECTOR, NOISE_MUL, POWER, PRICES, ROCKET_CAPACITY,
  SLOW_CHARGES, SLOW_SECONDS, type Slot,
} from './tuning'

export type Loadout = Record<Slot, number>

type Four = [string, string, string, string]
/** tiers: full names; short: max ~14 characters, for the 2-column phone cards. */
export interface SlotInfo { label: string; does: string; tiers: Four; short: Four }

export const SLOT_INFO: Record<Slot, SlotInfo> = {
  telescope: { label: 'Telescope', does: 'See dips coming sooner',
    tiers: ['Pathfinder 0.3 m', 'Kepler-class 0.95 m', 'Deep-Field 1.4 m', 'Titan 2.4 m'],
    short: ['Pathfinder', 'Kepler-class', 'Deep-Field', 'Titan'] },
  camera: { label: 'Camera', does: 'Less noise on the light curve',
    tiers: ['Single-CCD Photometer', 'Wide-Field CCD Array', 'Precision Photometer', 'Cryo Photometer'],
    short: ['Single CCD', 'Wide-Field CCD', 'Precision', 'Cryo'] },
  solar: { label: 'Solar panels', does: 'Bigger battery = more lives',
    tiers: ['Twin Panels', 'Quad Array', 'Deployable Wings', 'Roll-Out Arrays'],
    short: ['Twin Panels', 'Quad Array', 'Wings', 'Roll-Out'] },
  antenna: { label: 'Antenna', does: 'More coins per planet',
    tiers: ['Low-Gain Antenna', 'High-Gain Dish', 'Ka-Band Dish', 'Laser Comms'],
    short: ['Low-Gain', 'High-Gain', 'Ka-Band', 'Laser Comms'] },
  rocket: { label: 'Rocket', does: 'Lifts more, reaches harder sectors',
    tiers: ['Light Lift Rocket', 'Medium Lift Rocket', 'Heavy Lift Rocket', 'Super Heavy Rocket'],
    short: ['Light Lift', 'Medium Lift', 'Heavy Lift', 'Super Heavy'] },
  orbit: { label: 'Orbit', does: 'Slow-motion power-up',
    tiers: ['Low Earth Orbit', 'Earth-Trailing Orbit', 'Sun-Earth L2', 'Deep Halo Orbit'],
    short: ['Low Earth', 'Earth-Trailing', 'Sun-Earth L2', 'Deep Halo'] },
}

export const STARTER: Loadout = { telescope: 0, camera: 0, solar: 0, antenna: 0, rocket: 0, orbit: 0 }

export const price = (slot: Slot, tier: number) => PRICES[slot][tier]

/** One-line gameplay effect of a part, for the shop cards. */
export function effectText(slot: Slot, tier: number): string {
  switch (slot) {
    case 'telescope': return `Look-ahead ${LOOK_AHEAD[tier].toFixed(2).replace(/0$/, '')} s`
    case 'camera': return `Noise ${Math.round(NOISE_MUL[tier] * 100)}%`
    case 'solar': return `${LIVES[tier]} lives · +${POWER.solar[tier]} W`
    case 'antenna': return `Coins x${COIN_MUL[tier]}`
    case 'rocket': return `Lifts ${ROCKET_CAPACITY[tier]} kg · Sector 1-${MAX_SECTOR[tier]}`
    case 'orbit': return `Slow-mo ${SLOW_CHARGES[tier]}x ${SLOW_SECONDS[tier]} s`
  }
}

/** Mass (kg) and power (W, negative = uses) a part adds, if any. */
export function partStats(slot: Slot, tier: number): { mass?: number; power?: number } {
  if (slot === 'rocket' || slot === 'orbit') return {}
  return { mass: MASS[slot][tier], power: POWER[slot][tier] }
}

export interface Check { id: 'mass' | 'power'; label: string; ok: boolean; detail: string; reason: string }
export interface Evaluation { mass: number; capacity: number; demand: number; generation: number; checks: Check[]; ready: boolean; reason: string | null }

export function evaluate(l: Loadout): Evaluation {
  const mass = BUS.mass + MASS.telescope[l.telescope] + MASS.camera[l.camera] + MASS.solar[l.solar] + MASS.antenna[l.antenna]
  const capacity = ROCKET_CAPACITY[l.rocket]
  const demand = -(BUS.power + POWER.telescope[l.telescope] + POWER.camera[l.camera] + POWER.antenna[l.antenna])
  const generation = POWER.solar[l.solar]
  const checks: Check[] = [
    { id: 'mass', label: 'Rocket can lift it', ok: mass <= capacity, detail: `${mass} / ${capacity} kg`,
      reason: `Too heavy: ${mass} kg, rocket lifts ${capacity} kg. Upgrade the rocket or use a lighter part.` },
    { id: 'power', label: 'Enough solar power', ok: generation >= demand, detail: `${demand} / ${generation} W`,
      reason: `Not enough power: needs ${demand} W, panels give ${generation} W. Upgrade the solar panels.` },
  ]
  const failed = checks.find((c) => !c.ok)
  return { mass, capacity, demand, generation, checks, ready: !failed, reason: failed?.reason ?? null }
}

/** Ids understood by the old SpacecraftPreview / launch art. */
export function previewDesign(l: Loadout) {
  const pick = <T,>(list: T[], tier: number) => list[Math.min(list.length - 1, tier)]
  return {
    telescope: pick(['tel_small', 'tel_medium', 'tel_large'], l.telescope),
    instrument: pick(['ins_basic', 'ins_wide', 'ins_precision'], l.camera),
    solar: pick(['sol_small', 'sol_medium', 'sol_large'], l.solar),
    antenna: pick(['ant_low', 'ant_high', 'ant_ka'], l.antenna),
    launch: pick(['lv_light', 'lv_medium', 'lv_heavy'], l.rocket),
    orbit: pick(['leo', 'trailing', 'l2'], l.orbit),
  }
}

