// Plays the real engine, shop and rewards with simulated players to check the level curve and the economy.
// `npm run simulate` prints the tables.
import { describe, expect, it } from 'vitest'
import curves from '../src/data/curves.json'
import { Engine } from '../src/game/engine'
import { levelInfo, rankFor } from '../src/game/level'
import { evaluate } from '../src/game/parts'
import { settle } from '../src/game/progress'
import { makeRng } from '../src/game/rng'
import { runConfig, type RunSetup, type RunStats } from '../src/game/run'
import { buy, freshSave, spend, type Save } from '../src/game/save'
import { dailySetup, makeSetup } from '../src/game/setup'
import type { Curve, SignalEvent } from '../src/game/signal'
import { MAX_SECTOR, OLD_RANK_SCORES, PRICES, RANK_REWARD, REVIVE_COINS, REVIVE_LIVES, SECTORS, SLOTS } from '../src/game/tuning'

/** error: timing spread in seconds. skip: share of planets not tapped. fooled: share of traps tapped. blind: share of planets in data gaps not tapped. */
interface Skill { name: string; error: number; skip: number; fooled: number; blind: number }
const CASUAL: Skill = { name: 'Casual', error: 0.12, skip: 0.15, fooled: 0.2, blind: 0.55 }
const SKILLED: Skill = { name: 'Skilled', error: 0.05, skip: 0.02, fooled: 0.03, blind: 0.1 }

function playRun(setup: RunSetup, skill: Skill, rng: () => number): RunStats {
  const g = new Engine(curves as Curve[], runConfig(setup))
  const plan = new Map<SignalEvent, number>() // when to tap, in seconds from the event's centre; Infinity = leave it
  const gauss = () => (rng() + rng() + rng() + rng() - 2) * 1.73
  while (!g.over) {
    for (const e of g.events) {
      if (!plan.has(e)) plan.set(e, rng() < (e.inGap ? 1 - skill.blind : e.kind === 'planet' ? 1 - skill.skip : skill.fooled) ? gauss() * skill.error : Infinity)
      if ((g.pos - e.center) / g.speed >= plan.get(e)!) { plan.set(e, Infinity); g.tap() }
    }
    g.update(1 / 60)
  }
  return g.stats()
}

/** Buys the cheapest next part that still flies, as long as there is money. */
function shop(save: Save): Save {
  for (;;) {
    const options = SLOTS.map((s) => ({ cost: PRICES[s][save.owned[s] + 1] ?? Infinity, next: buy(save, s) }))
      .filter((o) => o.next && evaluate(o.next.equipped).ready).sort((a, b) => a.cost - b.cost)
    if (!options.length) return save
    save = options[0].next!
  }
}

interface Row { level: number; earned: number; levelCoins: number; sector: number; parts: number; score: number }
/** One player's first `runs` runs, with a Daily Star every 5th run (about one per sitting). */
// `before`: pays the old rank rewards (by career score) instead of level coins, to compare the economy.
function career(skill: Skill, seed: number, runs: number, before = false): Row[] {
  const rng = makeRng(seed)
  let save = freshSave(), earned = 0, levelCoins = 0
  const rows: Row[] = []
  for (let i = 1; i <= runs; i++) {
    const daily = i % 5 === 0
    const day = new Date(Date.UTC(2027, 0, i)).toISOString().slice(0, 10)
    // A step up in sector only once the last one was survived
    const sector = Math.min(MAX_SECTOR[save.equipped.rocket], 1 + Object.values(save.best).filter((b) => b.stars >= 1).length)
    const setup = daily ? dailySetup(save, 'daily', day) : makeSetup(save, sector, Math.floor(rng() * 2 ** 32))
    const stats = playRun(setup, skill, rng)
    const r = settle(save, setup, stats, day)
    const levels = r.report.levelUps.reduce((a, l) => a + l.coins, 0)
    const rank = (score: number) => OLD_RANK_SCORES.filter((min) => score >= min).length
    let change = 0
    if (before) change = RANK_REWARD.slice(rank(save.careerScore), rank(r.save.careerScore)).reduce((a, c) => a + c, 0) - levels
    earned += r.report.reward.coins + change
    levelCoins += levels
    save = shop({ ...r.save, coins: r.save.coins + change })
    rows.push({ level: levelInfo(save.xp).level, earned, levelCoins, sector: Math.max(...Object.keys(save.best).map(Number)), parts: SLOTS.reduce((a, s) => a + save.owned[s], 0), score: stats.score })
  }
  return rows
}

const PLAYERS = 16
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]
const all = Object.fromEntries([CASUAL, SKILLED].map((s) => [s.name, Array.from({ length: PLAYERS }, (_, i) => career(s, 1000 + i, 50))]))
const at = (name: string, run: number, key: keyof Row) => median(all[name].map((c) => c[run - 1][key]))

