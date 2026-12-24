// Builds the setup of a run (seed, sector, planets) from the save.
import { pickRoster } from './album'
import { daySeed, today } from './daily'
import { bonusSlow, levelInfo } from './level'
import { makeRng } from './rng'
import type { RunMode, RunSetup } from './run'
import type { Save } from './save'
import { DAILY_SECTOR, FIRST_ROSTER, ROSTER_SIZE } from './tuning'

const newSeed = () => (Math.random() * 2 ** 32) >>> 0

export function makeSetup(save: Save, sector = save.sector, seed = newSeed()): RunSetup {
  const first = !save.firstRunDone
  const s = first ? 1 : sector
  // Run 1 uses only clear (common) planets so a new player collects a few cards straight away
  const roster = pickRoster(makeRng(seed ^ 0x9e3779b9), s, first ? FIRST_ROSTER : ROSTER_SIZE, (k) => !!save.album[k], first)
  return {
    loadout: { ...save.equipped }, sector: s, teach: first,
    aiHints: save.runs >= 1, // AI Scientist joins from the 2nd run
    launch: null, seed, mode: 'normal', roster, bonusSlow: bonusSlow(levelInfo(save.xp).level),
  }
}

/** Today's Daily Star: same seed, sector and planets for every player; only the loadout is the player's own. */
export function dailySetup(save: Save, mode: RunMode, day = today()): RunSetup {
  const seed = daySeed(day)
  return {
    loadout: { ...save.equipped }, sector: DAILY_SECTOR, teach: false, aiHints: save.runs >= 1, launch: null,
    bonusSlow: bonusSlow(levelInfo(save.xp).level), seed, mode, day, roster: pickRoster(makeRng(seed ^ 0x9e3779b9), DAILY_SECTOR, ROSTER_SIZE, () => true),
  }
}
