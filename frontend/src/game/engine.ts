// TRANSIT game rules. No React, no DOM, no network: call update(dt) every frame and tap() on input.
import { makeRng, type Rng } from './rng'
import { makeEvent, makeNoise, type Curve, type Kind, type SignalEvent } from './signal'

// ---- tuning knobs ----
export const LOOK_AHEAD = 2 // u visible right of the scan line = seconds of warning at starting speed
export const RUN_SECONDS = 120
export const SAFE_SECONDS = 20 // no lives can be lost before this
export const MAX_SPEED = 1.8
export const LIVES = 3
export const PERFECT = 0.08 // seconds either side of the dip centre
export const GOOD = 0.2
const NEAR = 0.38 // outside GOOD but this close = "too early / too late": breaks combo, costs no life
const HITS_PER_MULTIPLIER = 4
const MAX_MULTIPLIER = 5

export type Sound = 'perfect' | 'good' | 'miss' | 'wrong' | 'over' | 'complete'
export interface Popup { text: string; sub?: string; tone: 'good' | 'bad' | 'info'; at: number }

const WRONG_TEXT: Record<Exclude<Kind, 'planet'>, [string, string]> = {
  eclipse: ['TOO DEEP', 'two stars eclipsing'],
  spot: ['STARSPOT', 'too slow and wide'],
  spike: ['GLITCH', 'too thin'],
  flare: ['FLARE', 'planets only dim a star'],
  flat: ['JUST NOISE', 'no clear dip there'],
}

// Order of events in the very first run, so each trap is introduced once while nothing can go wrong.
const INTRO: Kind[] = ['planet', 'planet', 'planet', 'eclipse', 'planet', 'spot', 'planet', 'spike', 'planet', 'flare']

export const speedAt = (t: number) =>
  1 + (MAX_SPEED - 1) * Math.min(1, Math.max(0, (t - SAFE_SECONDS) / (RUN_SECONDS - SAFE_SECONDS)))

export class Engine {
  t = 0
  pos = 0
  lives = LIVES
  score = 0
  combo = 0
  bestCombo = 0
  hits = 0
  perfects = 0
  planetsSeen = 0
  over: 'lost' | 'complete' | null = null
  events: SignalEvent[] = []
  popup: Popup | null = null
  lastTapAt = -9
  lastWrongAt = -9
  readonly teach: boolean

  private rng: Rng
  private noise: (u: number) => number
  private planets: Curve[]
  private deep: Curve[]
  private flat: Curve[]
  private nextStart = 1.9 // first planet reaches the line about 2.4 s after the start
  private made = 0
  private trapsInRow = 0
  private planetsInRow = 0
  private deafUntilU = -1
  private deafUntilT = -1
  private play: (s: Sound) => void

  constructor(curves: Curve[], opts: { seed: number; teach: boolean; onSound?: (s: Sound) => void }) {
    this.rng = makeRng(opts.seed)
    this.noise = makeNoise(opts.seed)
    this.teach = opts.teach
    this.play = opts.onSound ?? (() => {})
    const of = (type: Curve['type']) => curves.filter((c) => c.type === type && c.playable)
    this.planets = of('planet').sort((a, b) => b.snr - a.snr) // clearest first
    this.deep = of('deep')
    this.flat = of('flat')
    this.fill()
  }

  get speed() { return speedAt(this.t) }
  get safe() { return this.t < SAFE_SECONDS }
  get multiplier() { return Math.min(MAX_MULTIPLIER, 1 + Math.floor(this.combo / HITS_PER_MULTIPLIER)) }

  /** Curve height at world position u. */
  valueAt(u: number): number {
    let v = this.noise(u) * (0.014 + 0.026 * Math.min(1, Math.max(0, u) / 160))
    for (const e of this.events) {
      const x = u - e.center
      if (x > -e.half && x < e.half) v += e.depthAt(x)
    }
    return v
  }

