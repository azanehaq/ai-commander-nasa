import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CheckCircle2, FastForward, Loader2, ShieldAlert, Target } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { sfx, unlockAudio } from '../audio/sound'
import { Panel } from '../components/kit'
import { Rocket } from '../components/RocketArt'
import { ShipPreview } from '../components/ShipPreview'
import { NODE_BY_ID } from '../game/campaign'
import type { RunMission } from '../game/missions'
import type { Loadout } from '../game/parts'
import { makeRng } from '../game/rng'
import type { LaunchMod } from '../game/run'
import { MOD_ICON } from './StarMap'
import { LAUNCH_EVENT_CHANCE, LAUNCH_EVENT_WINDOW, NODE_MODS, SHIELD_BONUS_COINS } from '../game/tuning'

// Phases of the old seeded launch simulation, shortened. About 6.5 s in total.
const PHASES = ['Liftoff!', 'Reaching orbit…', 'Opening the telescope…', 'Unfolding solar panels…', 'Calling home…', 'Ready to observe!']
const COUNT_MS = 600
const STEP_MS = 800
// Exhaust particles: fixed spread per index so renders are stable.
const SMOKE = Array.from({ length: 16 }, (_, i) => ({ x: ((i * 37) % 23) - 11, d: 0.45 + ((i * 13) % 7) * 0.05, delay: (i % 8) * 0.06, s: 0.6 + ((i * 7) % 5) * 0.15 }))

const EVENTS = {
  storm: { title: 'Solar storm!', action: 'TAP TO SHIELD', win: 'Shielded! +1 life this run', lose: 'Storm hit: -10% coins this run' },
  debris: { title: 'Space debris!', action: 'TAP TO DODGE', win: `Dodged! +${SHIELD_BONUS_COINS} coins`, lose: 'Debris hit: -1 slow-mo charge' },
} as const

