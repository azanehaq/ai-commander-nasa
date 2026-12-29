// What a finished run changes in the save: coins, album cards, milestones, daily streak rewards, rank-up.
import { BY_KOI, PLANETS } from './album'
import { NODE_BY_ID } from './campaign'
import { evaluateMissions, type MissionProgress } from './missions'
import { reward, type CoinLine, type Reward, type RunSetup, type RunStats } from './run'
import { levelInfo, levelReward, runXp, type LevelReward } from './level'
import type { Save, SectorBest } from './save'
import {
  ALBUM_MILESTONES, DAILY_COMPLETE_COINS, DAILY_STREAK_CAP, DAILY_STREAK_COINS, DAILY_THREE_STAR_COINS, DUPLICATE_COINS,
  MISSION_ALL_BONUS, BOSS_COINS, BOSS_XP, NODE_CLEAR_SECONDS, WEEKLY_COINS, WEEKLY_XP,
} from './tuning'

export interface RunReport {
  stats: RunStats
  reward: Reward
  sector: number
  node: string | null
  weekCleared: boolean // first clear of this week's event
  cleared: boolean // this star was cleared for the first time
  bossBeaten: number | null // sector whose boss was just beaten for the first time
  mode: RunSetup['mode']
  isBest: boolean
  prevBestScore: number
  xpBefore: number
  xpAfter: number
  levelUps: LevelReward[] // one per level gained, in order
  firstRun: boolean
  newCards: string[] // KOIs found for the first time
  milestone: number | null // album share just reached (0.25 ... 1)
  rankUp: string | null
  streak: number
  albumOwned: number
  missions: MissionProgress[]
  missionsBonus: number
}

/** Coins and XP from outside a run. Levels reached this way are paid at once. */
export function grant(save: Save, coins: number, xp: number): Save {
  const next = { ...save, coins: save.coins + coins, xp: save.xp + xp }
  const { level } = levelInfo(next.xp)
  for (let l = save.levelRewarded + 1; l <= level; l++) next.coins += levelReward(l).coins
  next.levelRewarded = Math.max(save.levelRewarded, level)
  return next
}

