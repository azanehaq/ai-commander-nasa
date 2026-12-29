import { describe, expect, it } from 'vitest'
import curves from '../src/data/curves.json'
import { Engine } from '../src/game/engine'
import { runConfig } from '../src/game/run'
import { freshSave } from '../src/game/save'
import { dailySetup, makeSetup } from '../src/game/setup'
import type { Curve, DataGap, SignalEvent } from '../src/game/signal'
import { PREDICT_BONUS_POINTS, RHYTHM_REVEAL_TRANSITS } from '../src/game/tuning'

function collectRun(sector: number, seed: number, gapChance?: number, rhythmPlanets?: 0 | 1 | 2) {
  const setup = { ...makeSetup({ ...freshSave(), firstRunDone: true, runs: 5 }, sector, seed), mods: { gapChance, rhythmPlanets } }
  const g = new Engine(curves as Curve[], runConfig(setup))
  const events = new Set<SignalEvent>()
  const gaps = new Set<DataGap>()
  while (!g.over) {
    for (const e of g.events) events.add(e)
    for (const gap of g.gaps) gaps.add(gap)
    g.update(1 / 10)
  }
  return { g, events: [...events].sort((a, b) => a.center - b.center), gaps: [...gaps].sort((a, b) => a.start - b.start) }
}

describe('transit rhythm & data gaps fairness', () => {
  it('never spawns traps inside data gaps and never overlaps events across 30 runs', () => {
    let totalGaps = 0
    for (let sector = 2; sector <= 5; sector++) {
      for (let seed = 100; seed < 108; seed++) {
        const { events, gaps } = collectRun(sector, seed + sector * 999, 0.7)
        totalGaps += gaps.length

        // Check zero overlap between consecutive events
        for (let i = 1; i < events.length; i++) {
          const prevEnd = events[i - 1].center + events[i - 1].half
          const curStart = events[i].center - events[i].half
          expect(curStart, `overlap in sector ${sector} seed ${seed}`).toBeGreaterThanOrEqual(prevEnd - 1e-6)
        }

        // Check traps NEVER touch any data gap
        for (const e of events) {
          if (e.kind === 'planet') continue
          const s = e.center - e.half, en = e.center + e.half
          for (const gap of gaps) {
            const overlaps = en >= gap.start && s <= gap.end
            expect(overlaps, `trap ${e.kind} overlapped gap in sector ${sector} seed ${seed}`).toBe(false)
          }
        }

        // Check every inGap planet is a periodic planet seen at least RHYTHM_REVEAL_TRANSITS times
        for (const e of events) {
          if (!e.inGap) continue
          expect(e.kind).toBe('planet')
          expect(e.trackId).toBeDefined()
          expect(e.trackIndex).toBeGreaterThanOrEqual(RHYTHM_REVEAL_TRANSITS)
        }
      }
    }
    expect(totalGaps).toBeGreaterThan(20)
  })

  it('spawns 2 distinct periodic tracks on multi-planet stars (sector 3+)', () => {
    const { g, events } = collectRun(4, 2026)
    expect(g.tracks).toHaveLength(2)
    expect(events.some((e) => e.trackId === 0)).toBe(true)
    expect(events.some((e) => e.trackId === 1)).toBe(true)
  })

  it('keeps first teach run completely free of rhythm tracks and data gaps', () => {
    const setup = makeSetup(freshSave(), 1, 11)
    const g = new Engine(curves as Curve[], runConfig(setup))
    expect(g.tracks).toHaveLength(0)
    while (!g.over) g.update(1 / 10)
    expect(g.gaps).toHaveLength(0)
  })

  it('awards PREDICTED! bonus points and increments predicted on gap hits', () => {
    const setup = { ...makeSetup({ ...freshSave(), firstRunDone: true, runs: 5 }, 3, 777), mods: { gapChance: 1 } }
    const sounds: string[] = []
    const g = new Engine(curves as Curve[], runConfig(setup), (s) => sounds.push(s))
    let scoreBeforeGap = 0
    while (!g.over && g.predicted === 0) {
      const target = g.events.find((e) => e.kind === 'planet' && !e.resolved && Math.abs(e.center - g.pos) < 0.025)
      if (target) {
        if (target.inGap) scoreBeforeGap = g.score
        g.tap()
      }
      g.update(1 / 60)
    }
    expect(g.predicted).toBeGreaterThanOrEqual(1)
    expect(g.score - scoreBeforeGap).toBeGreaterThanOrEqual(PREDICT_BONUS_POINTS)
    expect(sounds).toContain('predict')
  })

  it('costs no life to miss a planet inside a data gap or to tap it at the wrong time', () => {
    const setup = { ...makeSetup({ ...freshSave(), firstRunDone: true, runs: 5 }, 3, 888), mods: { gapChance: 1 } }
    for (const tapInGap of [false, true]) {
      const g = new Engine(curves as Curve[], runConfig(setup))
      let taps = 0
      while (!g.over) {
        // the worst timing there is: as soon as the gap opens
        if (tapInGap && g.gaps.some((gap) => g.pos >= gap.start && g.pos < gap.start + 0.05)) { g.tap(); taps++ }
        g.update(1 / 60)
      }
      if (tapInGap) expect(taps).toBeGreaterThan(3)
      expect(g.sawGap).toBe(true)
      expect(g.lives).toBe(g.maxLives)
    }
  })

  it('never drops a transit: every orbit on the star view has its dip on the curve', () => {
    for (let sector = 1; sector <= 5; sector++) for (let seed = 1; seed <= 12; seed++) {
      const { g, events } = collectRun(sector, seed * 7919)
      for (const t of g.tracks) for (let c = t.firstCenter, n = 0; c < g.pos; c = t.firstCenter + ++n * t.period) {
        expect(events.some((e) => e.trackId === t.id && Math.abs(e.center - c) < 1e-6), `sector ${sector} seed ${seed} track ${t.id} transit ${n}`).toBe(true)
      }
    }
  })

  it('keeps traps coming and leaves no long empty stretch of curve', () => {
    for (let sector = 1; sector <= 5; sector++) {
      let traps = 0, all = 0
      for (let seed = 1; seed <= 20; seed++) {
        const { g, events } = collectRun(sector, seed * 7919)
        const seen = events.filter((e) => e.center < g.pos)
        all += seen.length
        traps += seen.filter((e) => e.kind !== 'planet').length
        for (let i = 1; i < seen.length; i++) {
          const empty = seen[i].center - seen[i].half - seen[i - 1].center - seen[i - 1].half
          expect(empty, `sector ${sector} seed ${seed}`).toBeLessThan(2.5)
        }
      }
      expect(traps / all).toBeGreaterThan(0.33)
    }
  })
})

