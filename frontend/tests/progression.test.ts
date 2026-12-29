// Plays the real engine, shop and rewards with simulated players to check the level curve and the economy.
// `npm run simulate` prints the tables.
import { describe, expect, it } from 'vitest'
import curves from '../src/data/curves.json'
import { award } from '../src/game/achievements'
import { weekId } from '../src/game/daily'
import { openChest, rollDay } from '../src/game/dailyMissions'
import { bossBeaten, nextNode, starsTotal } from '../src/game/campaign'
import { Engine } from '../src/game/engine'
import { levelInfo, rankFor } from '../src/game/level'
import { evaluate } from '../src/game/parts'
import { settle } from '../src/game/progress'
import { makeRng } from '../src/game/rng'
import { runConfig, type RunSetup, type RunStats } from '../src/game/run'
import { buy, freshSave, spend, type Save } from '../src/game/save'
import { dailySetup, makeSetup, nodeSetup, weeklySetup } from '../src/game/setup'
import type { Curve, SignalEvent } from '../src/game/signal'
import { PRICES, REVIVE_COINS, REVIVE_LIVES, SECTORS, SLOTS } from '../src/game/tuning'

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

interface Row { level: number; earned: number; levelCoins: number; sector: number; parts: number; score: number; missions: number; boss1: boolean; rocket2: boolean; survived: boolean; stars: number; chests: number; trophies: number }
/** One player's first `runs` runs along the star map: 5 a day, one of them the Daily Star, and the weekly star once a week. */
function career(skill: Skill, seed: number, runs: number): Row[] {
  const rng = makeRng(seed)
  let save = freshSave(), earned = 0, levelCoins = 0, chests = 0
  const rows: Row[] = []
  for (let i = 1; i <= runs; i++) {
    const day = new Date(Date.UTC(2027, 0, Math.ceil(i / 5))).toISOString().slice(0, 10)
    save = award(rollDay(save, day)).save
    const coins = save.coins
    const setup = i % 5 === 0 ? dailySetup(save, 'daily', day) : i % 35 === 8 ? weeklySetup(save, weekId(day)) : nodeSetup(save, nextNode(save).id, Math.floor(rng() * 2 ** 32))
    const stats = playRun(setup, skill, rng)
    const r = settle(save, setup, stats, day)
    r.save = award(openChest(r.save) ?? r.save).save
    earned += r.save.coins - coins
    chests = r.save.stats.chests
    levelCoins += r.report.levelUps.reduce((a, l) => a + l.coins, 0)
    save = shop(r.save)
    rows.push({
      level: levelInfo(save.xp).level, earned, levelCoins, sector: Math.max(...Object.keys(save.best).map(Number)), score: stats.score,
      parts: SLOTS.reduce((a, s) => a + save.owned[s], 0), missions: r.report.missions.filter((m) => m.status === 'done').length,
      boss1: bossBeaten(save, 1), rocket2: save.unlockedSectors > 1, survived: stats.survived, stars: starsTotal(save), chests, trophies: save.achievements.length,
    })
  }
  return rows
}

const PLAYERS = 16
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]
const all = Object.fromEntries([CASUAL, SKILLED].map((s) => [s.name, Array.from({ length: PLAYERS }, (_, i) => career(s, 1000 + i, 50))]))
const at = (name: string, run: number, key: 'level' | 'earned' | 'levelCoins' | 'sector' | 'parts' | 'score' | 'stars' | 'chests' | 'trophies') => median(all[name].map((c) => c[run - 1][key]))
/** Median run in which something first happens (99 = not within 50 runs). */
const firstRun = (name: string, when: (r: Row) => boolean) => median(all[name].map((c) => { const i = c.findIndex(when); return i < 0 ? 99 : i + 1 }))
const share = (name: string, f: (r: Row) => number) => all[name].flat().reduce((a, r) => a + f(r), 0) / all[name].flat().length

describe('progression', () => {
  it('prints the tables', () => {
    console.table(Object.keys(all).flatMap((name) => [1, 5, 10, 20, 50].map((run) => {
      const levels = all[name].map((c) => c[run - 1].level).sort((a, b) => a - b)
      return {
        player: name, run, level: at(name, run, 'level'), 'most players': `${levels[1]}-${levels[14]}`, rank: rankFor(at(name, run, 'level')).name,
        score: at(name, run, 'score'), sector: at(name, run, 'sector'), 'map stars': at(name, run, 'stars'), trophies: at(name, run, 'trophies'), chests: at(name, run, 'chests'), 'coins so far': at(name, run, 'earned'),
        'of that levels': at(name, run, 'levelCoins'), 'parts of 18': at(name, run, 'parts'),
      }
    })))
    console.table(Object.keys(all).map((name) => ({
      player: name, 'sector 1 finished (boss beaten)': firstRun(name, (r) => r.boss1), 'sector 2 unlocked': firstRun(name, (r) => r.rocket2),
      'missions per run': share(name, (r) => r.missions).toFixed(2), 'runs survived': `${Math.round(100 * share(name, (r) => +r.survived))}%`,
    })))
  })
  it('the shop takes about as long as when the game launched', () => {
    // Median run in which that many parts were bought, measured before missions, bosses and the map existed
    const LAUNCH: Record<string, [number, number][]> = { Casual: [[1, 1], [6, 5], [12, 14], [18, 23]], Skilled: [[1, 1], [6, 2], [12, 6], [18, 12]] }
    const rows = Object.entries(LAUNCH).flatMap(([name, list]) => list.map(([parts, launch]) => ({ player: name, 'parts bought': parts, 'run at launch': launch, 'run now': firstRun(name, (r) => r.parts >= parts) })))
    console.table(rows)
    for (const r of rows) expect(Math.abs(r['run now'] - r['run at launch']), `${r.player} ${r['parts bought']} parts`).toBeLessThanOrEqual(Math.max(1.5, r['run at launch'] * 0.25))
  })
  it('sector 1 is a journey of a few sittings, for casual players too', () => {
    expect(firstRun('Casual', (r) => r.boss1)).toBeGreaterThanOrEqual(8)
    expect(firstRun('Casual', (r) => r.boss1)).toBeLessThanOrEqual(16)
    expect(at('Casual', 20, 'sector')).toBeGreaterThanOrEqual(2)
  })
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
      const setup = { ...makeSetup({ ...freshSave(), firstRunDone: true, runs: 8 }, 3, seed), mods: { gapChance: 0.75 } }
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