export function settle(save: Save, setup: RunSetup, stats: RunStats, day: string): { save: Save; report: RunReport } {
  const firstRun = !save.firstRunDone
  const node = setup.node ? NODE_BY_ID.get(setup.node) : undefined
  const weekly = setup.mode === 'weekly'
  const thisWeek = save.weekly.week === setup.day ? save.weekly : { week: setup.day ?? '', score: 0, stars: 0 }
  const prev = weekly ? (thisWeek.score ? thisWeek : undefined) : node ? save.nodes[node.id] : save.best[setup.sector]
  const prevBestScore = prev?.score ?? 0
  const missions = evaluateMissions(setup.missions ?? [], {
    survived: stats.survived,
    over: true,
    hits: stats.hits,
    perfects: stats.perfects,
    bestCombo: stats.bestCombo,
    outsmarted: stats.outsmarted,
    lives: stats.livesLeft ?? (stats.survived ? 1 : 0),
    slowUsed: stats.slowUsed ?? 0,
    predicted: stats.predicted ?? 0,
    wrongKinds: stats.wrongKinds ?? {},
    found: stats.found,
  })
  const base: RunReport = {
    stats, sector: setup.sector, node: node?.id ?? null, cleared: false, weekCleared: false, bossBeaten: null, mode: setup.mode, isBest: false, prevBestScore, xpBefore: save.xp, xpAfter: save.xp, levelUps: [],
    firstRun, newCards: [], milestone: null, rankUp: null, streak: save.daily.streak, albumOwned: Object.keys(save.album).length,
    reward: { stars: 0, starsWhy: [false, false, false], coins: 0, lines: [] },
    missions, missionsBonus: 0,
  }
  const doneMissions = missions.filter((m) => m.status === 'done')
  if (setup.mode === 'practice') {
    const r = reward(stats, setup, false)
    return { save, report: { ...base, reward: { ...r, coins: 0, lines: [] } } }
  }

  const r = reward(stats, setup, firstRun, doneMissions.length)
  const cleared = !!node && r.stars > 0 && !prev?.stars
  const beaten = cleared && node.boss ? node.sector : null
  const weekCleared = weekly && r.stars > 0 && !thisWeek.stars
  const lines: CoinLine[] = [...r.lines]
  const add = (label: string, coins: number) => { if (coins) lines.push({ label, coins }) }

  // Run missions rewards
  const missionCoins = doneMissions.reduce((a, m) => a + m.mission.coins, 0)
  const missionXp = doneMissions.reduce((a, m) => a + m.mission.xp, 0)
  const allDone = missions.length > 0 && doneMissions.length === missions.length
  const missionsBonus = allDone ? MISSION_ALL_BONUS : 0
  if (doneMissions.length > 0) add(`${doneMissions.length} mission${doneMissions.length === 1 ? '' : 's'} done`, missionCoins)
  if (missionsBonus > 0) add('All 3 missions bonus!', missionsBonus)

  if (beaten) add('Boss beaten!', BOSS_COINS[beaten - 1])

  if (weekCleared) add('Weekly star cleared!', WEEKLY_COINS)

  // Album: first hit of a planet = new card; known planets hit this run pay duplicate coins (once per planet per run)
  const album = { ...save.album }
  const hit = [...new Set(stats.found)].filter((k) => BY_KOI.has(k))
  const newCards = hit.filter((k) => !album[k])
  const dupes = hit.filter((k) => album[k])
  for (const k of newCards) album[k] = { at: day, seen: false, dupes: 0 }
  for (const k of dupes) album[k] = { ...album[k], dupes: album[k].dupes + 1 }
  add(`${dupes.length} known planet${dupes.length === 1 ? '' : 's'} again`, dupes.reduce((a, k) => a + DUPLICATE_COINS[BY_KOI.get(k)!.rarity], 0))

  let milestones = save.milestones, milestone: number | null = null
  const owned = Object.keys(album).length
  while (milestones < ALBUM_MILESTONES.length && owned >= Math.ceil(ALBUM_MILESTONES[milestones].share * PLANETS.length)) {
    const m = ALBUM_MILESTONES[milestones]
    add(`Album ${Math.round(m.share * 100)}% complete`, m.coins)
    milestone = m.share
    milestones++
  }

  // Daily Star (the streak was already counted when the attempt started)
  if (setup.mode === 'daily') {
    add('Daily Star completed', stats.survived ? DAILY_COMPLETE_COINS : 0)
    add('Daily Star: 3 stars', r.stars === 3 ? DAILY_THREE_STAR_COINS : 0)
    const days = Math.min(DAILY_STREAK_CAP, save.daily.streak)
    add(`Streak: ${save.daily.streak} day${save.daily.streak === 1 ? '' : 's'}`, days * DAILY_STREAK_COINS)
  }

  // Levels and ranks
  const xpAfter = save.xp + runXp(stats, r.stars, setup.mode) + missionXp + (beaten ? BOSS_XP : 0) + (weekCleared ? WEEKLY_XP : 0)
  const level = levelInfo(xpAfter).level
  const levelUps: LevelReward[] = []
  for (let l = save.levelRewarded + 1; l <= level; l++) levelUps.push(levelReward(l))
  for (const u of levelUps) add(u.rank ? `Level ${u.level}: ${u.rank}` : `Level ${u.level}`, u.coins)
  const rankUp = levelUps.filter((u) => u.rank).at(-1)?.rank ?? null

  const coins = Math.max(0, lines.reduce((a, l) => a + l.coins, 0))
  const isBest = (setup.mode === 'normal' || weekly) && (!prev || stats.score > prev.score)
  const better = (b?: SectorBest): SectorBest => ({ score: Math.max(b?.score ?? 0, stats.score), stars: Math.max(b?.stars ?? 0, r.stars) })
  const next: Save = {
    ...save,
    coins: save.coins + coins,
    runs: save.runs + 1,
    firstRunDone: true,
    careerScore: save.careerScore + stats.score,
    xp: xpAfter, levelRewarded: Math.max(save.levelRewarded, level),
    album, milestones,
    missionsCompleted: save.missionsCompleted + doneMissions.length,
    gapHintSeen: save.gapHintSeen || !!stats.sawGap,
    predictedTotal: save.predictedTotal + (stats.predicted ?? 0),
    best: setup.mode === 'normal'
      ? { ...save.best, [setup.sector]: better(save.best[setup.sector]) }
      : save.best,
    nodes: node ? { ...save.nodes, [node.id]: better(save.nodes[node.id]) } : save.nodes,
    weekly: weekly ? { week: thisWeek.week, ...better(thisWeek) } : save.weekly,
    stats: {
      ...save.stats,
      planets: save.stats.planets + stats.hits, perfects: save.stats.perfects + stats.perfects, outsmarted: save.stats.outsmarted + stats.outsmarted,
      bestCombo: Math.max(save.stats.bestCombo, stats.bestCombo), bestScore: Math.max(save.stats.bestScore, stats.score),
      lasted: save.stats.lasted + (stats.survived || (stats.seconds ?? 0) >= NODE_CLEAR_SECONDS ? 1 : 0),
      dailies: save.stats.dailies + (setup.mode === 'daily' ? 1 : 0), weeklies: save.stats.weeklies + (weekCleared ? 1 : 0),
    },
    selectedNode: cleared ? null : save.selectedNode, // move on to the next star
    daily: setup.mode === 'daily' ? { ...save.daily, lastScore: stats.score, lastStars: r.stars } : save.daily,
  }
  return {
    save: next,
    report: {
      ...base, reward: { ...r, coins, lines }, cleared, weekCleared, bossBeaten: beaten, isBest, xpAfter, levelUps, newCards, milestone, rankUp,
      streak: save.daily.streak, albumOwned: owned, missionsBonus,
    },
  }
}
