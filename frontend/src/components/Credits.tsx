// Factual data-source credit. The game's name and branding stay agency-free; naming the data source is required.
import { Info, X } from 'lucide-react'
import type { Save } from '../game/save'
import { NameSetting } from './Commander'
import { Modal, Panel } from './kit'

const DATA_CREDIT = 'Planet and eclipse shapes are real data from the Kepler mission, via the NASA Exoplanet Archive and MAST. ' +
  'Timing, glitches, starspots, flares and extra noise are simulated. Not affiliated with or endorsed by NASA.'

export function CreditLine({ className = '' }: { className?: string }) {
  return <p className={`mx-auto max-w-[56ch] text-center text-[11px] leading-snug text-slate-500 ${className}`}>{DATA_CREDIT}</p>
}

export function CreditsPanel({ open, onClose, save, onRename, onToggleShake }: {
  open: boolean; onClose: () => void; save: Save; onRename: (name: string) => void; onToggleShake: () => void
}) {
  const { shake } = save.settings
  return (
    <Modal open={open} onClose={onClose} label="Credits">
      <Panel className="p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white"><Info className="h-5 w-5 text-cyan-300" />Settings & credits</h2>
          <button aria-label="Close" onClick={onClose} className="-mr-2 -mt-2 flex h-11 w-11 items-center justify-center rounded-lg text-cyan-200 hover:bg-cyan-400/10"><X className="h-5 w-5" /></button>
        </div>
        <NameSetting save={save} onRename={onRename} />
        <button role="switch" aria-checked={shake} onClick={onToggleShake}
          className="mt-3 flex min-h-11 w-full items-center justify-between rounded-xl bg-space-800/70 px-4 text-sm text-slate-200">
          Screen shake on wrong taps <span className={`font-bold ${shake ? 'text-emerald-300' : 'text-slate-400'}`}>{shake ? 'ON' : 'OFF'}</span>
        </button>
        <h3 className="mt-4 text-xs font-semibold uppercase tracking-wider text-cyan-300">Data</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-200">{DATA_CREDIT}</p>
        <h3 className="mt-4 text-xs font-semibold uppercase tracking-wider text-cyan-300">AI Scientist</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-200">
          Hints show the score of a small neural network trained on Kepler light curves, computed in advance for each real curve.
          It is sometimes wrong, and you can beat it.
        </p>
        <h3 className="mt-4 text-xs font-semibold uppercase tracking-wider text-cyan-300">Game</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-200">Graphics and sounds are generated in code.</p>
      </Panel>
    </Modal>
  )
}