  update(dt: number) {
    if (this.over) return
    this.t += dt
    this.pos += dt * this.speed
    for (const e of this.events) {
      if (e.kind === 'planet' && !e.resolved && this.pos > e.center + (GOOD + 0.05) * this.speed) {
        e.resolved = 'missed'
        this.planetsSeen++
        this.say('MISSED', 'info', this.multiplier > 1 ? 'combo lost' : undefined)
        if (this.combo > 0) this.play('miss')
        this.combo = 0
      }
    }
    while (this.events.length && this.events[0].center + this.events[0].half < this.pos - 2) this.events.shift()
    this.fill()
    if (this.t >= RUN_SECONDS) { this.over = 'complete'; this.play('complete') }
  }

  /** `lag`: seconds between the last update and the real moment of the tap (from the input event's timestamp). */
  tap(lag = 0) {
    if (this.over) return
    const u = this.pos + lag * this.speed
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
      const pts = (perfect ? 100 : 50) * this.multiplier
      this.score += pts
      this.say(perfect ? 'PERFECT' : 'GOOD', 'good', `+${pts}`)
      this.play(perfect ? 'perfect' : 'good')
      this.deafUntilU = planet.center + GOOD * this.speed
      return
    }

    const trap = this.events.find((e) => e.kind !== 'planet' && Math.abs(u - e.center) <= e.reach)
    if (trap) {
      trap.resolved = 'wrong'
      const [text, sub] = WRONG_TEXT[trap.kind as Exclude<Kind, 'planet'>]
      this.wrong(text, sub)
      this.deafUntilU = Math.max(this.deafUntilU, trap.center)
      return
    }

    if (planet && Math.abs(off) <= NEAR) {
      planet.resolved = 'missed'
      this.planetsSeen++
      this.combo = 0
      this.say(off < 0 ? 'TOO EARLY' : 'TOO LATE', 'info', 'tap when the dip is on the line')
      this.play('miss')
      this.deafUntilU = planet.center + GOOD * this.speed // a corrective second tap must not cost a life
      return
    }
    this.wrong('NOTHING THERE', 'wait for a dip')
  }

  private wrong(text: string, sub: string) {
    this.combo = 0
    this.lastWrongAt = this.t
    this.deafUntilT = this.t + 0.5
    if (this.safe) {
      this.say(text, 'bad', `${sub} (practice: no life lost)`)
      this.play('wrong')
      return
    }
    this.lives--
    this.say(text, 'bad', sub)
    if (this.lives <= 0) { this.over = 'lost'; this.play('over') } else this.play('wrong')
  }

  private say(text: string, tone: Popup['tone'], sub?: string) {
    this.popup = { text, sub, tone, at: this.t }
  }

  // ---- curve generation ----
  private get difficulty() { return Math.min(1, this.nextStart / 160) }

  private fill() {
    while (this.nextStart < this.pos + LOOK_AHEAD + 2) {
      const kind = this.pickKind()
      const e = makeEvent(kind, this.nextStart, this.rng, this.pickCurve(kind))
      this.events.push(e)
      const gap = this.teach && this.made < INTRO.length ? 0.75 : 0.35 + this.rng() * (1 - 0.5 * this.difficulty)
      this.nextStart = e.center + e.half + gap
      this.made++
    }
  }

  private pickKind(): Kind {
    if (this.teach && this.made < INTRO.length) return INTRO[this.made]
    let kind: Kind = 'planet'
    if (this.made > 1 && this.trapsInRow < 2 && (this.planetsInRow >= 4 || this.rng() > 0.55)) {
      const r = this.rng()
      kind = r < 0.32 ? 'eclipse' : r < 0.54 ? 'spot' : r < 0.74 ? 'spike' : r < 0.9 ? 'flare' : 'flat'
    }
    this.trapsInRow = kind === 'planet' ? 0 : this.trapsInRow + 1
    this.planetsInRow = kind === 'planet' ? this.planetsInRow + 1 : 0
    return kind
  }

  private pickCurve(kind: Kind): Curve | undefined {
    const one = (list: Curve[], share = 1) => list[Math.floor(this.rng() * Math.max(1, Math.ceil(list.length * share)))]
    if (kind === 'planet') return one(this.planets, 0.35 + 0.65 * this.difficulty) // noisy planets only later
    if (kind === 'eclipse') return one(this.deep)
    if (kind === 'flat') return one(this.flat)
    return undefined
  }
}
