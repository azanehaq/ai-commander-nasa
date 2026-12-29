// TRANSIT game rules. No React, no DOM, no network: call update(dt) every frame and tap() on input.
// A run is configured by the sector and the equipped parts (see runConfig in run.ts).
import { evaluateMissions, type MissionProgress, type MissionSnapshot, type RunMission } from './missions'
import { makeRng, type Rng } from './rng'
import type { RunStats } from './run'
import { DURATION_U, HALF, makeEvent, makeNoise, type Curve, type DataGap, type Kind, type RhythmTrack, type SignalEvent } from './signal'
import {
  AI_HINT_CHANCE, AI_OUTSMART_POINTS, AI_THRESHOLD, DATA_GAP_CHANCE, DATA_GAP_WIDTH, MIN_EVENT_GAP, MIN_GAP_SPACING,
  PRACTICE_SECONDS, PREDICT_BONUS_POINTS, RAMP_START, RHYTHM_PERIOD, RHYTHM_RESONANCE, RHYTHM_REVEAL_TRANSITS,
  RUN_SECONDS, SLOW_COOLDOWN, SLOW_FACTOR, type RunMods, type Sector,
} from './tuning'

const PERFECT = 0.08 // seconds either side of the dip centre
export const GOOD = 0.2
const NEAR = 0.38 // outside GOOD but this close = "too early / too late": breaks combo, costs no life
const HITS_PER_MULTIPLIER = 4
const MAX_MULTIPLIER = 5

export type Sound = 'perfect' | 'good' | 'miss' | 'wrong' | 'over' | 'complete' | 'slow' | 'bonus' | 'whoosh' | 'mission' | 'predict'
/** Extra detail for a sound: the combo count for hits, the trap kind (or 'none') for wrong taps. */
export type SoundDetail = number | Kind | 'none' | undefined
interface Hit { at: number; perfect: boolean; name: string | null }
interface Popup { text: string; sub?: string; tone: 'good' | 'bad' | 'info' | 'ai'; at: number }

export interface RunConfig {
  seed: number
  /** First run ever: 20 s practice where no lives are lost, scripted intro order and on-screen teaching. */
  teach: boolean
  sector: Sector
  lookAhead: number
  noiseMul: number
  lives: number
  slowCharges: number
  slowSeconds: number
  aiHints: boolean
  /** KOIs of the planets this run uses (see pickRoster). Omitted = every playable planet. */
  roster?: string[]
  /** HUD label instead of "SECTOR n" (e.g. the daily star). */
  label?: string
  /** Optional run missions to track live during the run. */
  missions?: RunMission[]
  /** What the star's modifier changes (its noise is already part of noiseMul). */
  mods?: RunMods
  /** Whether the player has already seen the first-time data-gap hint. */
  gapHintSeen?: boolean
}

const WRONG_TEXT: Record<Exclude<Kind, 'planet'>, [string, string]> = {
  eclipse: ['TOO DEEP', 'two stars eclipsing'],
  spot: ['STARSPOT', 'too slow and wide'],
  spike: ['GLITCH', 'too thin'],
  flare: ['FLARE', 'planets only dim a star'],
  flat: ['JUST NOISE', 'no clear dip there'],
}

// Order of events in the very first run, so each trap is introduced once while nothing can go wrong.
const INTRO: Kind[] = ['planet', 'planet', 'planet', 'eclipse', 'planet', 'spot', 'planet', 'spike', 'planet', 'flare']

export class Engine {
  t = 0
  pos = 0
  lives: number
  readonly maxLives: number
  score = 0
  combo = 0
  bestCombo = 0
  hits = 0
  perfects = 0
  planetsSeen = 0
  wrongTaps = 0
  outsmarted = 0
  slowUsed = 0
  predicted = 0
  sawGap = false
  wrongKinds: Partial<Record<Kind | 'none', number>> = {}
  /** KOIs of planets hit this run, in order (may repeat). */
  found: string[] = []
  over: 'lost' | 'complete' | null = null
  events: SignalEvent[] = []
  gaps: DataGap[] = []
  readonly tracks: RhythmTrack[] = []
  popup: Popup | null = null
  lastTapAt = -9
  lastWrongAt = -9
  lastHit: Hit | null = null
  multiplierUpAt = -9
  readonly seed: number
  readonly teach: boolean
  readonly lookAhead: number
  readonly runSeconds: number
  readonly practiceSeconds: number
  readonly sector: Sector
  readonly label: string
  readonly boss: boolean
  readonly gapHintSeen: boolean
  readonly missions: RunMission[]
  private missionDone = new Set<string>()
  // slow motion (real seconds)
  slowCharges: number
  slowLeft = 0
  slowCooldown = 0
  readonly slowSeconds: number

