// Hangar header strip: who the player is, their level and what comes next.
import { Gift } from 'lucide-react'
import { levelInfo, nextUnlock, rankFor } from '../game/level'
import type { Save } from '../game/save'
import { LevelBadge, XpBar } from './Level'

export function CommanderStrip({ save }: { save: Save }) {
  const info = levelInfo(save.xp)
  const next = nextUnlock(info.level)
  return (
    <section aria-label="Commander" className="glass mb-3 flex items-center gap-3 rounded-2xl p-2.5 pr-4">
      <LevelBadge xp={save.xp} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate font-display text-sm font-bold text-white">{rankFor(info.level).name}</span>
          <span className="shrink-0 text-xs text-slate-300 tabular-nums">{info.max ? 'Top level' : `${Math.floor(info.into)} / ${info.need} XP`}</span>
        </div>
        <XpBar xp={save.xp} className="mt-1 h-2" />
        {next && (
          <div className="mt-1 flex items-center gap-1 truncate text-[11px] text-slate-400">
            <Gift className="h-3 w-3 shrink-0 text-amber-300" />Level {next.level}: {next.unlock}
          </div>
        )}
      </div>
    </section>
  )
}
