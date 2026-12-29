// Achievement notices at the top of the screen. They never block a tap and never show during a run.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Coins, Trophy } from 'lucide-react'
import { useEffect } from 'react'
import { sfx } from '../audio/sound'
import type { Achievement } from '../game/achievements'

const SHOW_MS = 2800
const MAX_SINGLE = 3 // more than this at once (an old save being loaded) becomes one summary

export function Toasts({ queue, onShift }: { queue: Achievement[]; onShift: (n: number) => void }) {
  const reduce = useReducedMotion()
  const many = queue.length > MAX_SINGLE
  const first = queue[0]
  useEffect(() => {
    if (!first) return
    sfx.achievement()
    const t = setTimeout(() => onShift(many ? queue.length : 1), SHOW_MS)
    return () => clearTimeout(t)
  }, [first]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(0.5rem+var(--safe-area-inset-top,env(safe-area-inset-top)))] z-40 flex justify-center px-3" role="status">
      <AnimatePresence mode="wait">
        {first && (
          <motion.div key={first.id} initial={reduce ? { opacity: 0 } : { y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
            className="flex w-full max-w-sm items-center gap-3 rounded-2xl border border-amber-300/60 bg-space-900/95 px-3.5 py-2.5 shadow-lg shadow-black/50">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-400/20"><Trophy className="h-5 w-5 text-amber-300" /></span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-sm font-bold text-white">{many ? `${queue.length} achievements unlocked` : first.name}</div>
              <div className="truncate text-xs text-slate-300">{many ? 'For everything you did so far' : first.text}</div>
            </div>
            <span className="flex shrink-0 items-center gap-1 text-sm font-bold text-amber-200 tabular-nums"><Coins className="h-4 w-4" />+{many ? queue.reduce((a, x) => a + x.coins, 0) : first.coins}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
