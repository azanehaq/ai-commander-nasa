// TRANSIT game rules. No React, no DOM, no network: call update(dt) every frame and tap() on input.
// A run is configured by the sector and the equipped parts (see runConfig in run.ts).
import { evaluateMissions, type MissionProgress, type MissionSnapshot, type RunMission } from './missions'
import { makeRng, type Rng } from './rng'
import { DURATION_U, makeEvent, makeNoise, type Curve, type Kind, type SignalEvent } from './signal'
import {
  AI_HINT_CHANCE, AI_OUTSMART_POINTS, AI_THRESHOLD, PRACTICE_SECONDS, RAMP_START, RUN_SECONDS, SLOW_COOLDOWN,
  SLOW_FACTOR, type Sector,
} from './tuning'

const PERFECT = 0.08 // seconds either side of the dip centre
export const GOOD = 0.2
const NEAR = 0.38 // outside GOOD but this close = "too early / too late": breaks combo, costs no life
const HITS_PER_MULTIPLIER = 4
const MAX_MULTIPLIER = 5

export type Sound = 'perfect' | 'good' | 'miss' | 'wrong' | 'over' | 'complete' | 'slow' | 'bonus' | 'whoosh' | 'mission'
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
  wrongKinds: Partial<Record<Kind | 'none', number>> = {}
  /** KOIs of planets hit this run, in order (may repeat). */
  found: string[] = []
  over: 'lost' | 'complete' | null = null
  events: SignalEvent[] = []
  popup: Popup | null = null
  lastTapAt = -9
  lastWrongAt = -9
  lastHit: Hit | null = null
  multiplierUpAt = -9
  readonly seed: number
  readonly teach: boolean
  readonly lookAhead: number
  readonly runSeconds = RUN_SECONDS
  readonly practiceSeconds: number
  readonly sector: Sector
  readonly label: string
  readonly missions: RunMission[]
  private missionDone = new Set<string>()
  // slow motion (real seconds)
  slowCharges: number
  slowLeft = 0
  slowCooldown = 0
  readonly slowSeconds: number

  private rng: Rng
  private hintRng: Rng
  private noise: (u: number) => number
  private noiseMul: number
  private aiHints: boolean
  private planets: Curve[]
  private roster: Curve[]
  private shareOf = new Map<Curve, number>()
  private deep: Curve[]
  private flat: Curve[]
  private nextStart = 1.9 // first planet reaches the line about 2.4 s after the start
  private made = 0
  private trapsInRow = 0
  private planetsInRow = 0
  private deafUntilU = -1
  private deafUntilT = -1
  private play: (s: Sound, d?: SoundDetail) => void

  constructor(curves: Curve[], cfg: RunConfig, onSound?: (s: Sound, d?: SoundDetail) => void) {
    this.seed = cfg.seed
    this.rng = makeRng(cfg.seed)
    this.hintRng = makeRng(cfg.seed ^ 0x9e3779b9) // separate stream: hints never change the curve
    this.noise = makeNoise(cfg.seed)
    this.teach = cfg.teach
    this.practiceSeconds = cfg.teach ? PRACTICE_SECONDS : 0
    this.sector = cfg.sector
    this.label = cfg.label ?? `SECTOR ${cfg.sector.id}`
    this.missions = cfg.missions ?? []
    this.lookAhead = cfg.lookAhead
    this.noiseMul = cfg.noiseMul * cfg.sector.noise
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
    for (const e of this.events) {
      if (e.kind === 'planet' && !e.crossed && this.pos > e.center - DURATION_U / 2) { e.crossed = true; this.play('whoosh') }
      if (e.kind === 'planet' && !e.resolved && this.pos > e.center + (GOOD + 0.05) * this.speed) {
        e.resolved = 'missed'
        this.planetsSeen++
        if (e.hint) e.hint.judged = true
        this.say('MISSED', 'info', this.multiplier > 1 ? 'combo lost' : undefined)
        if (this.combo > 0) this.play('miss')
        this.combo = 0
      }
      // A trap the AI called a planet, left alone by the player: they outsmarted the AI.
      if (e.kind !== 'planet' && e.hint && !e.hint.judged && this.pos > e.center + e.reach) {
        e.hint.judged = true
        if (e.hint.planet && !e.resolved) this.outsmart()
      }
    }
    while (this.events.length && this.events[0].center + this.events[0].half < this.pos - 2) this.events.shift()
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
      const pts = (perfect ? 100 : 50) * this.multiplier
      this.score += pts
      this.say(perfect ? 'PERFECT' : 'GOOD', 'good', `+${pts}`)
      this.play(perfect ? 'perfect' : 'good', this.combo)
      this.deafUntilU = planet.center + GOOD * this.speed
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

    if (planet && Math.abs(off) <= NEAR) {
      planet.resolved = 'missed'
      if (planet.hint) planet.hint.judged = true
      this.planetsSeen++
      this.combo = 0
      this.say(off < 0 ? 'TOO EARLY' : 'TOO LATE', 'info', 'tap when the dip is on the line')
      this.play('miss')
      this.deafUntilU = planet.center + GOOD * this.speed // a corrective second tap must not cost a life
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
    while (this.nextStart < this.pos + this.lookAhead + 2) {
      const kind = this.pickKind()
      const e = makeEvent(kind, this.nextStart, this.rng, this.pickCurve(kind))
      // Hints only for real Kepler curves, worded from the CNN's real score for that curve.
      if (this.aiHints && e.curve && this.made > 1 && this.hintRng() < AI_HINT_CHANCE) {
        e.hint = { planet: e.curve.aiScore >= AI_THRESHOLD, score: e.curve.aiScore, judged: false }
      }
      this.events.push(e)
      const gap = this.teach && this.made < INTRO.length ? 0.75 : 0.35 + this.rng() * (1 - 0.5 * this.difficulty)
      this.nextStart = e.center + e.half + gap
      this.made++
    }
  }

  private pickKind(): Kind {
    if (this.teach && this.made < INTRO.length) return INTRO[this.made]
    let kind: Kind = 'planet'
    if (this.made > 1 && this.trapsInRow < 2 && (this.planetsInRow >= 4 || this.rng() < this.sector.trapRate)) {
      const r = this.rng()
      kind = r < 0.32 ? 'eclipse' : r < 0.54 ? 'spot' : r < 0.74 ? 'spike' : r < 0.9 ? 'flare' : 'flat'
    }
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
