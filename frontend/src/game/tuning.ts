// Every economy and difficulty number in one place. Change values here, not in the screens.
// Index = tier: 0 = free starter, 1..3 = upgrades.

export type Slot = 'telescope' | 'camera' | 'solar' | 'antenna' | 'rocket' | 'orbit'
export const SLOTS: Slot[] = ['telescope', 'camera', 'solar', 'antenna', 'rocket', 'orbit']
export const TIERS = 4

// ---- shop prices (coins) ----
export const PRICES: Record<Slot, readonly number[]> = {
  telescope: [0, 60, 220, 500],
  camera: [0, 70, 200, 450],
  solar: [0, 60, 180, 420],
  antenna: [0, 50, 160, 400],
  rocket: [0, 250, 500, 1000],
  orbit: [0, 70, 200, 450],
}

// ---- what each part does in OBSERVE ----
export const LOOK_AHEAD = [2.0, 2.35, 2.7, 3.1] as const // telescope: seconds of curve visible ahead of the line
export const NOISE_MUL = [1, 0.8, 0.62, 0.45] as const // camera: measurement noise multiplier
export const LIVES = [3, 4, 5, 6] as const // solar panels: battery = lives
export const COIN_MUL = [1, 1.25, 1.5, 2] as const // antenna: coins per planet multiplier
export const MAX_SECTOR = [1, 2, 4, 5] as const // rocket: highest sector it can reach
export const SLOW_CHARGES = [1, 2, 2, 3] as const // orbit: slow-motion uses per run
export const SLOW_SECONDS = [3, 4, 5, 6] as const // orbit: real seconds each slow-motion lasts
export const SLOW_FACTOR = 0.5 // game speed while slow-motion is on
export const SLOW_COOLDOWN = 6 // real seconds between two slow-motion uses

// ---- engineering constraints (simplified from the old mission engine) ----
export const BUS = { mass: 300, power: -150 } // spacecraft body, always on board
export const MASS: Record<Exclude<Slot, 'rocket' | 'orbit'>, readonly number[]> = {
  telescope: [150, 300, 550, 850],
  camera: [40, 70, 100, 130],
  solar: [40, 80, 130, 190],
  antenna: [10, 25, 45, 70],
}
export const POWER: Record<Exclude<Slot, 'rocket' | 'orbit'>, readonly number[]> = {
  telescope: [-40, -60, -90, -120],
  camera: [-50, -90, -130, -180],
  solar: [400, 600, 850, 1150],
  antenna: [-20, -50, -90, -140],
}
export const ROCKET_CAPACITY = [900, 1200, 1600, 2200] as const // kg

// ---- sectors ----
export interface Sector {
  id: number
  name: string
  startSpeed: number // scroll speed at the start of the run
  maxSpeed: number // scroll speed at the end of the run
  trapRate: number // share of events that are traps (0..1)
  noise: number // extra noise multiplier
  difficulty: number // 0..1 head start on the "noisier planets" ramp
  coinMul: number
}
export const SECTORS: Sector[] = [
  { id: 1, name: 'Home Field', startSpeed: 1.0, maxSpeed: 1.8, trapRate: 0.45, noise: 1.0, difficulty: 0, coinMul: 1 },
  { id: 2, name: 'Cygnus Rim', startSpeed: 1.1, maxSpeed: 1.95, trapRate: 0.48, noise: 1.08, difficulty: 0.15, coinMul: 1.4 },
  { id: 3, name: 'Lyra Drift', startSpeed: 1.2, maxSpeed: 2.1, trapRate: 0.52, noise: 1.16, difficulty: 0.3, coinMul: 1.8 },
  { id: 4, name: 'Dark Reach', startSpeed: 1.32, maxSpeed: 2.25, trapRate: 0.56, noise: 1.24, difficulty: 0.45, coinMul: 2.3 },
  { id: 5, name: 'Deep Field', startSpeed: 1.45, maxSpeed: 2.4, trapRate: 0.6, noise: 1.32, difficulty: 0.6, coinMul: 3 },
]

// ---- run ----
export const RUN_SECONDS = 90
export const PRACTICE_SECONDS = 20 // first run only: no lives lost, guided hints
export const RAMP_START = 20 // speed stays at startSpeed until here, then ramps to maxSpeed

// ---- rewards ----
export const COINS_PER_PLANET = 2
export const COINS_PER_PERFECT = 1 // on top of COINS_PER_PLANET
export const COINS_SURVIVED = 15
export const COINS_PER_STAR = 5
export const COINS_FIRST_RUN = 50 // welcome bonus so the first upgrade is affordable right away
export const STAR_ACCURACY = 0.8
export const STAR_COMBO = 10

// ---- AI Scientist ----
export const AI_THRESHOLD = 0.4 // same decision threshold the CNN was validated with (backend cnn_config_1000.json)
export const AI_HINT_CHANCE = 0.4 // share of eligible events (real Kepler curves only) that get a hint
export const AI_OUTSMART_POINTS = 200
export const AI_OUTSMART_COINS = 5

// ---- launch quick event ----
export const LAUNCH_EVENT_CHANCE = 0.5
export const LAUNCH_EVENT_WINDOW = 1.6 // seconds to react
export const SHIELD_BONUS_COINS = 20
export const STORM_PENALTY = 0.1 // share of run coins lost when the shield is missed

// ---- ranks (career score) ----
export const RANKS: { name: string; min: number }[] = [
  { name: 'Cadet', min: 0 },
  { name: 'Explorer', min: 15_000 },
  { name: 'Mission Specialist', min: 60_000 },
  { name: 'Elite Commander', min: 180_000 },
]
