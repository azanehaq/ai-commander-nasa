import { motion } from 'framer-motion'
import { Coins, Rocket, Star, Wrench } from 'lucide-react'
import { Button, Panel } from '../components/kit'
import type { Reward, RunStats } from '../game/run'
import { rankFor } from '../game/save'
import { RANKS } from '../game/tuning'

export interface RunReport {
  stats: RunStats
  reward: Reward
  sector: number
  isBest: boolean
  careerBefore: number
  careerAfter: number
  firstRun: boolean
}

const STAR_LABELS = ['Survived', 'Accuracy 80%+', 'Combo 10+']

export function RunResults({ report, coins, onUpgrade, onAgain }: {
  report: RunReport; coins: number; onUpgrade: () => void; onAgain: () => void
}) {
  const { stats, reward } = report
  const before = rankFor(report.careerBefore)
  const rank = rankFor(report.careerAfter)
  const promoted = rank.index > before.index
  const found = [...new Set(stats.found)]
  const floor = RANKS[rank.index].min
  const toNext = rank.next ? Math.min(1, (report.careerAfter - floor) / (rank.next.min - floor)) : 1

  return (
    <main className="safe-x mx-auto w-full max-w-xl pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
      <div className="text-center">
        <div className="hud-label">Sector {report.sector}</div>
        <h1 className="font-display text-2xl font-black text-white">{stats.survived ? 'RUN COMPLETE' : 'OUT OF BATTERY'}</h1>
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mt-1 font-display text-6xl font-black text-white glow-text tabular-nums">
          {stats.score.toLocaleString()}
        </motion.div>
        {report.isBest && <div className="mt-1 font-display text-sm font-bold text-amber-300">NEW SECTOR BEST!</div>}
        <div className="mt-3 flex justify-center gap-3">
          {reward.starsWhy.map((got, i) => (
            <motion.div key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2 + i * 0.15, type: 'spring' }} className="flex w-24 flex-col items-center">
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

      <Panel className="mt-4 p-4">
        <div className="flex items-center justify-between">
          <span className="hud-label">Coins earned</span>
          <span className="flex items-center gap-1.5 font-display text-xl font-black text-amber-200"><Coins className="h-5 w-5" />+{reward.coins}</span>
        </div>
        <ul className="mt-2 space-y-0.5 text-sm">
          {reward.lines.map((l) => (
            <li key={l.label} className="flex justify-between text-slate-300"><span>{l.label}</span><span className={`tabular-nums ${l.coins < 0 ? 'text-rose-300' : ''}`}>{l.coins > 0 ? '+' : ''}{l.coins}</span></li>
          ))}
        </ul>
        <div className="mt-2 border-t border-white/10 pt-2 text-right text-xs text-slate-400">Total: {coins} coins</div>
      </Panel>

      {found.length > 0 && (
        <Panel className="mt-3 p-4">
          <div className="hud-label mb-1.5">Planets found this run ({found.length})</div>
          <p className="text-sm leading-relaxed text-slate-200">{found.join(' · ')}</p>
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
        <Button className="!py-4" onClick={onAgain}><Rocket className="h-5 w-5" /> LAUNCH AGAIN</Button>
      </div>

      <p className="mx-auto mt-5 max-w-[52ch] text-center text-[11px] leading-snug text-slate-500">
        Planet and eclipse dip shapes are real Kepler mission data from the Exoplanet Archive and MAST. Depths are rescaled;
        timing, glitches, starspots, flares and added noise are simulated. AI hints use the score of a small neural network trained on Kepler data,
        precomputed for each curve. Not affiliated with any space agency.
      </p>
    </main>
  )
}
