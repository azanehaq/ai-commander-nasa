// The Daily Star is only fair if every player gets the same sky: the event list may depend on the date seed alone.
import { describe, expect, it } from 'vitest'
import curves from '../src/data/curves.json'
import { Engine } from '../src/game/engine'
import { makeRng } from '../src/game/rng'
import { runConfig, type RunSetup } from '../src/game/run'
import { freshSave, type Save } from '../src/game/save'
import { dailySetup } from '../src/game/setup'
import type { Curve, SignalEvent } from '../src/game/signal'
import { REVIVE_LIVES, RUN_SECONDS } from '../src/game/tuning'

interface Played { events: string[]; end: number; taps: number; livesLost: number; slows: number; revives: number; hits: number }

/** Plays a full 90 s run. `act` is called before every frame and returns the frame length in seconds. */
function play(setup: RunSetup, act: (g: Engine, rng: () => number, log: Played) => number): Played {
  const g = new Engine(curves as Curve[], runConfig(setup))
  const rng = makeRng(777) // the bot's own dice
  const seen = new Map<SignalEvent, string>()
  const log: Played = { events: [], end: 0, taps: 0, livesLost: 0, slows: 0, revives: 0, hits: 0 }
  const note = () => { for (const e of g.events) if (!seen.has(e)) seen.set(e, `${e.kind}|${e.curve?.koi ?? '-'}|${e.center}|${e.half}`) }
  note()
  while (g.over !== 'complete') {
    if (g.over === 'lost') { g.revive(REVIVE_LIVES); log.revives++ } // keep going so the full 90 s can be compared
    g.update(act(g, rng, log))
    note()
  }
  expect(g.t).toBeGreaterThanOrEqual(RUN_SECONDS)
  log.events = [...seen.values()]
  log.end = g.pos
  log.hits = g.hits
  return log
}

/** Steady 60 fps, hits every planet, never touches a trap or slow motion. */
const expert = (setup: RunSetup) => play(setup, (g, _rng, log) => {
  if (g.events.some((e) => e.kind === 'planet' && !e.resolved && Math.abs(e.center - g.pos) < 0.03)) { g.tap(); log.taps++ }
  return 1 / 60
})

/** Taps at random, burns slow motion, pauses, loses lives, revives, and runs at an uneven frame rate. */
const chaotic = (setup: RunSetup) => play(setup, (g, rng, log) => {
  const before = g.lives
  if (rng() < 0.03) { g.tap((rng() - 0.5) * 0.1); log.taps++ }
  if (g.lives < before) log.livesLost++
  if (rng() < 0.02 && g.slow()) log.slows++
  if (rng() < 0.01) return 0 // paused frame
  return 0.004 + rng() * 0.046
})

const rookie = freshSave()
const veteran: Save = {
  ...freshSave(), runs: 40, firstRunDone: true, album: { 'K00830.01': { at: '2026-01-01', seen: true, dupes: 3 } },
  owned: { telescope: 3, camera: 3, solar: 3, antenna: 3, rocket: 3, orbit: 3 }, equipped: { telescope: 3, camera: 3, solar: 3, antenna: 3, rocket: 3, orbit: 3 },
}

/** Events both players reached: a longer look-ahead only generates the same list a little earlier. */
function expectSameSky(a: Played, b: Played) {
  const n = Math.min(a.events.length, b.events.length)
  const centre = (e: string) => Number(e.split('|')[2])
  expect(centre(a.events[n - 1])).toBeGreaterThan(Math.min(a.end, b.end)) // the shared list covers the whole run
  expect(a.events.slice(0, n)).toEqual(b.events.slice(0, n))
  expect(n).toBeGreaterThan(40)
}

describe('Daily Star fairness', () => {
  for (const day of ['2026-12-24', '2026-12-25', '2027-01-01', '2027-02-28', '2028-02-29']) {
    it(`same 90 s of events for two very different players on ${day}`, () => {
      const a = expert(dailySetup(rookie, 'daily', day))
      const b = chaotic(dailySetup(veteran, 'daily', day))
      // The two really did behave differently
      expect(a.livesLost + a.slows + a.revives).toBe(0)
      expect(a.hits).toBeGreaterThan(b.hits)
      expect(b.livesLost).toBeGreaterThan(3)
      expect(b.slows).toBeGreaterThan(0)
      expect(b.revives).toBeGreaterThan(0)
      expectSameSky(a, b)
    })
  }
  it('practice replays the scored run, and another day is another sky', () => {
    const day = expert(dailySetup(rookie, 'daily', '2026-12-24')).events
    expect(expert(dailySetup(rookie, 'practice', '2026-12-24')).events).toEqual(day)
    expect(expert(dailySetup(rookie, 'daily', '2026-12-25')).events).not.toEqual(day)
  })
})

describe('Normal run RNG separation', () => {
  const base = dailySetup(rookie, 'daily', '2026-12-24')
  for (const [seed, sector] of [[1, 1], [123456789, 3], [4294967295, 5]]) {
    it(`player input never changes the events (seed ${seed}, sector ${sector})`, () => {
      const setup: RunSetup = { ...base, mode: 'normal', seed, sector }
      expectSameSky(expert(setup), chaotic({ ...setup, loadout: veteran.equipped, launch: { kind: 'storm', success: true } }))
    })
  }
  it('AI hints use their own stream', () => {
    const setup: RunSetup = { ...base, mode: 'normal', seed: 42 }
    expect(expert({ ...setup, aiHints: true }).events).toEqual(expert({ ...setup, aiHints: false }).events)
  })
})
