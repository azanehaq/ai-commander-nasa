import { ArrowLeft, CheckCircle2, Coins, Trophy } from 'lucide-react'
import { useEffect } from 'react'
import { sfx } from '../audio/sound'
import { ACHIEVEMENTS, GROUPS } from '../game/achievements'
import type { Save } from '../game/save'

export function Achievements({ save, onClose }: { save: Save; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <main aria-label="Achievements" className="safe-x mx-auto w-full max-w-5xl pb-[calc(1.5rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom)))] pt-[calc(0.75rem+var(--safe-area-inset-top,env(safe-area-inset-top)))]">
      <header className="flex items-center gap-2">
        <button onClick={() => { sfx.click(); onClose() }} aria-label="Back to hangar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-cyan-200 hover:bg-cyan-400/10"><ArrowLeft className="h-5 w-5" /></button>
        <h1 className="min-w-0 flex-1 truncate font-display text-lg font-black tracking-wider text-white">ACHIEVEMENTS</h1>
        <div className="font-display text-xl font-black text-amber-200 tabular-nums">{save.achievements.length}<span className="text-slate-500">/{ACHIEVEMENTS.length}</span></div>
      </header>
      {GROUPS.map((group) => (
        <section key={group} className="mt-4" aria-label={group}>
          <h2 className="hud-label mb-2">{group}</h2>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {ACHIEVEMENTS.filter((a) => a.group === group).map((a) => {
              const done = save.achievements.includes(a.id)
              const now = done ? a.target : Math.min(a.target, a.value(save))
              return (
                <li key={a.id} className={`flex items-center gap-3 rounded-2xl border p-3 ${done ? 'border-amber-300/40 bg-amber-400/10' : 'border-white/10 bg-space-800/60'}`}>
                  {done ? <CheckCircle2 className="h-7 w-7 shrink-0 text-amber-300" aria-label="Unlocked" /> : <Trophy className="h-7 w-7 shrink-0 text-slate-600" aria-label="Locked" />}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={`truncate font-display text-sm font-bold ${done ? 'text-white' : 'text-slate-200'}`}>{a.name}</span>
                      <span className={`flex shrink-0 items-center gap-1 text-xs font-semibold ${done ? 'text-amber-200' : 'text-slate-400'}`}><Coins className="h-3.5 w-3.5" />{a.coins}</span>
                    </div>
                    <div className="text-xs text-slate-400">{a.text}</div>
                    {!done && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-700"><span className="block h-full rounded-full bg-cyan-400" style={{ width: `${(100 * now) / a.target}%` }} /></span>
                        <span className="text-[11px] tabular-nums text-slate-400">{now.toLocaleString('en-US')}/{a.target.toLocaleString('en-US')}</span>
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </main>
  )
}
