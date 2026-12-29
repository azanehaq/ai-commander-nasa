// Original synthesized sound effects via the Web Audio API (no audio files).
let ctx: AudioContext | null = null
let master: GainNode | null = null // every sound goes through here, so muting also cuts sounds already playing
let noiseBuf: AudioBuffer | null = null
let enabled = true
const mutes = new Set<string>()

export function setSoundEnabled(on: boolean) {
  enabled = on
  applyMute()
}

/** Mutes all sound for a reason other than the player's own setting (an ad, the platform's mute button). */
export function setMuted(reason: 'ad' | 'platform', on: boolean) {
  if (on) mutes.add(reason)
  else mutes.delete(reason)
  applyMute()
}

const audible = () => enabled && mutes.size === 0
function applyMute() {
  if (master) master.gain.value = audible() ? 1 : 0
}

/** One second-long looped noise buffer shared by all noise sounds (building one per sound cost whole frames). */
function noiseSource(a: AudioContext) {
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate, a.sampleRate)
    const data = noiseBuf.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  const src = a.createBufferSource()
  src.buffer = noiseBuf
  src.loop = true
  return src
}

function ac(): AudioContext | null {
  // Before the first tap browsers block audio anyway, and complain in the console if a context is made
  if (!audible() || (!ctx && navigator.userActivation && !navigator.userActivation.hasBeenActive)) return null
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    if (!master) { master = ctx.createGain(); master.connect(ctx.destination); noiseSource(ctx) } // builds the noise now, not mid-run
    if (ctx.state !== 'running') void ctx.resume() // 'suspended', or 'interrupted' on iOS after a call or app switch
    return ctx
  } catch {
    return null
  }
}

/** Call from a tap or key press: browsers keep audio suspended until then. */
export function unlockAudio() {
  ac()
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.08, delay = 0, slideTo?: number) {
  const a = ac()
  if (!a) return
  const t = a.currentTime + delay
  const o = a.createOscillator()
  const g = a.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(master!)
  o.start(t)
  o.stop(t + dur + 0.02)
}

function noise(dur: number, vol = 0.12, cutoff = 600) {
  const a = ac()
  if (!a) return
  const src = noiseSource(a)
  const f = a.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.value = cutoff
  const g = a.createGain()
  g.gain.setValueAtTime(vol, a.currentTime)
  g.gain.linearRampToValueAtTime(0, a.currentTime + dur)
  src.connect(f).connect(g).connect(master!)
  src.start()
  src.stop(a.currentTime + dur)
}

/** Band-passed noise sweep: a soft "whoosh". */
function sweep(dur: number, vol: number, from: number, to: number) {
  const a = ac()
  if (!a) return
  const src = noiseSource(a)
  const f = a.createBiquadFilter()
  f.type = 'bandpass'
  f.Q.value = 1.4
  f.frequency.setValueAtTime(from, a.currentTime)
  f.frequency.exponentialRampToValueAtTime(to, a.currentTime + dur)
  const g = a.createGain()
  g.gain.setValueAtTime(0.0001, a.currentTime)
  g.gain.exponentialRampToValueAtTime(vol, a.currentTime + dur * 0.45)
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur)
  src.connect(f).connect(g).connect(master!)
  src.start()
  src.stop(a.currentTime + dur)
}

const semis = (n: number) => Math.pow(2, n / 12)

const COOLDOWN_MS = 45
/** The same sound never stacks on itself: a repeat within the cooldown is dropped. */
function withCooldown<T extends object>(sounds: T): T {
  const last = new Map<string, number>()
  return Object.fromEntries(Object.entries(sounds).map(([name, play]) => [name, (...args: unknown[]) => {
    const now = performance.now()
    if (now - (last.get(name) ?? -Infinity) < COOLDOWN_MS) return
    last.set(name, now)
    play(...args)
  }])) as T
}

