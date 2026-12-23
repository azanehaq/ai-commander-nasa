// What a finished run changes in the save: coins, album cards, milestones, daily streak rewards, rank-up.
import { BY_KOI, PLANETS } from './album'
import { reward, type CoinLine, type Reward, type RunSetup, type RunStats } from './run'
import { rankFor, type Save } from './save'
import {
  ALBUM_MILESTONES, DAILY_COMPLETE_COINS, DAILY_STREAK_CAP, DAILY_STREAK_COINS, DAILY_THREE_STAR_COINS, DUPLICATE_COINS,
  RANK_REWARD, RANKS,
} from './tuning'

export interface RunReport {
  stats: RunStats
  reward: Reward
  sector: number
  mode: RunSetup['mode']
  isBest: boolean
  careerBefore: number
  careerAfter: number
  firstRun: boolean
  newCards: string[] // KOIs found for the first time
  milestone: number | null // album share just reached (0.25 ... 1)
  rankUp: string | null
  streak: number
  albumOwned: number
}

export function settle(save: Save, setup: RunSetup, stats: RunStats, day: string): { save: Save; report: RunReport } {
  const firstRun = !save.firstRunDone
  const base: RunReport = {
    stats, sector: setup.sector, mode: setup.mode, isBest: false, careerBefore: save.careerScore, careerAfter: save.careerScore,
    firstRun, newCards: [], milestone: null, rankUp: null, streak: save.daily.streak, albumOwned: Object.keys(save.album).length,
    reward: { stars: 0, starsWhy: [false, false, false], coins: 0, lines: [] },
  }
  if (setup.mode === 'practice') {
    const r = reward(stats, setup, false)
    return { save, report: { ...base, reward: { ...r, coins: 0, lines: [] } } }
  }

  const r = reward(stats, setup, firstRun)
  const lines: CoinLine[] = [...r.lines]
  const add = (label: string, coins: number) => { if (coins) lines.push({ label, coins }) }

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

  // Rank-up
  const careerAfter = save.careerScore + stats.score
  const rank = rankFor(careerAfter)
  let rankRewarded = save.rankRewarded, rankUp: string | null = null
  for (let i = save.rankRewarded + 1; i <= rank.index; i++) {
    add(`Promoted to ${RANKS[i].name}`, RANK_REWARD[i])
    rankRewarded = i
    rankUp = RANKS[i].name
  }

  const coins = Math.max(0, lines.reduce((a, l) => a + l.coins, 0))
  const prev = save.best[setup.sector]
  const isBest = setup.mode === 'normal' && (!prev || stats.score > prev.score)
  const next: Save = {
    ...save,
    coins: save.coins + coins,
    runs: save.runs + 1,
    firstRunDone: true,
    careerScore: careerAfter,
    rank: rank.name,
    album, milestones, rankRewarded,
    best: setup.mode === 'normal'
      ? { ...save.best, [setup.sector]: { score: Math.max(prev?.score ?? 0, stats.score), stars: Math.max(prev?.stars ?? 0, r.stars) } }
      : save.best,
    daily: setup.mode === 'daily' ? { ...save.daily, lastScore: stats.score, lastStars: r.stars } : save.daily,
  }
  return {
    save: next,
    report: { ...base, reward: { ...r, coins, lines }, isBest, careerAfter, newCards, milestone, rankUp, streak: save.daily.streak, albumOwned: owned },
  }
}
