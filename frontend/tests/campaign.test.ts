import { describe, expect, it } from 'vitest'
import curves from '../src/data/curves.json'
import { chosenNode, nextNode, NODE_BY_ID, NODES, nodeUnlocked } from '../src/game/campaign'
import { Engine } from '../src/game/engine'
import { forecast } from '../src/game/forecast'
import { paintUnlocked } from '../src/game/level'
import { settle } from '../src/game/progress'
import { runConfig, type RunStats } from '../src/game/run'
import { freshSave, type Save } from '../src/game/save'
import { nodeSetup } from '../src/game/setup'
import type { Curve } from '../src/game/signal'
import { BOSS_COINS, BOSS_SECONDS, PAINTS, SECTORS } from '../src/game/tuning'

const player: Save = { ...freshSave(), firstRunDone: true, runs: 8, unlockedSectors: 5, equipped: { telescope: 0, camera: 0, solar: 0, antenna: 0, rocket: 3, orbit: 0 } }
const won: RunStats = { survived: true, score: 5000, hits: 30, perfects: 10, planetsSeen: 33, wrongTaps: 1, accuracy: 0.88, bestCombo: 12, outsmarted: 0, found: [], livesLeft: 3, slowUsed: 0, predicted: 2, wrongKinds: {} }
const cleared = (n: number) => Object.fromEntries(NODES.slice(0, n).map((x) => [x.id, { score: 1, stars: 1 }]))

describe('star map', () => {
  it('has 7 stars in each of 5 sectors, a boss last, all different', () => {
    expect(NODES).toHaveLength(35)
    expect(NODES.filter((n) => n.boss).map((n) => n.id)).toEqual(['1-7', '2-7', '3-7', '4-7', '5-7'])
    expect(new Set(NODES.map((n) => n.name)).size).toBe(35)
    expect(new Set(NODES.map((n) => n.seed)).size).toBe(35)
  })
  it('opens stars one by one and sends the player to the next', () => {
    const s = { ...player, nodes: {} }
    expect(nextNode(s).id).toBe('1-1')
    expect(nodeUnlocked(s, NODE_BY_ID.get('1-2')!)).toBe(false)
    expect(nextNode({ ...s, nodes: cleared(3) }).id).toBe('1-4')
    expect(nextNode({ ...s, nodes: cleared(7) }).id).toBe('2-1')
    expect(nextNode({ ...s, nodes: cleared(35) }).sector).toBe(5)
    // A rocket that is too small never gets a star it cannot reach
    expect(nextNode({ ...s, nodes: cleared(7), equipped: { ...s.equipped, rocket: 0 } }).sector).toBe(1)
    expect(chosenNode({ ...s, selectedNode: '4-5' }).id).toBe('1-1') // still locked
    expect(chosenNode({ ...s, nodes: cleared(3), selectedNode: '1-2' }).id).toBe('1-2')
  })
  it('keeps the sky of a star until it is cleared', () => {
    const s = { ...player, nodes: cleared(1) }
    expect(nodeSetup(s, '1-2').seed).toBe(nodeSetup(s, '1-2').seed)
    expect(nodeSetup(s, '1-1', 5).seed).toBe(5)
  })
  it('gives node stars: last a minute, 2 missions or accuracy, all missions', () => {
    const setup = nodeSetup(player, '1-1')
    const mission = (id: string, target: number) => ({ id, kind: 'hits' as const, short: id, label: id, target, hold: false, coins: 5, xp: 5 })
    const stars = (stats: Partial<RunStats>, targets: number[]) =>
      settle(player, { ...setup, missions: targets.map((t, i) => mission(`m${i}`, t)) }, { ...won, ...stats }, '2027-01-01').report.reward.stars
    expect(stars({ survived: false, seconds: 59 }, [1, 1, 1])).toBe(0)
    expect(stars({ survived: false, seconds: 61 }, [1, 1, 1])).toBe(1)
    expect(settle(player, nodeSetup(player, '1-7'), { ...won, survived: false, seconds: 110 }, '2027-01-01').report.reward.stars).toBe(0) // bosses are beaten, not outlasted
    expect(stars({ accuracy: 0.5 }, [1, 99, 99])).toBe(1)
    expect(stars({ accuracy: 0.5 }, [1, 1, 99])).toBe(2)
    expect(stars({ accuracy: 0.85 }, [99, 99, 99])).toBe(2)
    expect(stars({ accuracy: 0.5 }, [1, 1, 1])).toBe(3)
  })
  it('pays a boss once, with its paint', () => {
    const s: Save = { ...player, nodes: cleared(6) }
    const paint = PAINTS.find((p) => p.boss === 1)!
    expect(paintUnlocked(paint, s)).toBe(false)
    const first = settle(s, nodeSetup(s, '1-7'), won, '2027-01-01')
    expect(first.report).toMatchObject({ cleared: true, bossBeaten: 1 })
    expect(first.report.reward.lines).toContainEqual({ label: 'Boss beaten!', coins: BOSS_COINS[0] })
    expect(paintUnlocked(paint, first.save)).toBe(true)
    const again = settle(first.save, nodeSetup(first.save, '1-7'), { ...won, score: 10 }, '2027-01-01')
    expect(again.report).toMatchObject({ cleared: false, bossBeaten: null, isBest: false })
    expect(again.save.nodes['1-7'].score).toBe(won.score)
  })
  it('makes every star what it says it is', () => {
    const count = (id: string) => {
      const g = new Engine(curves as Curve[], runConfig(nodeSetup(player, id)))
      const kinds: Record<string, number> = {}, seen = new Set<object>()
      while (!g.over) { g.update(0.1); for (const e of g.events) if (e.center < g.pos && !seen.has(e)) { seen.add(e); kinds[e.kind] = (kinds[e.kind] ?? 0) + 1 } }
      return { kinds, g }
    }
    for (const n of NODES) {
      const { kinds, g } = count(n.id), f = forecast(nodeSetup(player, n.id))
      const top = (k: string) => { for (const o of ['eclipse', 'spot', 'spike', 'flare', 'flat']) if (o !== k) expect(kinds[k], `${n.id} ${k} vs ${o}`).toBeGreaterThan(kinds[o] ?? 0) }
      if (n.mod === 'binary') top('eclipse')
      if (n.mod === 'flare') top('flare')
      if (n.mod === 'spotted') top('spot')
      if (n.mod === 'twin' || n.boss) expect(g.tracks).toHaveLength(2)
      if (n.mod === 'gaps' || n.boss) expect(f.gaps, n.id).toBeGreaterThanOrEqual(3)
      if (n.mod === 'calm') expect(f.gaps).toBe(0)
      expect(g.runSeconds).toBe(n.boss ? BOSS_SECONDS : 90)
      expect(g.sector).toBe(SECTORS[n.sector - 1])
    }
  })
  it('counts the first run as the first star', () => {
    const s = freshSave()
    const setup = nodeSetup(s, '1-1')
    expect(setup).toMatchObject({ teach: true, node: '1-1' })
    expect(setup.mods).toBeUndefined()
    for (const stats of [won, { ...won, survived: false, seconds: 25 }]) expect(nextNode(settle(s, setup, stats, '2027-01-01').save).id).toBe('1-2')
  })
})
