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
export const REVIVE_LIVES = 2 // lives after a revive
// Coins for a revive, by sector 1..5. About a third of a decent run there: worth it for a good run, not for every run.
export const REVIVE_COINS = [30, 45, 60, 80, 110] as const
export const RAMP_START = 20 // speed stays at startSpeed until here, then ramps to maxSpeed

// ---- rewarded ads (only offered where the platform has them) ----
export const REWARDED_GAP_SECONDS = 180 // at least this long between two offers

// ---- rewards ----
export const COINS_PER_PLANET = 2
export const COINS_PER_PERFECT = 1 // on top of COINS_PER_PLANET
export const COINS_SURVIVED = 15
export const COINS_PER_STAR = 5
export const COINS_FIRST_RUN = 50 // welcome bonus so the first upgrade is affordable right away
export const STAR_ACCURACY = 0.8
export const STAR_COMBO = 10

// ---- AI Scientist ----
export const AI_THRESHOLD = 0.4 // same decision threshold the CNN was validated with (see tools/export_curves.py)
export const AI_HINT_CHANCE = 0.4 // share of eligible events (real Kepler curves only) that get a hint
export const AI_OUTSMART_POINTS = 200
export const AI_OUTSMART_COINS = 5

// ---- launch quick event ----
export const LAUNCH_EVENT_CHANCE = 0.5
export const LAUNCH_EVENT_WINDOW = 1.6 // seconds to react
export const SHIELD_BONUS_COINS = 20
export const STORM_PENALTY = 0.1 // share of run coins lost when the shield is missed

// ---- commander level ----
export const MAX_LEVEL = 50
// XP of a run = XP_RUN + sqrt(score) + planets x XP_PER_PLANET + stars x XP_PER_STAR (+ XP_DAILY).
// The square root matters: a skilled player scores about 7 times as much, but should level about twice as fast.
export const XP_PER_PLANET = 2
export const XP_PER_STAR = 15
export const XP_RUN = 40 // for playing at all, so a bad run still moves the bar
export const XP_DAILY = 50 // scored Daily Star
/** XP needed to go from `level` to the next one: quick at first, then steadily slower. Any first run reaches level 2. */
export const xpToNext = (level: number) => (level === 1 ? XP_RUN : Math.round((120 + 25 * (level - 2) + (level - 2) ** 2) / 5) * 5)
/** Coins for reaching `level`. Small on purpose: runs, not levels, pay for the shop. */
export const levelCoins = (level: number) => 5 + Math.floor(level / 5) * 5

export const RANKS: { name: string; minLevel: number }[] = [
  { name: 'Cadet', minLevel: 1 },
  { name: 'Explorer', minLevel: 10 },
  { name: 'Mission Specialist', minLevel: 20 },
  { name: 'Elite Commander', minLevel: 35 },
]
export const RANK_REWARD = [0, 100, 250, 500] // extra coins on promotion (index matches RANKS)
export const OLD_RANK_SCORES = [0, 15_000, 60_000, 180_000] // career scores of the ranks before levels existed (old saves)

/** Spacecraft paints, unlocked by a commander level, a sector's boss or a number of weekly stars: [tube light, tube dark, body light, body dark]. */
export interface Paint { id: string; name: string; level?: number; boss?: number; weekly?: number; tube: [string, string]; body: [string, string] }
export const PAINTS: Paint[] = [
  { id: 'standard', name: 'Standard', level: 1, tube: ['#f1f5f9', '#64748b'], body: ['#fcd34d', '#b45309'] },
  { id: 'crimson', name: 'Crimson', level: 5, tube: ['#fecaca', '#b91c1c'], body: ['#e2e8f0', '#475569'] },
  { id: 'emerald', name: 'Emerald', level: 10, tube: ['#bbf7d0', '#047857'], body: ['#fde68a', '#a16207'] },
  { id: 'violet', name: 'Violet', level: 20, tube: ['#e9d5ff', '#7e22ce'], body: ['#a5f3fc', '#0e7490'] },
  { id: 'stealth', name: 'Stealth', level: 30, tube: ['#64748b', '#0f172a'], body: ['#fb923c', '#9a3412'] },
  { id: 'gold', name: 'Solid Gold', level: 50, tube: ['#fef3c7', '#d97706'], body: ['#fde047', '#a16207'] },
  { id: 'boss1', name: 'Gatekeeper', boss: 1, tube: ['#a5f3fc', '#0e7490'], body: ['#fecdd3', '#be123c'] },
  { id: 'boss2', name: 'Twin Crown', boss: 2, tube: ['#f5d0fe', '#a21caf'], body: ['#fef08a', '#ca8a04'] },
  { id: 'boss3', name: 'Conductor', boss: 3, tube: ['#99f6e4', '#115e59'], body: ['#d9f99d', '#4d7c0f'] },
  { id: 'boss4', name: 'Devourer', boss: 4, tube: ['#fda4af', '#4c0519'], body: ['#c4b5fd', '#4c1d95'] },
  { id: 'boss5', name: 'Origin', boss: 5, tube: ['#ffffff', '#38bdf8'], body: ['#ffffff', '#f472b6'] },
  { id: 'weekly1', name: 'Comet', weekly: 1, tube: ['#e0f2fe', '#0369a1'], body: ['#fed7aa', '#ea580c'] },
  { id: 'weekly4', name: 'Aurora', weekly: 4, tube: ['#bbf7d0', '#7e22ce'], body: ['#a5f3fc', '#15803d'] },
]
/** Each level listed here gives one extra slow-motion charge per run, for good. */
export const SLOW_BONUS_LEVELS = [15, 40]

