import { Lock } from 'lucide-react'
import { sfx } from '../audio/sound'
import { paintUnlocked } from '../game/level'
import type { Save } from '../game/save'
import { PAINTS } from '../game/tuning'

/** Spacecraft paints; each unlocks at a commander level or with a boss. */
export function PaintPicker({ save, onPick }: { save: Save; onPick: (id: string) => void }) {
  return (
    <div className="mt-3 grid grid-cols-7 gap-1" role="radiogroup" aria-label="Spacecraft paint">
      {PAINTS.map((p) => {
        const locked = !paintUnlocked(p, save), on = save.paint === p.id
        const how = p.weekly ? `clear ${p.weekly} weekly star${p.weekly === 1 ? '' : 's'}` : p.boss ? `beat the sector ${p.boss} boss` : `reach level ${p.level}`
        return (
          <button key={p.id} role="radio" aria-checked={on} aria-label={locked ? `${p.name}, locked: ${how}` : p.name} title={locked ? `${p.name}: ${how}` : p.name}
            disabled={locked} onClick={() => { sfx.select(); onPick(p.id) }} className="flex min-h-11 flex-col items-center justify-end gap-1">
            <span className={`flex h-7 w-7 items-center justify-center rounded-full ${on ? 'ring-2 ring-cyan-300 ring-offset-2 ring-offset-space-900' : ''} ${locked ? 'opacity-40' : ''}`}
              style={{ background: `linear-gradient(135deg, ${p.tube[0]}, ${p.tube[1]} 50%, ${p.body[0]} 50%, ${p.body[1]})` }}>
              {locked && <Lock className="h-3 w-3 text-white" />}
            </span>
            <span className={`text-[11px] leading-none ${on ? 'text-cyan-200' : 'text-slate-400'}`}>{locked ? (p.weekly ? `Wk ${p.weekly}` : p.boss ? `Boss ${p.boss}` : `Lv ${p.level}`) : on ? 'On' : 'Use'}</span>
          </button>
        )
      })}
    </div>
  )
}
