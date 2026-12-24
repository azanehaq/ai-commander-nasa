import { motion, useReducedMotion } from 'framer-motion'
import { Award, BookOpen, Clapperboard, Coins, Orbit, Rocket, Star, Wrench } from 'lucide-react'
import { useEffect, useState } from 'react'
import { sfx } from '../audio/sound'
import { CreditLine } from '../components/Credits'
import { Button, Panel } from '../components/kit'
import { CardFront } from '../components/PlanetCard'
import { Sparkle } from '../components/Sparkle'
import { BY_KOI, PLANETS } from '../game/album'
import type { RunReport } from '../game/progress'
import { rankFor } from '../game/save'
import { RANKS } from '../game/tuning'

const STAR_LABELS = ['Survived', 'Accuracy 80%+', 'Combo 10+']
const STAR_DELAY = 0.45 // seconds between stars
const COUNT_START = 1.5 // coin count starts after the stars

/** Counts from 0 to `target` with a tick sound; instant with reduced motion. */
function useCountUp(target: number, delay: number, reduce: boolean) {
  const [n, setN] = useState(reduce ? target : 0)
  useEffect(() => {
    if (reduce || target <= 0) { setN(target); return }
    const dur = Math.min(1600, 400 + target * 8)
    let raf = 0, lastTick = 0
    const t0 = performance.now() + delay * 1000
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - t0) / dur))
      setN(Math.round(target * (1 - (1 - k) * (1 - k))))
      if (k > 0 && now - lastTick > 55 && k < 1) { lastTick = now; sfx.tick() }
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [target, delay, reduce])
  return n
}