export function LaunchSeq({ loadout, paint, seed, allowEvent, short, missions, node, onDone }: {
  loadout: Loadout; paint: string; seed: number; allowEvent: boolean
  short: boolean // countdown and liftoff only: new players must be in the game quickly (CrazyGames requirement)
  missions?: RunMission[]
  node?: string // star map id, to introduce the star
  onDone: (mod: LaunchMod) => void
}) {
  const reduce = useReducedMotion()
  // Seeded: same run seed = same launch event at the same phase.
  const plan = useMemo(() => {
    const rng = makeRng(seed ^ 0x1a2b3c)
    if (!allowEvent || rng() >= LAUNCH_EVENT_CHANCE) return null
    return { kind: rng() < 0.5 ? 'storm' as const : 'debris' as const, at: 1 + Math.floor(rng() * 3) }
  }, [seed, allowEvent])
  const [count, setCount] = useState(3)
  const [step, setStep] = useState(-1) // -1 countdown, then phase index
  const [event, setEvent] = useState<'live' | 'won' | 'lost' | null>(null)
  const mod = useRef<LaunchMod>(null)
  const finished = useRef(false)

  const finish = () => {
    if (finished.current) return
    finished.current = true
    onDone(mod.current)
  }

  useEffect(() => {
    if (step === -1) {
      if (count > 0) { sfx.beep(); const t = setTimeout(() => setCount((c) => c - 1), COUNT_MS); return () => clearTimeout(t) }
      sfx.launch(); setStep(0); return
    }
    if (plan && step === plan.at && event === null) { sfx.error(); setEvent('live'); return }
    if (event === 'live') {
      const t = setTimeout(() => { mod.current = { kind: plan!.kind, success: false }; sfx.failure(); setEvent('lost') }, LAUNCH_EVENT_WINDOW * 1000)
      return () => clearTimeout(t)
    }
    if (step < (short ? 0 : PHASES.length - 1)) { if (step > 0) sfx.deploy(); const t = setTimeout(() => setStep((s) => s + 1), STEP_MS); return () => clearTimeout(t) }
    if (!short) sfx.success()
    const t = setTimeout(finish, 900)
    return () => clearTimeout(t)
  }, [step, count, event]) // eslint-disable-line react-hooks/exhaustive-deps

  // One tap: answers the event when it is up, otherwise skips the launch.
  const onTap = () => {
    unlockAudio()
    if (event === 'live') { mod.current = { kind: plan!.kind, success: true }; sfx.select(); setEvent('won'); return }
    finish()
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); onTap() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const inSpace = step >= 2
  const star = node ? NODE_BY_ID.get(node) : undefined
  const StarIcon = star && MOD_ICON[star.mod]
  useEffect(() => { if (star?.boss) sfx.boss() }, [star])
  const ev = plan ? EVENTS[plan.kind] : null
  return (
    <main className="safe-x fixed inset-0 flex flex-col items-center justify-center gap-2.5 pb-[var(--safe-area-inset-bottom,env(safe-area-inset-bottom))] pt-[var(--safe-area-inset-top,env(safe-area-inset-top))]"
      onPointerDown={(e) => { if (e.isPrimary) onTap() }}>
      <motion.div className="w-full max-w-2xl" animate={step === 0 && !reduce ? { x: [0, -6, 6, -5, 5, -3, 3, 0], y: [0, 2, -2, 2, -1, 1, 0, 0] } : { x: 0, y: 0 }}
        transition={{ duration: 0.6 }}>
      {star && StarIcon && (
        <div className={`mb-2 flex items-center gap-2.5 rounded-xl border px-3 py-1.5 ${star.boss ? 'border-rose-400/60 bg-rose-500/20' : 'border-cyan-300/20 bg-space-900/80'}`}>
          <StarIcon className={`h-5 w-5 shrink-0 ${star.boss ? 'text-rose-300' : 'text-cyan-300'}`} />
          <div className="min-w-0 flex-1 truncate font-display text-sm font-bold text-white">{star.boss ? `BOSS: ${star.name}` : star.name}</div>
          <div className="hidden truncate text-xs text-slate-300 sm:block">{NODE_MODS[star.mod].hint}</div>
          <div className="shrink-0 text-xs font-semibold text-cyan-200">{NODE_MODS[star.mod].name}</div>
        </div>
      )}
      <Panel className="relative h-[min(400px,54svh)] w-full overflow-hidden select-none">
        <motion.div className="absolute inset-0" animate={{ background: inSpace ? 'linear-gradient(#03050d,#070b1a)' : 'linear-gradient(#0b1a3a,#1e3a8a 70%,#7c2d12)' }} transition={{ duration: 1.2 }} />
        <AnimatePresence mode="wait">
          {!inSpace ? (
            <motion.div key="rocket" className="absolute inset-x-0 bottom-0 flex flex-col items-center" exit={{ opacity: 0 }}>
              <motion.div animate={step >= 0 ? { y: -520 } : { y: 0 }} transition={{ duration: 1.8, ease: 'easeIn' }} className="flex origin-bottom scale-75 flex-col items-center sm:scale-100 [@media(max-height:500px)]:scale-[0.58]">
                <Rocket heavy={Math.min(2, loadout.rocket)} />
                {step >= 0 && (
                  <div className="relative -mt-3 flex justify-center">
                    <motion.div className="h-24 w-10 rounded-full bg-gradient-to-b from-amber-200 via-orange-500 to-transparent blur-[2px]"
                      animate={{ scaleY: [1, 1.3, 0.9, 1.2], opacity: [0.9, 1, 0.8, 1] }} transition={{ duration: 0.25, repeat: Infinity }} />
                    {!reduce && SMOKE.map((p, i) => (
                      <motion.span key={i} className={`absolute top-10 h-5 w-5 rounded-full ${i % 3 ? 'bg-slate-300/50' : 'bg-orange-300/70'}`}
                        initial={{ y: 0, x: 0, opacity: 0.9, scale: p.s * 0.5 }}
                        animate={{ y: 110, x: p.x * 5, opacity: 0, scale: p.s * 2.2 }}
                        transition={{ duration: p.d, delay: p.delay, repeat: Infinity, ease: 'easeOut' }} />
                    ))}
                  </div>
                )}
              </motion.div>
              <div className="h-6 w-full bg-slate-800" />
            </motion.div>
          ) : (
            <motion.div key="space" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0">
              <div className="absolute -bottom-[340px] left-1/2 h-[480px] w-[480px] max-w-none -translate-x-1/2 rounded-full bg-gradient-to-t from-blue-900 via-blue-600 to-cyan-300 opacity-80 shadow-[0_0_80px_rgba(56,189,248,0.6)]" />
              <motion.div className="absolute inset-x-0 top-10 [@media(max-height:500px)]:top-8" initial={{ scale: 0.6 }} animate={{ scale: 1, y: [0, -6, 0] }} transition={{ y: { duration: 4, repeat: Infinity }, scale: { duration: 0.8 } }}>
                <ShipPreview loadout={loadout} paint={paint} deployed={step >= 3} className="h-52 w-full sm:h-60 [@media(max-height:500px)]:h-32" />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
        {/* Countdown: beside the rocket, never on it. Solid from the first frame (a fade-in ate most of its 0.6 s). */}
        {step === -1 && (
          <div className="absolute left-1/4 top-[46%] z-10 -translate-x-1/2 -translate-y-1/2" aria-live="assertive">
            <motion.div key={count} initial={reduce ? false : { scale: 1.3 }} animate={{ scale: 1 }} transition={{ duration: 0.18, ease: 'easeOut' }}
              className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-amber-300 bg-space-950 font-display text-5xl font-black leading-none text-white sm:h-32 sm:w-32 sm:text-6xl">
              {count > 0 ? count : 'GO'}
            </motion.div>
          </div>
        )}

        <div className="absolute inset-x-3 top-3 z-10 flex justify-center" aria-live="polite">
          <span className="flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-sm font-semibold text-cyan-100 backdrop-blur">
            {step === -1 ? 'Countdown' : step >= PHASES.length - 1 ? <><CheckCircle2 className="h-4 w-4 text-emerald-400" />{PHASES[step]}</> : <><Loader2 className="h-4 w-4 animate-spin" />{PHASES[step]}</>}
          </span>
        </div>

        {/* Quick event */}
        <AnimatePresence>
          {ev && event && (
            <motion.div key={event} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-x-4 top-1/2 z-20 -translate-y-1/2 text-center">
              {event === 'live' ? (
                <div className="mx-auto max-w-sm rounded-2xl border-2 border-amber-300 bg-amber-500/25 p-4 backdrop-blur next-action">
                  <div className="flex items-center justify-center gap-2 font-display text-2xl font-black text-amber-100"><ShieldAlert className="h-7 w-7" />{ev.title}</div>
                  <div className="mt-2 font-display text-lg font-bold text-white">{ev.action}</div>
                  <motion.div className="mx-auto mt-3 h-1.5 rounded-full bg-amber-300" initial={{ width: '100%' }} animate={{ width: '0%' }} transition={{ duration: LAUNCH_EVENT_WINDOW, ease: 'linear' }} />
                </div>
              ) : (
                <div className={`mx-auto max-w-sm rounded-2xl p-3 font-display text-base font-bold backdrop-blur ${event === 'won' ? 'bg-emerald-500/25 text-emerald-100' : 'bg-rose-500/25 text-rose-100'}`}>
                  {event === 'won' ? ev.win : ev.lose}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </Panel>
      </motion.div>
      {missions && missions.length > 0 && (
        <div className="w-full max-w-2xl rounded-xl border border-cyan-300/20 bg-space-900/80 px-3 py-2 backdrop-blur" aria-label="Run missions">
          <div className="mb-1 flex items-center gap-1.5 font-display text-[11px] font-bold tracking-wider text-cyan-300">
            <Target className="h-3.5 w-3.5" /> RUN MISSIONS
          </div>
          <ul className="grid gap-1 sm:grid-cols-3">
            {missions.map((m) => (
              <li key={m.id} className="flex items-center gap-1.5 rounded-lg bg-space-800/70 px-2 py-1 text-xs text-slate-200">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" aria-hidden />
                <span className="truncate">{m.label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="flex items-center gap-1.5 text-sm text-slate-400">
        <FastForward className="h-4 w-4" />{event === 'live' ? 'Tap anywhere!' : 'Tap to skip'}
      </p>
    </main>
  )
}