describe('progression', () => {
  it('prints the tables', () => {
    const table = (runs: number[]) => Object.keys(all).flatMap((name) => runs.map((run) => {
      const levels = all[name].map((c) => c[run - 1].level).sort((a, b) => a - b)
      return {
        player: name, run, level: at(name, run, 'level'), 'most players': `${levels[1]}-${levels[14]}`, rank: rankFor(at(name, run, 'level')).name,
        score: at(name, run, 'score'), sector: at(name, run, 'sector'), 'coins so far': at(name, run, 'earned'),
        'of that levels': at(name, run, 'levelCoins'), 'parts of 18': at(name, run, 'parts'),
      }
    }))
    console.table(table([1, 3, 4, 5, 10, 20, 50]))
  })
  it('the shop takes about as long as before levels', () => {
    const rows = [CASUAL, SKILLED].flatMap((s) => {
      const before = Array.from({ length: PLAYERS }, (_, i) => career(s, 1000 + i, 45, true))
      const runs = (list: Row[][], parts: number) => median(list.map((c) => { const i = c.findIndex((r) => r.parts >= parts); return i < 0 ? 99 : i + 1 }))
      return [1, 6, 12, 18].map((parts) => ({ player: s.name, 'parts bought': parts, 'run before': runs(before, parts), 'run now': runs(all[s.name], parts) }))
    })
    console.table(rows)
    for (const r of rows) expect(Math.abs(r['run now'] - r['run before'])).toBeLessThanOrEqual(Math.max(1, r['run before'] * 0.15))
  }, 60_000)
  it('levels come fast at first, then slower', () => {
    for (const name of ['Casual', 'Skilled']) {
      expect(at(name, 1, 'level')).toBeGreaterThanOrEqual(2)
      expect(at(name, 1, 'level')).toBeLessThanOrEqual(3)
      expect(all[name].every((c) => c[0].level >= 2)).toBe(true) // nobody ends their first run without a level-up
      expect(at(name, 4, 'level')).toBeGreaterThanOrEqual(5)
      expect(at(name, 4, 'level')).toBeLessThanOrEqual(7)
      const early = at(name, 10, 'level') - 1, late = at(name, 50, 'level') - at(name, 40, 'level')
      expect(late).toBeLessThan(early)
    }
    expect(at('Skilled', 50, 'level')).toBeLessThan(35) // Elite Commander is a long-term goal
  })
  it('levels do not replace runs as the way to pay for the shop', () => {
    for (const name of ['Casual', 'Skilled']) expect(at(name, 20, 'levelCoins')).toBeLessThan(at(name, 20, 'earned') * 0.3)
  })
})

describe('revive for coins', () => {
  it('has a price for every sector, dearer in harder ones', () => {
    expect(REVIVE_COINS).toHaveLength(SECTORS.length)
    for (let i = 1; i < REVIVE_COINS.length; i++) expect(REVIVE_COINS[i]).toBeGreaterThan(REVIVE_COINS[i - 1])
  })
  it('takes exactly the price, and nothing if there is not enough', () => {
    const s = { ...freshSave(), coins: REVIVE_COINS[0] }
    expect(spend(s, REVIVE_COINS[0])?.coins).toBe(0)
    expect(spend({ ...s, coins: REVIVE_COINS[0] - 1 }, REVIVE_COINS[0])).toBeNull()
  })
  it('continues a lost run only', () => {
    const g = new Engine(curves as Curve[], runConfig({ ...makeSetup(freshSave(), 1, 7), teach: false }))
    expect(g.revive(REVIVE_LIVES)).toBe(false)
    while (!g.over) { g.update(1 / 60); if (g.t < 1.2 || g.t > 3) g.tap() }
    expect(g.over).toBe('lost')
    expect(g.revive(REVIVE_LIVES)).toBe(true)
    expect([g.over, g.lives]).toEqual([null, REVIVE_LIVES])
  })
})

describe('rhythm mastery vs react-only', () => {
  it('rewards players who predict data-gap transits from rhythm', () => {
    const runBot = (usesRhythm: boolean, seed: number) => {
      const setup = { ...makeSetup({ ...freshSave(), firstRunDone: true, runs: 8 }, 3, seed), gapChance: 0.75 }
      const g = new Engine(curves as Curve[], runConfig(setup))
      while (!g.over) {
        const target = g.events.find((e) => e.kind === 'planet' && !e.resolved && Math.abs(e.center - g.pos) < 0.03)
        if (target && (usesRhythm || !target.inGap)) g.tap()
        g.update(1 / 60)
      }
      return { score: g.score, predicted: g.predicted, survived: g.over === 'complete' }
    }
    const seeds = [101, 102, 103, 104, 105, 106]
    const react = seeds.map((s) => runBot(false, s))
    const rhythm = seeds.map((s) => runBot(true, s))
    const avg = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length)
    console.table([
      { bot: 'ReactOnly (skips gaps)', 'avg score': avg(react.map((r) => r.score)), 'avg predicted': avg(react.map((r) => r.predicted)) },
      { bot: 'RhythmBot (predicts)', 'avg score': avg(rhythm.map((r) => r.score)), 'avg predicted': avg(rhythm.map((r) => r.predicted)) },
    ])
    expect(avg(rhythm.map((r) => r.score))).toBeGreaterThan(avg(react.map((r) => r.score)))
    expect(avg(rhythm.map((r) => r.predicted))).toBeGreaterThanOrEqual(2)
  })
})
