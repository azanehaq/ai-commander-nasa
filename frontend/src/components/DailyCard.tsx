// Hangar card for the Daily Star: streak, today's state and a countdown to the next star.
import { CalendarClock, Flame, Star } from 'lucide-react'
import { useEffect, useState } from 'react'
import { liveStreak, msToNextDay, playedToday } from '../game/daily'
import type { Save } from '../game/save'
import { DAILY_COMPLETE_COINS, DAILY_STREAK_CAP, DAILY_STREAK_COINS, DAILY_THREE_STAR_COINS } from '../game/tuning'
import { useCommander } from './Commander'
import { Button, Panel } from './kit'

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000)
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, '0')).join(':')
}

export function DailyCard({ save, disabled, onPlay, className = '' }: { save: Save; disabled: string | null; onPlay: () => void; className?: string }) {
  const [left, setLeft] = useState(msToNextDay)
  useEffect(() => {
    const t = setInterval(() => setLeft(msToNextDay()), 1000)
    return () => clearInterval(t)
  }, [])
  const me = useCommander(save)
  const done = playedToday(save.daily)
  const streak = liveStreak(save.daily)
  const nextDays = Math.min(DAILY_STREAK_CAP, done ? streak : streak + 1)
  const bonus = DAILY_COMPLETE_COINS + nextDays * DAILY_STREAK_COINS
  return (
    <Panel className={`p-3 ${className}`}>
      <div className="flex items-center gap-2">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-300/15"><Star className="h-5 w-5 fill-amber-300 text-amber-300" /></div>
        <div className="min-w-0 flex-1">
          <div className="font-display text-sm font-bold text-white">DAILY STAR</div>
          <div className="truncate text-xs text-slate-400">
            {done ? <><span className="block truncate font-semibold text-cyan-200">{me.name}</span>{save.daily.lastScore.toLocaleString()} pts · {'★'.repeat(save.daily.lastStars)}{'☆'.repeat(3 - save.daily.lastStars)}</>
              : <>+{bonus} coins · 3★ +{DAILY_THREE_STAR_COINS}<span className="hidden md:inline"> · same star for everyone</span></>}
          </div>
        </div>
        <div className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-xs font-bold ${streak > 0 ? 'bg-orange-400/15 text-orange-200' : 'bg-slate-700/50 text-slate-400'}`} title="Days in a row">
          <Flame className="h-3.5 w-3.5" />{streak}
        </div>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className="flex items-center gap-1 text-xs text-slate-400 tabular-nums"><CalendarClock className="h-3.5 w-3.5" />Next star in {clock(left)}</span>
        <Button variant={done ? 'ghost' : 'amber'} className={`ml-auto !py-2 text-sm ${done || disabled ? '' : 'next-action'}`} disabled={!!disabled} title={disabled ?? undefined} onClick={onPlay}>
          {done ? 'PRACTICE' : 'PLAY'}
        </Button>
      </div>
      {done && <div className="mt-1 text-[11px] text-slate-500">Scored attempt used. Practice runs give no coins.</div>}
    </Panel>
  )
}
