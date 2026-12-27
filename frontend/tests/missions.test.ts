import { describe, expect, it } from 'vitest'
import curves from '../src/data/curves.json'
import { BY_KOI, PLANETS } from '../src/game/album'
import { Engine } from '../src/game/engine'
import { evaluateMissions, rollMissions, type MissionSnapshot } from '../src/game/missions'
import { computeNearMisses, computeNextGoal } from '../src/game/nextGoal'
import { settle } from '../src/game/progress'
import { runConfig } from '../src/game/run'
import { freshSave, loadSave, SAVE_VERSION } from '../src/game/save'
import { makeSetup } from '../src/game/setup'
import type { Curve } from '../src/game/signal'

const load = (raw: object) => {
  globalThis.localStorage = { getItem: () => JSON.stringify(raw), setItem: () => {} } as unknown as Storage
  return loadSave()
}

const emptySnap: MissionSnapshot = {
  survived: false, over: false, hits: 0, perfects: 0, bestCombo: 0, outsmarted: 0,
  lives: 3, slowUsed: 0, predicted: 0, wrongKinds: {}, found: [],
}

describe('run missions', () => {
  const roster = PLANETS.slice(0, 4).map((p) => p.koi)

  it('gives 3 easy missions on the first run', () => {
    const ms = rollMissions({ seed: 123, sector: 1, firstRun: true, aiHints: false, roster })
    expect(ms).toHaveLength(3)
    expect(ms.map((m) => m.kind)).toEqual(['hits', 'perfects', 'survive'])
  })

  it('is deterministic for a seed and always picks at least 1 mid-run goal', () => {
    const a = rollMissions({ seed: 999, sector: 2, firstRun: false, aiHints: true, roster })
    const b = rollMissions({ seed: 999, sector: 2, firstRun: false, aiHints: true, roster })
    expect(a).toEqual(b)
    expect(a).toHaveLength(3)
    expect(a.some((m) => !m.hold)).toBe(true)
    expect(new Set(a.map((m) => m.id)).size).toBe(3)
  })

  it('evaluates category, trap avoidance, noSlow, livesLeft and predict missions', () => {
    const cat = BY_KOI.get(roster[0])!.category
    const ms = [
      { id: 'c', kind: 'category' as const, category: cat, short: 'cat', label: 'cat', target: 2, hold: false, coins: 10, xp: 10 },
      { id: 't', kind: 'avoidTrap' as const, trap: 'flare' as const, short: 'no flare', label: 'no flare', target: 1, hold: true, coins: 10, xp: 10 },
      { id: 's', kind: 'noSlow' as const, short: 'no slow', label: 'no slow', target: 1, hold: true, coins: 10, xp: 10 },
      { id: 'p', kind: 'predict' as const, short: 'pred', label: 'pred', target: 1, hold: false, coins: 10, xp: 10 },
    ]
    const live = evaluateMissions(ms, { ...emptySnap, found: [roster[0], roster[0]], predicted: 1 })
    expect(live.map((m) => m.status)).toEqual(['done', 'active', 'active', 'done'])

    const fail = evaluateMissions(ms, { ...emptySnap, over: true, survived: true, slowUsed: 1, wrongKinds: { flare: 1 } })
    expect(fail.map((m) => m.status)).toEqual(['fail', 'fail', 'fail', 'fail'])

    const win = evaluateMissions(ms, { ...emptySnap, over: true, survived: true, found: [roster[0], roster[0]], predicted: 1 })
    expect(win.map((m) => m.status)).toEqual(['done', 'done', 'done', 'done'])
  })

  it('plays mission sound once when a mid-run mission finishes', () => {
    const sounds: string[] = []
    const setup = makeSetup(freshSave(), 1, 77)
    const g = new Engine(curves as Curve[], runConfig(setup), (s) => sounds.push(s))
    let tapped = 0
    while (g.t < 40 && !g.over) {
      for (const e of g.events) {
        if (e.kind === 'planet' && !e.resolved && Math.abs(e.center - g.pos) < 0.02) {
          g.tap()
          tapped++
        }
      }
      g.update(1 / 60)
    }
    expect(tapped).toBeGreaterThanOrEqual(5)
    expect(sounds.filter((s) => s === 'mission').length).toBeGreaterThanOrEqual(1)
  })

  it('awards mission coins and bonus in settle()', () => {
    const save = { ...freshSave(), firstRunDone: true, runs: 2 }
    const setup = {
      ...makeSetup(save, 1, 55),
      missions: [
        { id: 'h', kind: 'hits' as const, short: '5 hits', label: 'Find 5', target: 5, hold: false, coins: 10, xp: 10 },
        { id: 'c', kind: 'combo' as const, short: 'Combo 4', label: 'Combo 4', target: 4, hold: false, coins: 10, xp: 10 },
        { id: 's', kind: 'survive' as const, short: 'Survive', label: 'Survive', target: 1, hold: true, coins: 10, xp: 10 },
      ],
    }
    const { save: next, report } = settle(save, setup, {
      survived: true, score: 1200, hits: 6, perfects: 2, planetsSeen: 7, wrongTaps: 0, accuracy: 0.85, bestCombo: 5,
      outsmarted: 0, found: [], livesLeft: 3, slowUsed: 0, predicted: 0, wrongKinds: {},
    }, '2026-12-27')
    expect(report.missions.every((m) => m.status === 'done')).toBe(true)
    expect(report.missionsBonus).toBeGreaterThan(0)
    expect(next.missionsCompleted).toBe(3)
    expect(report.reward.lines.some((l) => l.label.includes('3 missions done'))).toBe(true)
  })
})

