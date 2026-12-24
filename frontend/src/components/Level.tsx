// Commander level: badge, XP bar and the animated panel on the results screen.
import { motion, useReducedMotion } from 'framer-motion'
import { ChevronsUp, Coins, Gift } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { sfx } from '../audio/sound'
import { levelInfo, rankFor } from '../game/level'
import type { RunReport } from '../game/progress'
import { Panel } from './kit'
import { Sparkle } from './Sparkle'

const RING = ['#22d3ee', '#34d399', '#a78bfa', '#fbbf24'] // by rank

/** The level number inside a ring that shows the progress to the next level. */
export function LevelBadge({ xp, className = 'h-12 w-12 text-lg' }: { xp: number; className?: string }) {
  const { level, share } = levelInfo(xp)
  const color = RING[rankFor(level).index]
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full p-[3px] ${className}`} role="img" aria-label={`Level ${level}`}
      style={{ background: `conic-gradient(${color} ${share * 360}deg, #1e293b 0deg)` }}>
      <span className="flex h-full w-full items-center justify-center rounded-full bg-space-900 font-display font-black text-white tabular-nums">{level}</span>
    </span>
  )
}

export function XpBar({ xp, className = 'h-2' }: { xp: number; className?: string }) {
  const { share, max } = levelInfo(xp)
  return (
    <span className={`block w-full overflow-hidden rounded-full bg-slate-800 ${className}`} role="progressbar" aria-label={max ? 'Top level' : 'Progress to the next level'} aria-valuenow={Math.round(share * 100)}>
      <span className="block h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500" style={{ width: `${share * 100}%` }} />
    </span>
  )
}

/** Seconds the bar needs to fill from one XP total to another. */
export const xpSeconds = (from: number, to: number) => Math.min(3.2, 1.1 + 0.5 * (levelInfo(to).level - levelInfo(from).level))

/** XP counting up from the old to the new total; passes through every level on the way. */
function useXp(from: number, to: number, delay: number, reduce: boolean) {
  const [xp, setXp] = useState(reduce ? to : from)
  useEffect(() => {
    if (reduce || to <= from) { setXp(to); return }
    const dur = xpSeconds(from, to) * 1000
    const t0 = performance.now() + delay * 1000
    let raf = requestAnimationFrame(function step(now) {
      const k = Math.min(1, Math.max(0, (now - t0) / dur))
      setXp(from + (to - from) * (1 - (1 - k) ** 2))
      if (k < 1) raf = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(raf)
  }, [from, to, delay, reduce])
  return xp
}

export function LevelPanel({ report, delay }: { report: RunReport; delay: number }) {
  const reduce = !!useReducedMotion()
  const xp = useXp(report.xpBefore, report.xpAfter, delay, reduce)
  const info = levelInfo(xp)
  const start = levelInfo(report.xpBefore).level
  const ups = report.levelUps
  const gained = info.level - start
  const heard = useRef(start)
  useEffect(() => { if (info.level > heard.current) { heard.current = info.level; sfx.success() } }, [info.level])
  return (
    <Panel className={`relative mt-4 p-4 text-left transition-colors duration-500 ${gained > 0 ? '!border-amber-300/60' : ''}`}>
      <Sparkle burst={gained} />
      <div className="flex items-center gap-3">
        <motion.span key={info.level} className="shrink-0" initial={reduce || gained === 0 ? false : { scale: 1.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 12 }}>
          <LevelBadge xp={xp} className="h-14 w-14 text-xl" />
        </motion.span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate font-display text-sm font-bold text-white">Level {info.level} · {rankFor(info.level).name}</span>
            <span className="shrink-0 font-display text-sm font-black text-cyan-200 tabular-nums">+{report.xpAfter - report.xpBefore} XP</span>
          </div>
          <div className="mt-1.5"><XpBar xp={xp} className="h-3" /></div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums">{info.max ? 'Top level reached' : `${Math.floor(info.into)} / ${info.need} XP to level ${info.level + 1}`}</div>
        </div>
      </div>
      {ups.length > 0 && ( // laid out from the start and only revealed, so nothing below jumps
        <div className={`mt-3 border-t border-amber-300/25 pt-3 transition-opacity duration-300 ${gained > 0 ? '' : 'opacity-0'}`} role="status">
          <motion.div key={gained} initial={reduce || gained === 0 ? false : { scale: 1.5 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 11 }}
            className="flex items-center justify-center gap-2 font-display text-2xl font-black text-amber-300">
            <ChevronsUp className="h-6 w-6" />LEVEL UP!<ChevronsUp className="h-6 w-6" />
          </motion.div>
          <ul className="mt-2 flex flex-wrap justify-center gap-1.5">
            {ups.map((u) => (
              <li key={u.level} className={`flex flex-wrap items-center justify-center gap-x-1.5 rounded-xl border border-amber-300/40 bg-amber-400/10 px-2.5 py-1 text-xs font-semibold text-amber-100 transition-opacity duration-300 ${info.level >= u.level ? '' : 'opacity-0'}`}>
                <b className="font-display">Lv {u.level}</b><Coins className="h-3.5 w-3.5" />+{u.coins}
                {u.unlock && <span className="flex items-center gap-1 text-emerald-200"><Gift className="h-3.5 w-3.5" />{u.unlock}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  )
}