  private rng: Rng
  private hintRng: Rng
  private gapRng: Rng
  private noise: (u: number) => number
  private noiseMul: number
  private trapRate: number
  private trapWeight: Record<Exclude<Kind, 'planet'>, number>
  private gapChance: number
  private aiHints: boolean
  private planets: Curve[]
  private roster: Curve[]
  private shareOf = new Map<Curve, number>()
  private deep: Curve[]
  private flat: Curve[]
  private nextStart = 1.9 // first planet reaches the line about 2.4 s after the start
  private lastEnd = -10
  private lastGapEnd = -99
  private made = 0
  private trapsInRow = 0
  private planetsInRow = 0
  private trackNext: number[] = [] // index of the next transit to add, per track
  private firstGap: DataGap | null = null
  private revealedAt: number | null = null // when the first rhythm tick came into view
  private seenByTrack: number[] = [0, 0]
  private countedTracks = new Set<SignalEvent>()
  private deafUntilU = -1
  private deafUntilT = -1
  private play: (s: Sound, d?: SoundDetail) => void

  constructor(curves: Curve[], cfg: RunConfig, onSound?: (s: Sound, d?: SoundDetail) => void) {
    const mods = cfg.mods ?? {}
    this.seed = cfg.seed
    this.rng = makeRng(cfg.seed)
    this.hintRng = makeRng(cfg.seed ^ 0x9e3779b9) // separate stream: hints never change the curve
    this.gapRng = makeRng(cfg.seed ^ 0x67617073) // separate stream for gap decisions
    this.noise = makeNoise(cfg.seed)
    this.teach = cfg.teach
    this.practiceSeconds = cfg.teach ? PRACTICE_SECONDS : 0
    this.sector = cfg.sector
    this.runSeconds = mods.runSeconds ?? RUN_SECONDS
    this.boss = !!mods.boss
    this.gapHintSeen = !!cfg.gapHintSeen
    this.label = cfg.label ?? `SECTOR ${cfg.sector.id}`
    this.missions = cfg.missions ?? []
    this.lookAhead = cfg.lookAhead
    this.noiseMul = cfg.noiseMul * cfg.sector.noise
    this.trapRate = mods.trapRate ?? cfg.sector.trapRate
    this.trapWeight = {
      eclipse: 0.32 * (mods.eclipseWeight ?? 1), spot: 0.22 * (mods.spotWeight ?? 1), spike: 0.2,
      flare: 0.16 * (mods.flareWeight ?? 1), flat: 0.1,
    }
    this.gapChance = cfg.teach ? 0 : (mods.gapChance ?? DATA_GAP_CHANCE[cfg.sector.id - 1])
    this.lives = this.maxLives = cfg.lives
    this.slowCharges = cfg.slowCharges
    this.slowSeconds = cfg.slowSeconds
    this.aiHints = cfg.aiHints
    this.play = onSound ?? (() => {})
    const of = (type: Curve['type']) => curves.filter((c) => c.type === type && c.playable)
    this.planets = of('planet').sort((a, b) => b.snr - a.snr) // clearest first
    this.planets.forEach((c, i) => this.shareOf.set(c, (i + 1) / this.planets.length))
    const roster = cfg.roster && this.planets.filter((c) => cfg.roster!.includes(c.koi))
    this.roster = roster && roster.length ? roster : this.planets
    this.deep = of('deep')
    this.flat = of('flat')

    // Deterministic periodic planet tracks (never in the very first teach run).
    const trackCount = cfg.teach ? 0 : (mods.rhythmPlanets ?? (cfg.sector.id >= 3 ? 2 : 1))
    const trackRng = makeRng(cfg.seed ^ 0x72687974)
    const period = RHYTHM_PERIOD[0] + trackRng() * (RHYTHM_PERIOD[1] - RHYTHM_PERIOD[0])
    const first = 2.6 + trackRng() * 1.1
    // roster is sorted clearest first, so the rhythm planets are the easiest ones to recognise
    if (trackCount >= 1) this.tracks.push({ id: 0, curve: this.roster[0], period, firstCenter: first, color: '#22d3ee' })
    // Orbits in a 3:2 resonance, a quarter period apart: the two planets can never transit at the same time.
    if (trackCount >= 2 && this.roster.length >= 2) {
      this.tracks.push({ id: 1, curve: this.roster[1], period: period * RHYTHM_RESONANCE, firstCenter: first + period / 4, color: '#fbbf24' })
    }
    this.trackNext = this.tracks.map(() => 0)
    this.fill()
  }