describe('near miss & next goal', () => {
  it('detects honest near-misses and recommends affordable upgrade after first run', () => {
    const save = freshSave()
    const setup = makeSetup(save, 1, 42)
    const { save: next, report } = settle(save, setup, {
      survived: true, score: 900, hits: 6, perfects: 1, planetsSeen: 8, wrongTaps: 0, accuracy: 0.75, bestCombo: 8,
      outsmarted: 0, found: setup.roster.slice(0, 2), livesLeft: 3, slowUsed: 0, predicted: 0, wrongKinds: {},
    }, '2026-12-27')
    const misses = computeNearMisses({ ...report, isBest: false, prevBestScore: 1020 }, next)
    expect(misses.some((m) => m.text.includes('120 pts'))).toBe(true)
    const goal = computeNextGoal(report, next)
    expect(goal.kind).toBe('upgrade')
    expect(goal.slot).toBe('telescope')
  })
})

describe('v4 save migration', () => {
  it('migrates v1, v2, and v3 saves to v4 preserving existing fields', () => {
    const v1 = load({ version: 1, coins: 120, runs: 3, firstRunDone: true, careerScore: 4000 })
    expect(v1.version).toBe(SAVE_VERSION)
    expect(v1.coins).toBe(120)
    expect(v1.missionsCompleted).toBe(0)

    const v2 = load({ version: 2, coins: 220, runs: 5, firstRunDone: true, careerScore: 16000, milestones: 1, album: { 'K00830.01': { at: '2026-12-20', seen: true, dupes: 2 } } })
    expect(v2.version).toBe(SAVE_VERSION)
    expect(v2.milestones).toBe(1)
    expect(v2.missionsCompleted).toBe(0)

    const v3 = load({ version: 3, coins: 330, runs: 7, firstRunDone: true, xp: 400, levelRewarded: 3, name: 'Vega', nameAsked: true, paint: 'standard' })
    expect(v3.version).toBe(SAVE_VERSION)
    expect(v3.name).toBe('Vega')
    expect(v3.missionsCompleted).toBe(0)

    const v4 = load({ ...freshSave(), missionsCompleted: 14, coins: 500 })
    expect(v4.missionsCompleted).toBe(14)
    expect(v4.coins).toBe(500)
  })
})