describe('missions fit the sky of the run', () => {
  it('can always be done by a perfect player', () => {
    const kinds = new Set<string>()
    for (let sector = 1; sector <= 5; sector++) for (let seed = 1; seed <= 12; seed++) {
      const setup = makeSetup({ ...freshSave(), firstRunDone: true, runs: 5 }, sector, seed * 104729)
      const g = new Engine(curves as Curve[], runConfig(setup))
      while (!g.over) {
        if (g.events.some((e) => e.kind === 'planet' && !e.resolved && Math.abs(e.center - g.pos) < 0.03)) g.tap()
        g.update(1 / 60)
      }
      for (const m of g.missionStatus()) { kinds.add(m.mission.kind); expect(m.status, `${m.mission.label}, sector ${sector} seed ${seed}`).toBe('done') }
    }
    expect(kinds.has('predict') && kinds.has('outsmart') && kinds.has('category')).toBe(true)
  })
  it('are the same for every player of a Daily Star', () => {
    const veteran = { ...freshSave(), firstRunDone: true, runs: 90, xp: 9000, equipped: { telescope: 3, camera: 3, solar: 3, antenna: 3, rocket: 3, orbit: 3 } }
    for (const day of ['2026-12-28', '2026-12-29', '2027-02-01']) {
      expect(dailySetup(veteran, 'daily', day).missions).toEqual(dailySetup({ ...freshSave(), firstRunDone: true, runs: 1 }, 'daily', day).missions)
    }
  })
})

describe('rhythm hint', () => {
  it('only shows while a tick is, or just was, on screen', () => {
    let shown = 0
    for (let seed = 1; seed <= 20; seed++) {
      const save = { ...freshSave(), firstRunDone: true, runs: 1 }
      const g = new Engine(curves as Curve[], runConfig(makeSetup(save, 1, seed)))
      let before = false
      while (!g.over) {
        g.update(1 / 60)
        if (g.showRhythmHint && !before) {
          shown++
          expect(g.events.some((e) => e.trackId !== undefined && g.trackRevealed(e.trackId) && e.center > g.pos && e.center < g.pos + g.lookAhead)).toBe(true)
        }
        before = g.showRhythmHint
      }
    }
    expect(shown).toBeGreaterThan(0)
  })
})