  get speed() {
    const { startSpeed, maxSpeed } = this.sector
    const k = Math.min(1, Math.max(0, (this.t - RAMP_START) / (this.runSeconds - RAMP_START)))
    return startSpeed + (maxSpeed - startSpeed) * k
  }
  get safe() { return this.t < this.practiceSeconds }
  get slowing() { return this.slowLeft > 0 }
  get multiplier() { return Math.min(MAX_MULTIPLIER, 1 + Math.floor(this.combo / HITS_PER_MULTIPLIER)) }
  get accuracy() { const n = this.planetsSeen + this.wrongTaps; return n ? this.hits / n : 0 }

  /** Curve height at world position u. */
  valueAt(u: number): number {
    let v = this.noise(u) * (0.014 + 0.026 * Math.min(1, Math.max(0, u) / 160)) * this.noiseMul
    for (const e of this.events) {
      const x = u - e.center
      if (x > -e.half && x < e.half) v += e.depthAt(x)
    }
    return v
  }

  /** The AI hint to show now: the nearest unjudged hinted event that is on screen ahead of the line. */
  get activeHint(): SignalEvent | null {
    for (const e of this.events) {
      if (!e.hint || e.hint.judged || e.resolved) continue
      if (e.center < this.pos - 0.05) continue
      return e.center < this.pos + this.lookAhead * 0.95 ? e : null
    }
    return null
  }

  /** True once at least RHYTHM_REVEAL_TRANSITS transits of this periodic planet have passed the scan line. */
  trackRevealed(id: 0 | 1): boolean {
    return this.seenByTrack[id] >= RHYTHM_REVEAL_TRANSITS
  }

  /** True when world position `u` sits inside a scheduled data gap. */
  isInGap(u: number): boolean {
    return this.gaps.some((g) => u >= g.start && u <= g.end)
  }

  /** Explains the rhythm ticks when they first appear, to a player who has not reached a data gap yet. */
  get showRhythmHint() { return !this.gapHintSeen && this.revealedAt !== null && this.t - this.revealedAt < 4.5 }

  /** The first gap of the run while it is on screen, to explain gaps to a player who has not seen one. */
  get activeGapHint(): DataGap | null {
    const g = this.firstGap
    return !this.gapHintSeen && g && g.end >= this.pos && g.start < this.pos + this.lookAhead ? g : null
  }

  /** Real seconds `dt` since the last frame. */
  update(dt: number) {
    if (this.over) return
    if (this.slowLeft > 0) {
      this.slowLeft -= dt
      if (this.slowLeft <= 0) { this.slowLeft = 0; this.slowCooldown = SLOW_COOLDOWN }
    } else if (this.slowCooldown > 0) this.slowCooldown = Math.max(0, this.slowCooldown - dt)
    const gdt = dt * (this.slowing ? SLOW_FACTOR : 1)
    this.t += gdt
    this.pos += gdt * this.speed
    if (this.firstGap && this.pos >= this.firstGap.start) this.sawGap = true
    if (this.revealedAt === null && this.events.some((e) => e.trackId !== undefined && !e.resolved && this.trackRevealed(e.trackId)
      && e.center > this.pos && e.center < this.pos + this.lookAhead * 0.95)) this.revealedAt = this.t
    for (const e of this.events) {
      if (e.trackId !== undefined && !this.countedTracks.has(e) && this.pos >= e.center + 0.1) {
        this.countedTracks.add(e)
        this.seenByTrack[e.trackId]++
      }
      if (e.kind === 'planet' && !e.crossed && this.pos > e.center - DURATION_U / 2) { e.crossed = true; this.play('whoosh') }
      if (e.kind === 'planet' && !e.resolved && this.pos > e.center + (GOOD + 0.05) * this.speed) {
        e.resolved = 'missed'
        this.planetsSeen++
        if (e.hint) e.hint.judged = true
        if (e.inGap) {
          this.say('MISSED IN GAP', 'info', 'no life lost · follow the ticks')
        } else {
          this.say('MISSED', 'info', this.multiplier > 1 ? 'combo lost' : undefined)
        }
        if (this.combo > 0) this.play('miss')
        this.combo = 0
      }
      // A trap the AI called a planet, left alone by the player: they outsmarted the AI.
      if (e.kind !== 'planet' && e.hint && !e.hint.judged && this.pos > e.center + e.reach) {
        e.hint.judged = true
        if (e.hint.planet && !e.resolved) this.outsmart()
      }
    }
    while (this.events.length && this.events[0].center + this.events[0].half < this.pos - 2) {
      this.countedTracks.delete(this.events[0])
      this.events.shift()
    }
    while (this.gaps.length && this.gaps[0].end < this.pos - 3) this.gaps.shift()
    this.fill()
    if (this.t >= this.runSeconds) { this.over = 'complete'; this.play('complete') }
  }