export function RunResults({ report, coins, onDouble, onUpgrade, onAgain }: {
  report: RunReport; coins: number; onUpgrade: () => void; onAgain: () => void
  /** Rewarded ad that doubles the coins; missing when no ad can be offered. Resolves true if the coins were paid. */
  onDouble?: () => Promise<boolean>
}) {
  const [double, setDouble] = useState<'offer' | 'wait' | 'paid' | 'none'>('offer')
  const watch = async () => {
    setDouble('wait')
    const paid = await onDouble!()
    setDouble(paid ? 'paid' : 'none')
    if (paid) sfx.sparkle()
  }
  const { stats, reward } = report
  const reduce = !!useReducedMotion()
  const shown = useCountUp(reward.coins, COUNT_START, reduce)
  // One sound per earned star, in step with their animation
  useEffect(() => {
    const timers = reward.starsWhy.map((got, i) => got ? setTimeout(() => sfx.select(), (0.3 + i * STAR_DELAY) * 1000) : 0)
    return () => timers.forEach((t) => t && clearTimeout(t))
  }, [reward])
  const before = rankFor(report.careerBefore)
  const rank = rankFor(report.careerAfter)
  const promoted = rank.index > before.index
  const known = [...new Set(stats.found)].filter((k) => BY_KOI.has(k) && !report.newCards.includes(k))
  const cardsAt = COUNT_START + 0.4
  const celebrate = !!(report.milestone || report.rankUp)
  useEffect(() => {
    const timers = report.newCards.map((_, i) => setTimeout(() => sfx.flip(), (cardsAt + i * 0.25) * 1000))
    if (celebrate) timers.push(setTimeout(() => sfx.fanfare(), (cardsAt + report.newCards.length * 0.25 + 0.3) * 1000))
    return () => timers.forEach(clearTimeout)
  }, [report, cardsAt, celebrate])
  const practice = report.mode === 'practice'
  const floor = RANKS[rank.index].min
  const toNext = rank.next ? Math.min(1, (report.careerAfter - floor) / (rank.next.min - floor)) : 1

  return (
    <main className="safe-x mx-auto w-full max-w-xl pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
      <div className="text-center">
        <div className="hud-label">{report.mode === 'normal' ? `Sector ${report.sector}` : report.mode === 'daily' ? `Daily Star · streak ${report.streak}` : 'Daily Star practice · no rewards'}</div>
        <h1 className="font-display text-2xl font-black text-white">{stats.survived ? 'RUN COMPLETE' : 'OUT OF BATTERY'}</h1>
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mt-1 font-display text-6xl font-black text-white glow-text tabular-nums">
          {stats.score.toLocaleString()}
        </motion.div>
        {report.isBest && <div className="mt-1 font-display text-sm font-bold text-amber-300">NEW SECTOR BEST!</div>}
        <div className="mt-3 flex justify-center gap-3">
          {reward.starsWhy.map((got, i) => (
            <motion.div key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + i * STAR_DELAY, type: 'spring', stiffness: 260, damping: 12 }} className="flex w-24 flex-col items-center">
              <Star className={`h-10 w-10 ${got ? 'fill-amber-300 text-amber-300' : 'text-slate-600'}`} aria-hidden />
              <span className={`text-[11px] ${got ? 'text-amber-100' : 'text-slate-500'}`}>{STAR_LABELS[i]}</span>
            </motion.div>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-400">
          {stats.hits} of {stats.planetsSeen} planets · {Math.round(stats.accuracy * 100)}% accuracy · best combo {stats.bestCombo}
          {stats.outsmarted > 0 && ` · beat the AI ${stats.outsmarted}x`}
        </p>
      </div>

      {celebrate && (
        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: reduce ? 0 : cardsAt + report.newCards.length * 0.25 + 0.3, type: 'spring' }}
          className="relative mt-4 rounded-2xl border border-amber-300/50 bg-gradient-to-r from-amber-400/20 to-fuchsia-500/20 p-3 text-center" role="status">
          <Sparkle burst={1} />
          {report.rankUp && <div className="flex items-center justify-center gap-2 font-display text-lg font-black text-amber-200"><Award className="h-5 w-5" />PROMOTED: {report.rankUp.toUpperCase()}!</div>}
          {report.milestone && <div className="flex items-center justify-center gap-2 font-display text-base font-bold text-emerald-200"><BookOpen className="h-5 w-5" />Album {Math.round(report.milestone * 100)}% complete!</div>}
          <div className="text-xs text-amber-100/80">Bonus coins added below.</div>
        </motion.div>
      )}

      {!practice && <Panel className="mt-4 p-4">
        <div className="flex items-center justify-between">
          <span className="hud-label">Coins earned</span>
          <span className="flex items-center gap-1.5 font-display text-xl font-black text-amber-200"><Coins className="h-5 w-5" /><span className="tabular-nums">+{double === 'paid' ? reward.coins * 2 : shown}</span></span>
        </div>
        <ul className="mt-2 space-y-0.5 text-sm">
          {reward.lines.map((l) => (
            <li key={l.label} className="flex justify-between text-slate-300"><span>{l.label}</span><span className={`tabular-nums ${l.coins < 0 ? 'text-rose-300' : ''}`}>{l.coins > 0 ? '+' : ''}{l.coins}</span></li>
          ))}
          {double === 'paid' && <li className="flex justify-between font-bold text-amber-200"><span>Doubled!</span><span className="tabular-nums">+{reward.coins}</span></li>}
        </ul>
        {onDouble && (double === 'offer' || double === 'wait') && (
          <Button variant="ghost" className="mt-3 w-full" disabled={double === 'wait'} onClick={() => void watch()}>
            <Clapperboard className="h-5 w-5" /> DOUBLE COINS · WATCH AD
          </Button>
        )}
        {double === 'none' && <p className="mt-3 text-center text-xs text-slate-400" role="status">No ad available right now.</p>}
        <div className="mt-2 border-t border-white/10 pt-2 text-right text-xs text-slate-400">Total: {coins} coins</div>
      </Panel>}

      {report.newCards.length > 0 && (
        <Panel className="mt-3 p-4">
          <div className="hud-label mb-2">New album cards ({report.newCards.length}) · album {report.albumOwned}/{PLANETS.length}</div>
          <ul className="flex flex-wrap justify-center gap-2">
            {report.newCards.map((k, i) => (
              <motion.li key={k} className="aspect-[3/4] w-[31%] max-w-[120px] [perspective:800px]"
                initial={reduce ? false : { rotateY: 180, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }}
                transition={{ delay: cardsAt + i * 0.25, duration: 0.5 }}>
                <CardFront p={BY_KOI.get(k)!} isNew />
              </motion.li>
            ))}
          </ul>
        </Panel>
      )}

      {known.length > 0 && (
        <Panel className="mt-3 p-4">
          <div className="hud-label mb-1.5">Known planets seen again ({known.length})</div>
          <ul className="flex flex-wrap gap-1.5">
            {known.map((k, i) => (
              <motion.li key={k} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: reduce ? 0 : COUNT_START + 0.3 + i * 0.06 }}
                className="flex items-center gap-1 rounded-full border border-emerald-300/30 bg-emerald-400/10 px-2.5 py-1 text-xs font-semibold text-emerald-100">
                <Orbit className="h-3.5 w-3.5 text-emerald-300" />{BY_KOI.get(k)!.name}<span className="text-[11px] font-normal uppercase tracking-wider text-emerald-300/80">found</span>
              </motion.li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel className="mt-3 p-4">
        <div className="flex items-baseline justify-between">
          <span className="hud-label">Rank</span>
          <span className={`font-display text-base font-bold ${promoted ? 'text-amber-300' : 'text-white'}`}>{promoted ? `PROMOTED: ${rank.name}!` : rank.name}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
          <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500" style={{ width: `${Math.round(toNext * 100)}%` }} />
        </div>
        <div className="mt-1 text-xs text-slate-400">
          {report.careerAfter.toLocaleString()} career pts{rank.next ? ` · ${(rank.next.min - report.careerAfter).toLocaleString()} to ${rank.next.name}` : ' · top rank'}
        </div>
      </Panel>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button variant="amber" className={`!py-4 ${report.firstRun ? 'next-action' : ''}`} onClick={onUpgrade}><Wrench className="h-5 w-5" /> UPGRADE</Button>
        <Button className="!py-4" onClick={onAgain}><Rocket className="h-5 w-5" /> {report.mode === 'normal' ? 'LAUNCH AGAIN' : 'PRACTICE'}</Button>
      </div>

      <CreditLine className="mt-5" />
    </main>
  )
}
