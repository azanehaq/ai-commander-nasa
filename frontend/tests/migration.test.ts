// No player may ever lose progress: a save of every old version must load with everything it had.
import { describe, expect, it } from 'vitest'
import { levelInfo } from '../src/game/level'
import { freshSave, loadSave, SAVE_VERSION } from '../src/game/save'

const load = (raw: unknown) => {
  globalThis.localStorage = { getItem: () => (typeof raw === 'string' ? raw : JSON.stringify(raw)), setItem: () => {} } as unknown as Storage
  return loadSave()
}
const parts = { telescope: 2, camera: 1, solar: 1, antenna: 1, rocket: 1, orbit: 0 }
const v1 = {
  version: 1, coins: 340, owned: parts, equipped: { ...parts, telescope: 1 }, unlockedSectors: 2, sector: 2,
  best: { 1: { score: 5200, stars: 3 }, 2: { score: 3100, stars: 1 } }, careerScore: 21000, runs: 9, firstRunDone: true, hangarHintSeen: true,
  settings: { sound: false, shake: true },
}
const v2 = {
  ...v1, version: 2, album: { 'K00830.01': { at: '2026-12-20', seen: true, dupes: 2 } }, milestones: 1,
  daily: { lastPlayed: '2026-12-23', streak: 3, bestStreak: 5, lastScore: 4100, lastStars: 2 },
}
const v3 = { ...v2, version: 3, xp: 1530, levelRewarded: 9, name: 'Vega', nameAsked: true, paint: 'crimson' }
const v4 = { ...v3, version: 4, missionsCompleted: 14 }
const v5 = { ...v4, version: 5, gapHintSeen: true, predictedTotal: 17 }
/** Real saves of every version so far. Add one here with every version bump. */
export const OLD_SAVES: Record<string, unknown>[] = [v1, v2, v3, v4, v5]

describe('save migration', () => {
  it('has a sample of every version', () => { expect(OLD_SAVES.map((s) => s.version)).toEqual(Array.from({ length: SAVE_VERSION }, (_, i) => i + 1)) })
  for (const old of OLD_SAVES) {
    it(`v${old.version} keeps everything it had and gains the rest`, () => {
      const s = load(old)
      const { version, ...kept } = old
      expect(version).toBeLessThanOrEqual(SAVE_VERSION)
      expect(s).toMatchObject(kept)
      expect(s.version).toBe(SAVE_VERSION)
      expect(Object.keys(s).sort()).toEqual(Object.keys(freshSave()).sort())
      expect(load(s)).toEqual(s) // stable once migrated
    })
  }
  it('never lowers a level that was already reached (the XP curve is part of the save format)', () => {
    // Changing xpToNext moves these borders and would take levels from players: migrate their XP first.
    expect([40, 160, 305, 1530, 9000].map((xp) => levelInfo(xp).level)).toEqual([2, 3, 4, 9, 21])
    expect(load(v3).levelRewarded).toBe(9)
  })
  it('survives broken data', () => {
    for (const bad of ['', '{', '[]', '7', '{"version":4,"coins":"x","album":[1],"daily":7,"best":null}']) expect(load(bad)).toMatchObject({ version: SAVE_VERSION, coins: 0 })
  })
})