  /** Starts slow motion if a charge is left and it is not cooling down. */
  slow(): boolean {
    if (this.over || this.slowCharges <= 0 || this.slowLeft > 0 || this.slowCooldown > 0) return false
    this.slowCharges--
    this.slowUsed++
    this.slowLeft = this.slowSeconds
    this.play('slow')
    return true
  }

  /** Live snapshot for mission evaluation and final run stats. */
  missionSnapshot(): MissionSnapshot {
    return {
      survived: this.over === 'complete',
      over: this.over !== null,
      hits: this.hits,
      perfects: this.perfects,
      bestCombo: this.bestCombo,
      outsmarted: this.outsmarted,
      lives: this.lives,
      slowUsed: this.slowUsed,
      predicted: this.predicted,
      wrongKinds: { ...this.wrongKinds },
      found: this.found,
    }
  }

  /** Result of the run, for rewards and the results screen. */
  stats(): RunStats {
    return {
      survived: this.over === 'complete', score: this.score, hits: this.hits, perfects: this.perfects, planetsSeen: this.planetsSeen,
      wrongTaps: this.wrongTaps, accuracy: this.accuracy, bestCombo: this.bestCombo, outsmarted: this.outsmarted, found: this.found,
      seconds: this.t, livesLeft: this.lives, slowUsed: this.slowUsed, predicted: this.predicted, sawGap: this.sawGap, wrongKinds: { ...this.wrongKinds },
    }
  }

  missionStatus(): MissionProgress[] {
    return evaluateMissions(this.missions, this.missionSnapshot())
  }

  private checkMissions() {
    if (!this.missions.length) return
    for (const mp of this.missionStatus()) {
      if (!mp.mission.hold && mp.status === 'done' && !this.missionDone.has(mp.mission.id)) {
        this.missionDone.add(mp.mission.id)
        this.play('mission')
      }
    }
  }

  /** Continues a lost run with a few lives. Only the player's state changes: the curve ahead stays the same. */
  revive(lives: number): boolean {
    if (this.over !== 'lost') return false
    this.over = null
    this.lives = Math.min(this.maxLives, lives)
    this.lastWrongAt = -9
    this.say('BATTERY RECHARGED', 'good')
    return true
  }

