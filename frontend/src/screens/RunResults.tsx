import { motion, useReducedMotion } from 'framer-motion'
import { Award, BookOpen, CalendarRange, Crown, Map as MapIcon, CheckCircle2, Clapperboard, Coins, Orbit, Rocket, Sparkles, Star, Target, Wrench, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { sfx } from '../audio/sound'
import { Avatar, useCommander } from '../components/Commander'
import { CreditLine } from '../components/Credits'
import { Button, Panel } from '../components/kit'
import { LevelPanel, xpSeconds } from '../components/Level'
import { CardFront } from '../components/PlanetCard'
import { Sparkle } from '../components/Sparkle'
import { BY_KOI, PLANETS } from '../game/album'
import { chosenNode, NODE_BY_ID } from '../game/campaign'
import { computeNearMisses, computeNextGoal, type NextGoal } from '../game/nextGoal'
import type { RunReport } from '../game/progress'
import type { Save } from '../game/save'
import { NODE_CLEAR_SECONDS } from '../game/tuning'
import { weeklyEvent } from '../game/weekly'

const STAR_LABELS = ['Survived', 'Accuracy 80%+', 'Combo 10+']
const NODE_STAR_LABELS = [`Lasted ${NODE_CLEAR_SECONDS} s`, 'Survived, 2 missions or 80%', 'Survived, all missions']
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

export function RunResults({ report, save, onDouble, onUpgrade, onAgain, onGoal }: {
  report: RunReport; save: Save; onUpgrade: () => void; onAgain: () => void
  onGoal?: (goal: NextGoal) => void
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
  const me = useCommander(save)
  const reduce = !!useReducedMotion()
  const shown = useCountUp(reward.coins, COUNT_START, reduce)
  const nearMisses = computeNearMisses(report, save)
  const nextGoal = computeNextGoal(report, save)
  const node = report.node ? NODE_BY_ID.get(report.node) : undefined
  const upNext = chosenNode(save)
  const event = report.mode === 'weekly'
  // One sound per earned star, in step with their animation
  useEffect(() => {
    const timers = reward.starsWhy.map((got, i) => got ? setTimeout(() => sfx.select(), (0.3 + i * STAR_DELAY) * 1000) : 0)
    return () => timers.forEach((t) => t && clearTimeout(t))
  }, [reward])
  useEffect(() => { if (report.cleared) { const t = setTimeout(() => sfx.unlock(), 1700); return () => clearTimeout(t) } }, [report])
  const known = [...new Set(stats.found)].filter((k) => BY_KOI.has(k) && !report.newCards.includes(k))
  const cardsAt = COUNT_START + 0.4
  // After the cards, and not before the XP bar has reached the promotion
  const celebrateAt = Math.max(cardsAt + report.newCards.length * 0.25 + 0.3, COUNT_START + xpSeconds(report.xpBefore, report.xpAfter))
  const celebrate = !!(report.milestone || report.rankUp || report.bossBeaten || report.weekCleared)
  useEffect(() => {
    const timers = report.newCards.map((_, i) => setTimeout(() => sfx.flip(), (cardsAt + i * 0.25) * 1000))
    if (celebrate) timers.push(setTimeout(() => sfx.fanfare(), celebrateAt * 1000))
    return () => timers.forEach(clearTimeout)
  }, [report, cardsAt, celebrate, celebrateAt])
  const practice = report.mode === 'practice'

  const againLabel = event ? 'TRY AGAIN' : report.mode !== 'normal' ? 'PRACTICE' : upNext.id === report.node ? 'TRY AGAIN' : 'NEXT STAR'
  // The goal button already does the same thing: one button is enough
  const goalIsAgain = !practice && report.mode === 'normal' && (nextGoal.kind === 'node' || nextGoal.kind === 'replay')
  const triggerGoal = () => {
    if (onGoal) { onGoal(nextGoal); return }
    if (nextGoal.kind === 'upgrade') onUpgrade()
    else onAgain()
  }

  return (
    <main className="results safe-x mx-auto w-full max-w-xl pb-[calc(1.5rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom)))] pt-[calc(1rem+var(--safe-area-inset-top,env(safe-area-inset-top)))]">
      <div className="results-top">
      <div className="text-center">
        <div className="mb-1 flex items-center justify-center gap-2 font-display text-sm font-bold text-cyan-200"><Avatar src={me.avatar} className="h-7 w-7" /><span className="truncate">{me.name}</span></div>
        <div className="hud-label">{node ? `${node.name} · ${node.id}` : event ? `Weekly star · ${weeklyEvent(save.weekly.week).name}` : report.mode === 'normal' ? `Sector ${report.sector}` : report.mode === 'daily' ? `Daily Star · streak ${report.streak}` : 'Daily Star practice · no rewards'}</div>
        <h1 className="font-display text-2xl font-black text-white">{stats.survived ? 'RUN COMPLETE' : 'OUT OF BATTERY'}</h1>
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mt-1 font-display text-6xl font-black text-white glow-text tabular-nums">
          {stats.score.toLocaleString()}
        </motion.div>
        {report.isBest && <div className="mt-1 font-display text-sm font-bold text-amber-300">NEW BEST ON THIS STAR!</div>}
        <div className="mt-3 flex justify-center gap-3">
          {reward.starsWhy.map((got, i) => (
            <motion.div key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + i * STAR_DELAY, type: 'spring', stiffness: 260, damping: 12 }} className="flex w-24 flex-col items-center">
              <Star className={`h-10 w-10 ${got ? 'fill-amber-300 text-amber-300' : 'text-slate-600'}`} aria-hidden />
              <span className={`text-[11px] text-center leading-tight ${got ? 'text-amber-100' : 'text-slate-500'}`}>{report.firstRun && i === 0 ? 'First flight' : node?.boss && i === 0 ? 'Survived' : (node || event ? NODE_STAR_LABELS : STAR_LABELS)[i]}</span>
            </motion.div>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-400">
          {stats.hits} of {stats.planetsSeen} planets · {Math.round(stats.accuracy * 100)}% accuracy · best combo {stats.bestCombo}
          {stats.outsmarted > 0 && ` · beat the AI ${stats.outsmarted}x`}
        </p>
      </div>

      {!practice && <LevelPanel report={report} delay={COUNT_START} />}
      </div>

      {report.cleared && (
        <p className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300/35 bg-emerald-400/10 px-3 py-2 text-center text-sm font-bold text-emerald-100" role="status">
          <MapIcon className="h-4 w-4 shrink-0" />{upNext.id !== report.node && upNext.sector === report.sector ? `Star cleared! ${upNext.name} is open` : 'Star cleared!'}
        </p>
      )}

      {nearMisses.length > 0 && (
        <ul className="mt-3 space-y-1.5" aria-label="So close">
          {nearMisses.map((nm) => (
            <li key={nm.text} className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-center text-xs font-semibold ${
              nm.tone === 'amber' ? 'border-amber-300/35 bg-amber-400/10 text-amber-100'
                : nm.tone === 'emerald' ? 'border-emerald-300/35 bg-emerald-400/10 text-emerald-100'
                : 'border-cyan-300/35 bg-cyan-400/10 text-cyan-100'
            }`}>
              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />{nm.text}
            </li>
          ))}
        </ul>
      )}

      {report.missions.length > 0 && (
        <Panel className="mt-3 p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="hud-label flex items-center gap-1.5"><Target className="h-3.5 w-3.5" /> Run Missions</span>
            <span className="text-xs font-bold text-slate-300 tabular-nums">
              {report.missions.filter((m) => m.status === 'done').length}/{report.missions.length} done
            </span>
          </div>
          <ul className="space-y-1.5">
            {report.missions.map(({ mission, current, target, status }) => (
              <li key={mission.id} className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm ${
                status === 'done' ? 'bg-emerald-500/15 text-emerald-100' : 'bg-space-800/60 text-slate-300'
              }`}>
                {status === 'done'
                  ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-label="Completed" />
                  : <XCircle className="h-4 w-4 shrink-0 text-slate-500" aria-label="Not completed" />}
                <span className="min-w-0 flex-1 truncate">{mission.label}</span>
                {!mission.hold && status !== 'done' && (
                  <span className="shrink-0 text-xs tabular-nums text-slate-400">{Math.min(current, target)}/{target}</span>
                )}
                {!practice && (
                  <span className={`shrink-0 text-xs font-semibold tabular-nums ${status === 'done' ? 'text-amber-200' : 'text-slate-500'}`}>
                    +{mission.coins}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {!practice && report.missionsBonus > 0 && (
            <div className="mt-2 text-center text-xs font-bold text-amber-200">All 3 done! +{report.missionsBonus} bonus coins!</div>
          )}
        </Panel>
      )}

      {celebrate && (
        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: reduce ? 0 : celebrateAt, type: 'spring' }}
          className="relative mt-4 rounded-2xl border border-amber-300/50 bg-gradient-to-r from-amber-400/20 to-fuchsia-500/20 p-3 text-center" role="status">
          <Sparkle burst={1} />
          {report.weekCleared && <div className="flex items-center justify-center gap-2 font-display text-lg font-black text-fuchsia-200"><CalendarRange className="h-5 w-5 shrink-0" />WEEKLY STAR CLEARED!</div>}
          {report.bossBeaten && <div className="flex items-center justify-center gap-2 font-display text-lg font-black text-rose-200"><Crown className="h-5 w-5" />BOSS BEATEN! New paint unlocked</div>}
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
        <div className="mt-2 border-t border-white/10 pt-2 text-right text-xs text-slate-400">Total: {save.coins} coins</div>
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

      {/* Always in view: the next step must never need scrolling */}
      <div className="results-actions sticky bottom-0 z-30 -mx-3 mt-4 rounded-t-2xl border-t border-cyan-300/25 bg-space-950/95 px-3 pb-[max(0.6rem,var(--safe-area-inset-bottom,env(safe-area-inset-bottom)))] pt-2 backdrop-blur-md">
        {!practice && (
          <p className="results-goal mb-1.5 min-w-0 text-center text-xs leading-snug text-slate-300">
            <b className="font-display text-sm text-white">{nextGoal.title}</b><span className="block truncate">{nextGoal.detail}</span>
          </p>
        )}
        <div className="flex gap-2">
          <Button variant="ghost" className="!px-3.5" aria-label="Hangar" title="Hangar" onClick={onUpgrade}><Wrench className="h-5 w-5" />{(practice || goalIsAgain) && 'HANGAR'}</Button>
          {!goalIsAgain && <Button variant="ghost" className="min-w-0 flex-1 !px-2" onClick={onAgain}><Rocket className="h-4 w-4 shrink-0" />{againLabel}</Button>}
          {!practice && <Button variant={nextGoal.kind === 'upgrade' || nextGoal.kind === 'chest' ? 'amber' : 'primary'} className="next-action min-w-0 flex-[1.4] !px-2" onClick={triggerGoal}>{nextGoal.actionLabel}</Button>}
        </div>
      </div>

      <CreditLine className="mt-5" />
    </main>
  )
}