// ---- planet album ----
// Categories from real catalog values (KOI table: koi_prad, koi_teq, koi_period). Empty ones are dropped at load.
export const SIZE_CATEGORIES: { id: string; name: string; minRadius: number }[] = [
  { id: 'giant', name: 'Hot Jupiter', minRadius: 6 },
  { id: 'neptune', name: 'Neptune-like', minRadius: 3 },
  { id: 'super', name: 'Super-Earth / sub-Neptune', minRadius: 1.25 },
  { id: 'rocky', name: 'Rocky', minRadius: 0 },
]
export const TAGS: { id: string; name: string; test: (p: { teq: number; period: number }) => boolean }[] = [
  { id: 'lava', name: 'Lava World', test: (p) => p.teq >= 1500 },
  { id: 'usp', name: 'Ultra-short orbit', test: (p) => p.period < 1 },
]
// Rarity from how hard the dip is to see: planets are ranked by SNR (clearest first); the engine only
// uses the clearest share 0.35 + 0.65 x difficulty, so dimmer planets appear later in a run or in harder sectors.
export type Rarity = 'common' | 'rare' | 'epic'
export const RARITY_SHARE = { common: 0.36, rare: 0.7 } // rank share up to which a planet is common / rare; rest epic
export const ROSTER_SIZE = 4 // different planets in one run
export const FIRST_ROSTER = 4 // run 1: this many common planets
export const ROSTER_REACH = 0.7 // a planet can be in a run if it unlocks before this much of the difficulty ramp
export const RARITY_WEIGHT: Record<Rarity, readonly number[]> = { // by sector 1..5: harder sectors favour rarer cards
  common: [1, 1, 1, 1, 1],
  rare: [0.45, 0.7, 0.9, 1.1, 1.3],
  epic: [0.15, 0.35, 0.6, 0.9, 1.2],
}
export const UNOWNED_BIAS = 1.15 // planets not yet in the album are this much more likely to be picked
export const DUPLICATE_COINS: Record<Rarity, number> = { common: 1, rare: 3, epic: 6 } // per known planet hit, once per run
export const ALBUM_MILESTONES: { share: number; coins: number }[] = [
  { share: 0.25, coins: 60 }, { share: 0.5, coins: 120 }, { share: 0.75, coins: 250 }, { share: 1, coins: 600 },
]

// ---- daily star ----
export const DAILY_SECTOR = 2 // difficulty of the daily run
export const DAILY_COMPLETE_COINS = 40 // finishing the daily run (all lives not lost)
export const DAILY_THREE_STAR_COINS = 40 // extra for 3 stars
export const DAILY_STREAK_COINS = 10 // per day of streak...
export const DAILY_STREAK_CAP = 7 // ...counting at most this many days