  /** `lag`: real seconds between the last update and the real moment of the tap (from the input event's timestamp). */
  tap(lag = 0) {
    if (this.over) return
    const u = this.pos + lag * (this.slowing ? SLOW_FACTOR : 1) * this.speed
    if (u < this.deafUntilU || this.t < this.deafUntilT) return
    this.lastTapAt = this.t

    let planet: SignalEvent | null = null
    for (const e of this.events) {
      if (e.kind !== 'planet' || e.resolved) continue
      if (!planet || Math.abs(u - e.center) < Math.abs(u - planet.center)) planet = e
    }
    const off = planet ? (u - planet.center) / this.speed : Infinity

    // A data gap hides the dip, so a badly timed tap inside one costs the combo, never a life.
    const hidden = planet?.inGap ? this.gaps.find((g) => g.center === planet.center && u >= g.start && u <= g.end) : undefined

    if (planet && Math.abs(off) <= GOOD) {
      const perfect = Math.abs(off) <= PERFECT
      planet.resolved = 'hit'
      this.planetsSeen++
      this.hits++
      this.combo++
      this.bestCombo = Math.max(this.bestCombo, this.combo)
      if (perfect) this.perfects++
      if (this.combo % HITS_PER_MULTIPLIER === 0 && this.multiplier > 1 && this.combo / HITS_PER_MULTIPLIER < MAX_MULTIPLIER) this.multiplierUpAt = this.t
      const name = planet.curve ? planet.curve.name ?? planet.curve.koi : null
      if (planet.curve) this.found.push(planet.curve.koi)
      this.lastHit = { at: this.t, perfect, name }
      const basePts = (perfect ? 100 : 50) * this.multiplier
      if (planet.inGap) {
        this.predicted++
        const predBonus = PREDICT_BONUS_POINTS * this.multiplier
        const total = basePts + predBonus
        this.score += total
        this.say('PREDICTED!', 'good', `+${total} (${perfect ? 'perfect' : 'good'} + rhythm bonus)`)
        this.play('predict')
      } else {
        this.score += basePts
        this.say(perfect ? 'PERFECT' : 'GOOD', 'good', `+${basePts}`)
        this.play(perfect ? 'perfect' : 'good', this.combo)
      }
      this.deafUntilU = Math.max(planet.center + GOOD * this.speed, hidden?.end ?? 0)
      if (planet.hint && !planet.hint.judged) {
        planet.hint.judged = true
        if (!planet.hint.planet) this.outsmart()
      }
      this.checkMissions()
      return
    }

    const trap = this.events.find((e) => e.kind !== 'planet' && Math.abs(u - e.center) <= e.reach)
    if (trap) {
      trap.resolved = 'wrong'
      if (trap.hint) trap.hint.judged = true
      const [text, sub] = WRONG_TEXT[trap.kind as Exclude<Kind, 'planet'>]
      this.wrong(text, sub, trap.kind)
      this.deafUntilU = Math.max(this.deafUntilU, trap.center)
      return
    }

    if (planet && (Math.abs(off) <= NEAR || hidden)) {
      planet.resolved = 'missed'
      if (planet.hint) planet.hint.judged = true
      this.planetsSeen++
      this.combo = 0
      this.say(off < 0 ? 'TOO EARLY' : 'TOO LATE', 'info', hidden ? 'tap when the tick is on the line' : 'tap when the dip is on the line')
      this.play('miss')
      this.deafUntilU = Math.max(planet.center + GOOD * this.speed, hidden?.end ?? 0) // a corrective second tap must not cost a life
      return
    }
    this.wrong('NOTHING THERE', 'wait for a dip', 'none')
  }

  private outsmart() {
    this.outsmarted++
    this.score += AI_OUTSMART_POINTS
    this.say('YOU BEAT THE AI', 'ai', `+${AI_OUTSMART_POINTS} bonus`)
    this.play('bonus')
    this.checkMissions()
  }

  private wrong(text: string, sub: string, kind: Kind | 'none') {
    this.combo = 0
    this.wrongTaps++
    this.wrongKinds[kind] = (this.wrongKinds[kind] ?? 0) + 1
    this.lastWrongAt = this.t
    this.deafUntilT = this.t + 0.5
    if (this.safe) {
      this.say(text, 'bad', `${sub} (practice: no life lost)`)
      this.play('wrong', kind)
      return
    }
    this.lives--
    this.say(text, 'bad', sub)
    if (this.lives <= 0) { this.over = 'lost'; this.play('over') } else this.play('wrong', kind)
  }

  private say(text: string, tone: Popup['tone'], sub?: string) {
    this.popup = { text, sub, tone, at: this.t }
  }

  // ---- curve generation ----
  // Fairness rule: everything below may depend only on the seed, the sector and the roster, never on taps, lives,
  // slow motion or time. Position decides WHEN an event is generated, not WHICH one (tests/fairness.test.ts).
  private get difficulty() { return Math.min(1, this.sector.difficulty + this.nextStart / 160) }

  private fill() {
    while (this.nextStart < this.pos + this.lookAhead + 3) {
      const next = this.nextTransit()
      // Clear curve left before the next periodic transit, which always keeps its place in the rhythm.
      const room = next ? next.start - MIN_EVENT_GAP - this.nextStart : Infinity
      const kind = room < HALF.spike * 2 ? null : this.pickKind(room)
      if (next && !kind) this.addTransit(next.i)
      else this.addFiller(kind!)
    }
  }

