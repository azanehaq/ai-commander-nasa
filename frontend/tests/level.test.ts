import { describe, expect, it } from 'vitest'
import { bonusSlow, levelInfo, levelReward, nextUnlock, rankFor, xpForLevel } from '../src/game/level'
import { cleanName, NAME_MAX, randomName } from '../src/game/name'
import { settle } from '../src/game/progress'
import { freshSave, loadSave, SAVE_VERSION } from '../src/game/save'
import { makeSetup } from '../src/game/setup'
import { MAX_LEVEL } from '../src/game/tuning'
import type { RunStats } from '../src/game/run'

const load = (raw: object) => {
  globalThis.localStorage = { getItem: () => JSON.stringify(raw), setItem: () => {} } as unknown as Storage
  return loadSave()
}
const stats: RunStats = { survived: true, score: 9000, hits: 40, perfects: 20, planetsSeen: 42, wrongTaps: 0, accuracy: 0.95, bestCombo: 20, outsmarted: 0, found: [] }

describe('levels', () => {
  it('has consistent borders for all levels', () => {
    for (let l = 1; l <= MAX_LEVEL; l++) {
      expect(levelInfo(xpForLevel(l)).level).toBe(l)
      if (l > 1) expect(levelInfo(xpForLevel(l) - 1).level).toBe(l - 1)
    }
    expect(levelInfo(1e9)).toMatchObject({ level: MAX_LEVEL, share: 1, max: true })
  })
  it('maps ranks onto level ranges', () => {
    expect([1, 9, 10, 19, 20, 34, 35, 50].map((l) => rankFor(l).name)).toEqual(['Cadet', 'Cadet', 'Explorer', 'Explorer',
      'Mission Specialist', 'Mission Specialist', 'Elite Commander', 'Elite Commander'])
  })
  it('pays every level of a multi-level run exactly once', () => {
    const save = freshSave()
    const setup = makeSetup(save, 1, 5)
    const { save: next, report } = settle(save, setup, stats, '2026-12-24')
    expect(report.levelUps.map((u) => u.level)).toEqual([2, 3])
    expect(next.levelRewarded).toBe(levelInfo(next.xp).level)
    const total = report.reward.lines.reduce((a, l) => a + l.coins, 0)
    expect(next.coins).toBe(total)
    expect(settle({ ...next, xp: next.xp }, { ...setup, mode: 'practice' }, stats, '2026-12-24').report.levelUps).toEqual([])
  })
  it('celebrates a promotion', () => {
    const save = { ...freshSave(), xp: xpForLevel(10) - 1, levelRewarded: 9 }
    const { report } = settle(save, makeSetup(save, 1, 5), stats, '2026-12-24')
    expect(report.rankUp).toBe('Explorer')
    expect(levelReward(10).coins).toBeGreaterThan(100)
  })
  it('unlocks', () => {
    expect(nextUnlock(1)?.level).toBe(5)
    expect(nextUnlock(MAX_LEVEL)).toBeNull()
    expect([14, 15, 39, 40].map(bonusSlow)).toEqual([0, 1, 1, 2])
  })
})

describe('old saves', () => {
  it('keeps the rank and pays nothing twice', () => {
    for (const [careerScore, rank] of [[0, 'Cadet'], [15_000, 'Explorer'], [70_000, 'Mission Specialist'], [200_000, 'Elite Commander']] as const) {
      const s = load({ version: 2, careerScore, runs: 6, coins: 321, firstRunDone: true, album: { 'K00830.01': { at: '2026-12-20', seen: true, dupes: 1 } } })
      expect(s.version).toBe(SAVE_VERSION)
      expect(s.coins).toBe(321)
      expect(Object.keys(s.album)).toEqual(['K00830.01'])
      expect(rankFor(levelInfo(s.xp).level).name).toBe(rank)
      expect(s.levelRewarded).toBe(levelInfo(s.xp).level)
      expect([s.name, s.nameAsked]).toEqual([null, false])
    }
  })
  it('round-trips a version 3 save and drops a paint that is not unlocked', () => {
    const s = { ...freshSave(), xp: xpForLevel(6), levelRewarded: 6, name: 'Nova-42', nameAsked: true, paint: 'crimson' }
    expect(load(s)).toEqual(s)
    expect(load({ ...s, paint: 'gold' }).paint).toBe('standard')
  })
})

describe('names', () => {
  it('trims, limits and filters', () => {
    expect(cleanName('  Ada   Lovelace ')).toBe('Ada Lovelace')
    expect(cleanName('Commander Zed')).toBe('Zed')
    expect([...cleanName('🚀'.repeat(40))!].length).toBe(NAME_MAX)
    expect(cleanName('J.Smith')).toBe('J.Smith')
    expect(cleanName('a\u202Eb\u0000c')).toBe('abc')
    for (const bad of ['', '   ', 'https://x.y', 'www.spam', 'spam.com', 'Buy at foo.io now']) expect(cleanName(bad), bad).toBeNull()
  })
  it('has usable defaults', () => { for (let i = 0; i < 200; i++) { const n = randomName(); expect(cleanName(n)).toBe(n) } })
})