export const sfx = withCooldown({
  /** Planet hit: pitch climbs one semitone per hit in a row (capped), a sparkle on top for PERFECT. */
  hit: (combo: number, perfect: boolean) => {
    const f = 523 * semis(Math.min(14, Math.max(0, combo - 1)))
    tone(f, 0.09, 'sine', 0.07)
    tone(f * 1.5, 0.12, 'triangle', 0.04, 0.04)
    if (perfect) tone(f * 2, 0.16, 'sine', 0.035, 0.08)
  },
  whoosh: () => sweep(0.45, 0.035, 320, 1400),
  /** Wrong tap, one sound per trap type. */
  trap: (kind: string) => {
    switch (kind) {
      case 'eclipse': tone(150, 0.28, 'square', 0.04, 0, 90); tone(156, 0.28, 'square', 0.03, 0, 94); break // deep two-tone "bwong"
      case 'spot': tone(120, 0.22, 'triangle', 0.09, 0, 80); break // muffled thud
      case 'spike': [0, 0.05, 0.1].forEach((d) => tone(900 + d * 2000, 0.035, 'square', 0.035, d)); break // digital stutter
      case 'flare': tone(1400, 0.3, 'sawtooth', 0.03, 0, 260); break // bright zap falling
      default: tone(190, 0.22, 'sawtooth', 0.035, 0, 150) // dull buzz
    }
  },
  /** Coin counter tick. */
  tick: () => tone(1500, 0.03, 'square', 0.018),
  /** Celebration: rising arpeggio (album milestone, rank-up). */
  fanfare: () => [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.22, 'triangle', 0.06, i * 0.09)),
  /** Card flip. */
  flip: () => { tone(660, 0.05, 'triangle', 0.05); tone(990, 0.08, 'sine', 0.04, 0.05) },
  /** Purchase sparkle. */
  sparkle: () => [1046, 1318, 1568, 2093].forEach((f, i) => tone(f, 0.14, 'sine', 0.045, i * 0.05)),
  click: () => tone(660, 0.06, 'triangle', 0.05),
  select: () => { tone(520, 0.07, 'sine', 0.06); tone(880, 0.09, 'sine', 0.05, 0.05) },
  error: () => { tone(220, 0.15, 'square', 0.04); tone(165, 0.2, 'square', 0.04, 0.12) },
  beep: () => tone(980, 0.12, 'sine', 0.07),
  go: () => tone(1320, 0.4, 'sine', 0.08),
  launch: () => { noise(2.8, 0.18, 400); tone(80, 2.5, 'sawtooth', 0.03, 0, 40) },
  deploy: () => tone(400, 0.25, 'triangle', 0.05, 0, 900),
  scan: () => tone(300, 0.5, 'sine', 0.04, 0, 1200),
  /** Soft chime when a run mission completes. */
  mission: () => { tone(659, 0.09, 'sine', 0.055); tone(988, 0.16, 'triangle', 0.045, 0.06) },
  /** Harmonic sparkle when predicting a hidden transit inside a data gap. */
  predict: () => [587, 880, 1175].forEach((f, i) => tone(f, 0.18, 'sine', 0.05, i * 0.04)),
  /** A new star opens on the map. */
  unlock: () => { tone(784, 0.12, 'sine', 0.05); tone(1175, 0.3, 'triangle', 0.05, 0.1) },
  /** Boss intro: a low swell with a warning horn on top. */
  boss: () => { tone(55, 1.4, 'sawtooth', 0.05, 0, 110); tone(220, 0.5, 'triangle', 0.06, 0.5); tone(233, 0.7, 'triangle', 0.06, 0.95) },
  /** Achievement notice: short, so several in a row stay pleasant. */
  achievement: () => [659, 831, 988].forEach((f, i) => tone(f, 0.16, 'triangle', 0.045, i * 0.07)),
  /** Daily chest: a creak, then a shower of notes. */
  chest: () => { tone(180, 0.25, 'sawtooth', 0.03, 0, 320); [784, 988, 1175, 1568, 1976].forEach((f, i) => tone(f, 0.2, 'sine', 0.05, 0.22 + i * 0.06)) },
  success: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.06, i * 0.09)),
  failure: () => [392, 330, 262].forEach((f, i) => tone(f, 0.25, 'triangle', 0.06, i * 0.12)),
})