  private nextTransit() {
    let i = -1
    this.trackNext.forEach((n, k) => { if (i < 0 || this.centerOf(k, n) < this.centerOf(i, this.trackNext[i])) i = k })
    return i < 0 ? null : { i, start: this.centerOf(i, this.trackNext[i]) - HALF.planet }
  }
  private centerOf(track: number, n: number) { return this.tracks[track].firstCenter + n * this.tracks[track].period }

  /** Adds the next transit of a periodic planet, sometimes hidden by a data gap once its rhythm can be known. */
  private addTransit(i: number) {
    const track = this.tracks[i]
    const n = this.trackNext[i]++
    const e = makeEvent('planet', this.centerOf(i, n) - HALF.planet, this.rng, track.curve)
    e.trackId = track.id
    e.trackIndex = n
    let clear = e.center + e.half + MIN_EVENT_GAP
    if (n >= RHYTHM_REVEAL_TRANSITS && e.center - this.lastGapEnd >= MIN_GAP_SPACING && this.gapRng() < this.gapChance) {
      const half = (DATA_GAP_WIDTH[0] + this.gapRng() * (DATA_GAP_WIDTH[1] - DATA_GAP_WIDTH[0])) / 2
      const gap = { start: Math.max(this.lastEnd + 0.08, e.center - half), end: e.center + half, center: e.center }
      e.inGap = true
      this.gaps.push(gap)
      this.firstGap ??= gap
      this.lastGapEnd = gap.end
      clear = Math.max(clear, gap.end + 0.25) // nothing else may start before the gap is over: no trap is ever hidden
    }
    this.trapsInRow = 0
    this.planetsInRow++
    this.add(e, clear)
  }

  /** Adds a planet or trap that is not part of a rhythm. */
  private addFiller(kind: Kind) {
    const e = makeEvent(kind, this.nextStart, this.rng, this.pickCurve(kind))
    const gap = this.teach && this.made < INTRO.length ? 0.75 : 0.35 + this.rng() * (1 - 0.5 * this.difficulty)
    this.add(e, e.center + e.half + gap)
  }

  private add(e: SignalEvent, nextStart: number) {
    if (this.aiHints && e.curve && this.made > 1 && !e.inGap && this.hintRng() < AI_HINT_CHANCE) {
      e.hint = { planet: e.curve.aiScore >= AI_THRESHOLD, score: e.curve.aiScore, judged: false }
    }
    this.events.push(e)
    this.lastEnd = e.center + e.half
    this.nextStart = Math.max(this.nextStart, nextStart)
    this.made++
  }

  /** The next filler that fits into `room` u, or null if there is no good one. */
  private pickKind(room: number): Kind | null {
    if (this.teach && this.made < INTRO.length) return INTRO[this.made]
    let kind: Kind | null = room >= HALF.planet * 2 ? 'planet' : null
    if (this.made > 1 && this.trapsInRow < 2 && (this.planetsInRow >= 4 || this.rng() < this.trapRate)) {
      const traps = (Object.keys(this.trapWeight) as (keyof typeof this.trapWeight)[]).filter((k) => HALF[k] * 2 <= room)
      let r = this.rng() * traps.reduce((a, k) => a + this.trapWeight[k], 0)
      kind = traps.find((k) => (r -= this.trapWeight[k]) < 0) ?? kind
    }
    if (!kind) return null
    this.trapsInRow = kind === 'planet' ? 0 : this.trapsInRow + 1
    this.planetsInRow = kind === 'planet' ? this.planetsInRow + 1 : 0
    return kind
  }

  private pickCurve(kind: Kind): Curve | undefined {
    const one = (list: Curve[], share = 1) => list[Math.floor(this.rng() * Math.max(1, Math.ceil(list.length * share)))]
    if (kind === 'planet') {
      // Noisy (dimmer) planets only later in the run or in harder sectors; fall back to the clearest roster planet.
      const limit = 0.35 + 0.65 * this.difficulty
      const open = this.roster.filter((c) => this.shareOf.get(c)! <= limit + 1e-9)
      return one(open.length ? open : this.roster.slice(0, 1))
    }
    if (kind === 'eclipse') return one(this.deep)
    if (kind === 'flat') return one(this.flat)
    return undefined
  }
}
