import { describe, expect, it } from 'vitest'
import curves from '../src/data/curves.json'
import { ACHIEVEMENTS, award } from '../src/game/achievements'
import { weekId } from '../src/game/daily'
import { dailyMissions, dailyProgress, openChest, rollDay } from '../src/game/dailyMissions'
import { Engine } from '../src/game/engine'
import { levelInfo, paintUnlocked } from '../src/game/level'
import { grant, settle } from '../src/game/progress'
import { runConfig, type RunSetup, type RunStats } from '../src/game/run'
import { freshSave, type Save } from '../src/game/save'
import { weeklySetup } from '../src/game/setup'
import type { Curve, SignalEvent } from '../src/game/signal'
import { CHEST_COINS, CHEST_XP, NODE_MODS, PAINTS, WEEKLY_COINS, WEEKLY_COMBOS } from '../src/game/tuning'
import { weeklyEvent } from '../src/game/weekly'

const won: RunStats = { survived: true, score: 9000, hits: 40, perfects: 15, planetsSeen: 42, wrongTaps: 1, accuracy: 0.93, bestCombo: 14, outsmarted: 1, found: [], seconds: 90, livesLeft: 3, slowUsed: 0, predicted: 2, wrongKinds: {} }
const veteran: Save = { ...freshSave(), runs: 80, firstRunDone: true, xp: 9000, album: { 'K00830.01': { at: '2026-01-01', seen: true, dupes: 3 } }, equipped: { telescope: 3, camera: 3, solar: 3, antenna: 3, rocket: 3, orbit: 3 } }

describe('weekly star', () => {
  it('uses ISO weeks', () => {
    expect(['2026-12-27', '2026-12-28', '2027-01-03', '2027-01-04', '2024-12-30', '2028-02-29'].map(weekId)).toEqual(['2026-W52', '2026-W53', '2026-W53', '2027-W01', '2025-W01', '2028-W09'])
  })
  it('gives every player the same sky and missions, whatever they own or do', () => {
    const sky = (setup: RunSetup, wild: boolean) => {
      const g = new Engine(curves as Curve[], runConfig(setup)), seen = new Map<SignalEvent, string>()
      let frame = 0
      while (!g.over || (g.over === 'lost' && g.revive(2))) {
        if (wild && ++frame % 37 === 0) g.tap()
        if (wild && frame % 200 === 0) g.slow()
        g.update(wild ? 0.01 + (frame % 5) * 0.008 : 1 / 60)
        for (const e of g.events) if (e.center < g.pos) seen.set(e, `${e.kind}|${e.curve?.koi}|${e.center}|${!!e.inGap}`)
      }
      return [...seen.values()]
    }
    for (const week of ['2026-W53', '2027-W01', '2027-W02', '2027-W20']) {
      const a = weeklySetup({ ...freshSave(), runs: 1, firstRunDone: true }, week), b = weeklySetup(veteran, week)
      expect(a.missions).toEqual(b.missions)
      const [x, y] = [sky(a, false), sky(b, true)]
      const n = Math.min(x.length, y.length)
      expect(Math.abs(x.length - y.length)).toBeLessThanOrEqual(1) // the last event of the run may fall on the last frame
      expect(n).toBeGreaterThan(40)
      expect(x.slice(0, n)).toEqual(y.slice(0, n))
    }
  })
  it('changes modifiers every week and keeps both of them', () => {
    const weeks = ['2026-W53', '2027-W01', '2027-W02', '2027-W03'].map(weeklyEvent)
    for (let i = 1; i < weeks.length; i++) expect(weeks[i].mods).not.toEqual(weeks[i - 1].mods)
    for (const [a, b] of WEEKLY_COMBOS) { // no modifier may overwrite the other one
      const both = Object.keys(NODE_MODS[a].mods).filter((k) => k in NODE_MODS[b].mods && k !== 'rhythmPlanets' && k !== 'gapChance')
      expect(both, `${a} + ${b}`).toEqual([])
    }
  })
  it('pays the first clear of each week once and counts towards its paints', () => {
    const paint = PAINTS.find((p) => p.weekly === 1)!
    const s = { ...freshSave(), firstRunDone: true, runs: 3 }
    expect(paintUnlocked(paint, s)).toBe(false)
    const a = settle(s, weeklySetup(s, '2027-W01'), won, '2027-01-05')
    expect(a.report.weekCleared).toBe(true)
    expect(a.report.reward.lines).toContainEqual({ label: 'Weekly star cleared!', coins: WEEKLY_COINS })
    expect(paintUnlocked(paint, a.save)).toBe(true)
    const b = settle(a.save, weeklySetup(a.save, '2027-W01'), { ...won, score: 100 }, '2027-01-06')
    expect(b.report.weekCleared).toBe(false)
    expect(b.save.weekly).toEqual(a.save.weekly)
    expect(b.save.best).toEqual(s.best) // not a sector run
    const c = settle(b.save, weeklySetup(b.save, '2027-W02'), { ...won, score: 100 }, '2027-01-12')
    expect(c.report.weekCleared).toBe(true)
    expect(c.save.weekly).toMatchObject({ week: '2027-W02', score: 100 })
    expect(c.save.stats.weeklies).toBe(2)
  })
})

