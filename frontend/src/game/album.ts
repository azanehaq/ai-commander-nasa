// The planet album: one collectible card per playable Kepler planet curve. Everything shown comes from the
// KOI catalog values in curves.json; nothing is invented.
import curves from '../data/curves.json'
import type { Rng } from './rng'
import type { Curve } from './signal'
import { RARITY_SHARE, RARITY_WEIGHT, ROSTER_REACH, SECTORS, SIZE_CATEGORIES, TAGS, UNOWNED_BIAS, type Rarity } from './tuning'

interface Raw extends Curve { radius: number; teq: number; period: number; disposition: string }

export interface Planet {
  koi: string
  name: string // Kepler name if it has one, else the KOI
  confirmed: boolean // koi_disposition CONFIRMED; CANDIDATE stays a candidate
  radius: number // Earth radii
  teq: number // K
  period: number // days
  snr: number
  category: string
  tags: string[]
  rarity: Rarity
  /** Difficulty (0..1+) at which the engine starts using this curve. */
  unlock: number
  fact: string
}

const raw = (curves as Raw[]).filter((c) => c.type === 'planet' && c.playable).sort((a, b) => b.snr - a.snr)

export function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

const round1 = (x: number) => (Math.round(x * 10) / 10).toString()

/** One plain fact computed from the catalog numbers, chosen per planet so cards differ. */
function factFor(c: Raw): string {
  const facts: string[] = []
  if (c.period < 1) facts.push(`A year here lasts just ${round1(c.period * 24)} hours.`) // longer years are already on the card
  if (c.period < 8) facts.push(`It circles its star about ${Math.round(365.25 / c.period)} times in one Earth year.`)
  const jup = c.radius / 11.21
  facts.push(jup >= 0.9 && jup <= 1.1 ? 'It is about as wide as Jupiter.'
    : jup > 1.1 ? `It is about ${round1(jup)} times as wide as Jupiter.`
    : `About ${Math.round(c.radius ** 3).toLocaleString('en-US')} Earths would fit inside it.`) // volume scales with radius cubed
  const celsius = Math.round((c.teq - 273) / 10) * 10
  facts.push(`Its estimated temperature is about ${celsius.toLocaleString('en-US')} °C${c.teq >= 1500 ? ', hot enough to melt rock' : ''}.`)
  return facts[hash(c.koi) % facts.length]
}

const ALL: Planet[] = raw.map((c, i) => {
  const share = (i + 1) / raw.length
  return {
    koi: c.koi,
    name: c.name ?? c.koi,
    confirmed: c.disposition === 'CONFIRMED',
    radius: c.radius, teq: c.teq, period: c.period, snr: c.snr,
    category: SIZE_CATEGORIES.find((k) => c.radius >= k.minRadius)!.name,
    tags: TAGS.filter((t) => t.test(c)).map((t) => t.name),
    rarity: share <= RARITY_SHARE.common ? 'common' : share <= RARITY_SHARE.rare ? 'rare' : 'epic',
    unlock: Math.max(0, (share - 0.35) / 0.65),
    fact: factFor(c),
  }
})

export const PLANETS = ALL
export const BY_KOI = new Map(ALL.map((p) => [p.koi, p]))
/** Categories and tags that actually have planets (empty ones are dropped). */
export const CATEGORIES = SIZE_CATEGORIES.map((k) => k.name).filter((n) => ALL.some((p) => p.category === n))
export const USED_TAGS = TAGS.map((t) => t.name).filter((n) => ALL.some((p) => p.tags.includes(n)))
export const RARITY_ORDER: Rarity[] = ['epic', 'rare', 'common']

/** Planets the run will use: `size` different ones, weighted by rarity for the sector and toward unowned cards. */
export function pickRoster(rng: Rng, sector: number, size: number, owned: (koi: string) => boolean, onlyCommon = false): string[] {
  const reach = SECTORS[sector - 1].difficulty + ROSTER_REACH
  const pool = ALL.filter((p) => (onlyCommon ? p.rarity === 'common' : p.unlock <= reach))
  const weight = (p: Planet) => RARITY_WEIGHT[p.rarity][sector - 1] * (owned(p.koi) ? 1 : UNOWNED_BIAS)
  const out: string[] = []
  const left = [...pool]
  while (out.length < size && left.length) {
    const total = left.reduce((a, p) => a + weight(p), 0)
    let r = rng() * total, i = 0
    while (i < left.length - 1 && (r -= weight(left[i])) > 0) i++
    out.push(left[i].koi)
    left.splice(i, 1)
  }
  return out
}
