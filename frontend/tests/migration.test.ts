// No player may ever lose progress: a save of every old version must load with everything it had.
import { describe, expect, it } from 'vitest'
import { bossBeaten, nextNode, NODE_BY_ID, nodeUnlocked } from '../src/game/campaign'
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
const v6 = { ...v5, version: 6, nodes: { '1-1': { score: 5200, stars: 3 }, '1-2': { score: 900, stars: 1 }, '2-1': { score: 0, stars: 0 } }, selectedNode: '1-2' }
const v7 = {
  ...v6, version: 7, stats: { planets: 812, perfects: 301, outsmarted: 9, bestCombo: 31, bestScore: 16400, lasted: 20, dailies: 6, weeklies: 2, chests: 3 },
  achievements: ['planets-50', 'cards-5'], dailyMissions: { day: '2026-12-29', start: [800, 12, 9], claimed: true }, weekly: { week: '2026-W53', score: 8100, stars: 2 },
}
/** Real saves of every version so far. Add one here with every version bump. */
export const OLD_SAVES: Record<string, unknown>[] = [v1, v2, v3, v4, v5, v6, v7]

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
  it('puts players of the old sectors on the star map with the boss ready', () => {
    for (const old of [v1, v2, v3, v4, v5]) {
      const s = load(old)
      expect(s.nodes['1-1']).toEqual({ score: 5200, stars: 3 })
      expect(s.nodes['2-1']).toEqual({ score: 3100, stars: 1 })
      for (const sector of [1, 2]) {
        expect(nodeUnlocked(s, NODE_BY_ID.get(`${sector}-7`)!)).toBe(true)
        expect(bossBeaten(s, sector)).toBe(false)
      }
      expect(nextNode(s).id).toBe('1-7')
    }
    // An unlocked sector that was never survived starts at its first star
    const fresh = load({ ...v5, best: { 1: { score: 10, stars: 0 } } })
    expect(fresh.nodes).toEqual({})
    expect([nodeUnlocked(fresh, NODE_BY_ID.get('1-1')!), nodeUnlocked(fresh, NODE_BY_ID.get('2-1')!), nodeUnlocked(fresh, NODE_BY_ID.get('1-2')!)]).toEqual([true, true, false])
  })
  it('starts lifetime stats from what an old save can prove', () => {
    expect(load(v5).stats).toMatchObject({ planets: 3, bestScore: 5200, bestCombo: 10, dailies: 5, perfects: 0 })
    expect(load(v1).stats).toMatchObject({ planets: 0, bestScore: 5200, dailies: 0 })
  })
  it('never lowers a level that was already reached (the XP curve is part of the save format)', () => {
    // Changing xpToNext moves these borders and would take levels from players: migrate their XP first.
    expect([40, 160, 305, 1530, 9000].map((xp) => levelInfo(xp).level)).toEqual([2, 3, 4, 9, 21])
    expect(load(v3).levelRewarded).toBe(9)
  })
  it('survives broken data', () => {
    for (const bad of ['', '{', '[]', '7', '{"version":4,"coins":"x","album":[1],"daily":7,"best":null}']) expect(load(bad)).toMatchObject({ version: SAVE_VERSION, coins: 0 })
  })
})
