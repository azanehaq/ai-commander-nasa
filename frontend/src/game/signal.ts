// Turns events (real Kepler dips + simulated effects) into one continuous brightness curve.
// Horizontal unit "u": 1 u passes the scan line in 1 second at starting speed.
// Vertical unit: 0 = normal brightness, +1 = deepest dip drawn, negative = brighter.
import { makeRng, type Rng } from './rng'

export interface Curve {
  koi: string
  type: 'planet' | 'deep' | 'flat'
  playable: boolean
  snr: number
  depth: number
  h: number
  center: number
  scale: number
  signal: number[]
  /** Precomputed output of the project's Kepler CNN for this curve (0..1). */
  aiScore: number
  name: string | null
}

export type Kind = 'planet' | 'eclipse' | 'spot' | 'spike' | 'flare' | 'flat'

type Body = {
  /** Half of the curve section this event occupies; events never overlap. */
  half: number
  /** Drawn depth at `x` u from the centre. */
  depthAt: (x: number) => number
}

export interface SignalEvent extends Body {
  kind: Kind
  center: number
  /** A tap this close to the centre of a trap counts as tapping that trap. */
  reach: number
  resolved: 'hit' | 'missed' | 'wrong' | null
  /** The real Kepler curve behind this event (planets, eclipses, flat noise); simulated effects have none. */
  curve?: Curve
  /** AI Scientist hint shown before this event, from the curve's real aiScore. */
  hint?: { planet: boolean; score: number; judged: boolean }
  /** The crossing sound has played (planets only). */
  crossed?: boolean
  /** Periodic planet track (0 = primary cyan, 1 = secondary amber). Undefined for non-periodic events. */
  trackId?: 0 | 1
  /** Sequential transit index on this track (0, 1, 2...). */
  trackIndex?: number
  /** True when this planet's center lies inside a scheduled data gap. */
  inGap?: boolean
}

export interface DataGap {
  start: number
  end: number
  /** The predictable periodic planet center inside this gap. */
  center: number
}

export interface RhythmTrack {
  id: 0 | 1
  curve: Curve
  period: number
  firstCenter: number
  color: string
}

/** Planets stay above this line, eclipsing binaries cross it. Matches RED_LINE_H in tools/export_curves.py. */
export const RED_LINE = 0.72

const PTS_PER_DURATION = 128 / 6
export const DURATION_U = 0.45 // one transit duration on screen, in u

function realDip(c: Curve, halfDur: number): Body {
  const flat = c.type === 'flat'
  // signal/999*scale = ppt. Planets and eclipses are scaled so their depth is drawn at height h.
  const unit = flat ? c.h / 999 : (c.scale / 999) * (c.h / c.depth)
  const half = halfDur * DURATION_U
  return {
    half,
    depthAt: (x) => {
      const i = (flat ? 63.5 : c.center) + (x / DURATION_U) * PTS_PER_DURATION
      const i0 = Math.floor(i)
      if (i0 < 0 || i0 >= 127) return 0
      const v = c.signal[i0] + (c.signal[i0 + 1] - c.signal[i0]) * (i - i0)
      const fade = Math.min(1, (half - Math.abs(x)) / (half * 0.2)) // blend the crop edges into the baseline
      return -v * unit * Math.max(0, fade)
    },
  }
}

// ---- simulated effects ----
function spot(rng: Rng): Body { // slow, wide wave
  const half = 0.95 + rng() * 0.25
  const h = 0.3 + rng() * 0.14
  return { half, depthAt: (x) => (Math.abs(x) < half ? (h * (1 + Math.cos((Math.PI * x) / half))) / 2 : 0) }
}

function spike(rng: Rng): Body { // one thin jagged glitch
  const h = 0.42 + rng() * 0.2
  const tooth = (x: number) => Math.max(0, 1 - Math.abs(x) / 0.032) * h
  return { half: 0.3, depthAt: (x) => tooth(x) - 0.4 * tooth(x - 0.06) + 0.3 * tooth(x + 0.065) }
}

function flare(rng: Rng): Body { // jumps up fast, fades slowly
  const h = 0.38 + rng() * 0.14
  return {
    half: 0.6,
    depthAt: (x) => {
      const t = x + 0.1
      if (t < 0) return 0
      return -h * (t < 0.05 ? t / 0.05 : Math.exp(-(t - 0.05) / 0.14))
    },
  }
}

/** Half width (u) of the curve section each kind can take at most; the engine uses it to fit events between transits. */
export const HALF: Record<Kind, number> = { planet: 1.1 * DURATION_U, eclipse: 1.1 * DURATION_U, flat: 1.8 * DURATION_U, spot: 1.2, spike: 0.3, flare: 0.6 }

export function makeEvent(kind: Kind, start: number, rng: Rng, curve?: Curve): SignalEvent {
  let body: Body
  let reach = 0.35
  switch (kind) {
    case 'planet':
    case 'eclipse': body = realDip(curve!, 1.1); break
    case 'flat': body = realDip(curve!, 1.8); reach = body.half; break
    case 'spot': body = spot(rng); reach = body.half * 0.8; break
    case 'spike': body = spike(rng); break
    case 'flare': body = flare(rng); reach = 0.4; break
  }
  return { kind, center: start + body.half, reach, resolved: null, curve, ...body }
}

/** Simulated measurement noise: fixed for a given seed, so the curve never flickers while scrolling. */
export function makeNoise(seed: number): (u: number) => number {
  const N = 4096
  const rng = makeRng(seed ^ 0x5f3759df)
  const table = Float32Array.from({ length: N }, () => rng() + rng() - 1)
  return (u) => {
    const p = u * 55
    const i = Math.floor(p)
    const a = table[((i % N) + N) % N]
    const b = table[(((i + 1) % N) + N) % N]
    return a + (b - a) * (p - i)
  }
}