// ---- star map ----
export type ModifierId = 'calm' | 'noisy' | 'binary' | 'flare' | 'rhythm' | 'gaps' | 'spotted' | 'twin' | 'boss'
/** What makes a run different. Multipliers unless noted; a missing value means the sector's own. */
export interface RunMods {
  noise?: number; trapRate?: number; eclipseWeight?: number; spotWeight?: number; flareWeight?: number
  rhythmPlanets?: 0 | 1 | 2; gapChance?: number // both absolute
  runSeconds?: number; boss?: boolean
}
export const NODE_MODS: Record<ModifierId, { name: string; hint: string; mods: RunMods }> = {
  calm: { name: 'Calm Star', hint: 'Few traps and a clean signal.', mods: { trapRate: 0.35, noise: 0.85, gapChance: 0 } },
  noisy: { name: 'Noisy Star', hint: 'A restless signal. A better camera helps.', mods: { noise: 1.5 } },
  binary: { name: 'Binary Field', hint: 'Many eclipsing stars. Watch the red line.', mods: { eclipseWeight: 3.5 } },
  flare: { name: 'Flare Storm', hint: 'Bursts of light. Planets only ever dim a star.', mods: { flareWeight: 4 } },
  rhythm: { name: 'Rhythm Star', hint: 'Learn the orbit and tap to its beat.', mods: { rhythmPlanets: 1, trapRate: 0.4, gapChance: 0.35 } },
  gaps: { name: 'Data Gaps', hint: 'Parts of the curve are missing. Predict the transit.', mods: { gapChance: 0.85 } },
  spotted: { name: 'Spotted Giant', hint: 'Wide starspots. Only narrow dips are planets.', mods: { spotWeight: 5, rhythmPlanets: 1 } },
  twin: { name: 'Twin Worlds', hint: 'Two planets, two rhythms.', mods: { rhythmPlanets: 2, gapChance: 0.4 } },
  boss: { name: 'Boss Star', hint: 'Two minutes, two planets, many gaps.', mods: { rhythmPlanets: 2, gapChance: 0.7, trapRate: 0.3 } },
}
export const NODE_CLEAR_SECONDS = 60 // first star: last this long (a boss must be survived to the end)
export const NODE_STAR_ACCURACY = 0.8 // second star: this accuracy, or 2 of the 3 missions
export const BOSS_SECONDS = 120
export const BOSS_COINS = [120, 180, 260, 360, 500] as const // first win only, by sector 1..5
export const BOSS_XP = 80 // first win only

// ---- daily missions ----
// Counters over a whole UTC day. Only things every player can do, also on the very first star. '#' = the target.
export const DAILY_MISSION_POOL = {
  planets: { label: 'Find # planets', targets: [50, 70, 90] },
  perfects: { label: 'Get # PERFECT hits', targets: [12, 18, 25] },
  missions: { label: 'Complete # run missions', targets: [4, 5, 6] },
  runs: { label: 'Finish # runs', targets: [3, 4] },
  points: { label: 'Score # points in total', targets: [6000, 9000, 12000] },
  lasted: { label: 'Last 60 seconds in # runs', targets: [2, 3] },
  daily: { label: 'Play the Daily Star', targets: [1] },
}
export const CHEST_COINS = 60
export const CHEST_XP = 40

// ---- weekly star ----
export const WEEKLY_SECTOR = 2 // speed and planets of the weekly run
export const WEEKLY_COINS = 100 // first clear of the week
export const WEEKLY_XP = 60
export const WEEKLY_COMBOS: readonly [ModifierId, ModifierId][] = [
  ['flare', 'gaps'], ['twin', 'noisy'], ['binary', 'gaps'], ['spotted', 'flare'], ['noisy', 'gaps'], ['twin', 'binary'], ['spotted', 'gaps'], ['twin', 'flare'],
]
export const WEEKLY_NAMES = ['Wildfire', 'Riptide', 'Kaleidoscope', 'Tempest', 'Mirage', 'Nightjar', 'Avalanche', 'Pinwheel', 'Thunderhead', 'Quicksilver']

// ---- run missions ----
export const MISSION_COINS = [6, 10, 14, 18, 25] as const // coins per completed mission, by sector 1..5
export const MISSION_XP = 5 // XP per completed mission
export const MISSION_ALL_BONUS = 10 // extra coins for completing all 3 missions in one run
export const MISSIONS_PER_RUN = 3

// ---- transit rhythm & data gaps ----
export const RHYTHM_PERIOD = [6.2, 7.8] as const // orbit period range (in u) of the first periodic planet; never below 5.2
export const RHYTHM_RESONANCE = 1.5 // the second planet's period, as a multiple of the first (see the engine before changing)
export const RHYTHM_REVEAL_TRANSITS = 2 // transits seen before timeline rhythm ticks appear
export const DATA_GAP_WIDTH = [1.35, 1.85] as const // cloud cover width (in u) centered on a predictable planet
export const DATA_GAP_CHANCE = [0, 0.3, 0.4, 0.5, 0.6] as const // by sector 1..5 (0 on teach run)
export const MIN_GAP_SPACING = 12 // minimum distance (in u) between two data gaps so they feel special
export const PREDICT_BONUS_POINTS = 100 // extra points (x multiplier) for hitting a planet inside a data gap
export const MIN_EVENT_GAP = 0.28 // minimum clear baseline (in u) between any two events