describe('daily missions', () => {
  it('are three different ones, the same for everyone, new every day', () => {
    const days = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10))
    for (const d of days) {
      expect(new Set(dailyMissions(d).map((m) => m.kind)).size).toBe(3)
      expect(dailyMissions(d)).toEqual(dailyMissions(d))
    }
    expect(new Set(days.map((d) => JSON.stringify(dailyMissions(d)))).size).toBeGreaterThan(40)
  })
  it('count only what happens that day, open one chest, and never lose a ready one', () => {
    const day = '2027-01-10'
    let s: Save = rollDay({ ...veteran, stats: { ...veteran.stats, planets: 5000, perfects: 900, lasted: 70 }, missionsCompleted: 200, careerScore: 1e6 }, day)
    expect(dailyProgress(s)).toMatchObject({ done: 0, ready: false })
    expect(openChest(s)).toBeNull()
    s = { ...s, runs: s.runs + 5, careerScore: s.careerScore + 2e4, missionsCompleted: 210, stats: { ...s.stats, planets: 5100, perfects: 930, lasted: 75, dailies: 1 } }
    expect(dailyProgress(s)).toMatchObject({ done: 3, ready: true })
    expect(rollDay(s, '2027-01-11')).toBe(s) // still waiting the next day
    const opened = openChest(s)!
    expect(opened.coins).toBeGreaterThanOrEqual(s.coins + CHEST_COINS)
    expect(opened.xp).toBe(s.xp + CHEST_XP)
    expect(opened.stats.chests).toBe(1)
    expect(openChest(opened)).toBeNull()
    expect(rollDay(opened, day)).toBe(opened)
    expect(dailyProgress(rollDay(opened, '2027-01-11'))).toMatchObject({ done: 0, ready: false, claimed: false })
  })
  it('pays levels reached with chest XP at once', () => {
    const s = grant(freshSave(), 10, 500)
    expect(s.levelRewarded).toBe(levelInfo(500).level)
    expect(s.coins).toBeGreaterThan(10)
  })
})

describe('achievements', () => {
  it('are 40 with unique ids and names, and none is done from the start', () => {
    expect(ACHIEVEMENTS).toHaveLength(40)
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(40)
    expect(new Set(ACHIEVEMENTS.map((a) => a.name)).size).toBe(40)
    expect(award(freshSave()).unlocked).toEqual([])
  })
  it('pay once', () => {
    const s = { ...freshSave(), stats: { ...freshSave().stats, planets: 320 } }
    const a = award(s)
    expect(a.unlocked.map((x) => x.id)).toEqual(['planets-50', 'planets-300'])
    expect(a.save.coins).toBe(a.unlocked.reduce((n, x) => n + x.coins, 0))
    expect(award(a.save)).toEqual({ save: a.save, unlocked: [] })
  })
})
