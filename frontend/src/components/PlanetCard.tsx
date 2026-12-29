// Album card: front shows the drawn planet, back shows the real catalog numbers. Tap to flip.
import { motion, useReducedMotion } from 'framer-motion'
import type { Planet } from '../game/album'
import type { Rarity } from '../game/tuning'
import { PlanetArt } from './PlanetArt'

export const RARITY_STYLE: Record<Rarity, { label: string; ring: string; text: string; bg: string }> = {
  common: { label: 'Common', ring: 'border-slate-500/40', text: 'text-slate-300', bg: 'from-slate-800/80 to-space-900/90' },
  rare: { label: 'Rare', ring: 'card-rare', text: 'text-sky-300', bg: 'from-sky-900/60 to-space-900/90' },
  epic: { label: 'Epic', ring: 'card-epic', text: 'text-amber-300', bg: 'from-amber-900/50 to-space-900/90' },
}

const fmt = (n: number, d = 1) => n.toLocaleString('en-US', { maximumFractionDigits: d })

export function CardFront({ p, isNew, big }: { p: Planet; isNew?: boolean; big?: boolean }) {
  const r = RARITY_STYLE[p.rarity]
  const t = big ? { name: 'text-lg', sub: 'text-sm', tag: 'text-xs', art: 'max-w-[200px]' } : { name: 'text-[13px]', sub: 'text-[11px]', tag: 'text-[11px]', art: 'max-w-[132px]' }
  return (
    <div className={`relative flex h-full flex-col items-center rounded-xl border-2 ${r.ring} bg-gradient-to-b ${r.bg} p-2 text-center`}>
      {isNew && <span className="absolute -right-1.5 -top-2.5 z-10 rounded-full bg-amber-400 px-1.5 py-0.5 text-[11px] font-black text-space-900">NEW</span>}
      {p.rarity === 'epic' && <span className="card-sheen" aria-hidden />}
      <div className={`text-[11px] font-bold uppercase tracking-wider ${r.text}`}>{r.label}</div>
      <PlanetArt planet={p} className={`-my-1 min-h-0 w-full ${t.art} flex-1`} />
      <div className={`w-full break-words font-display ${t.name} font-bold leading-tight text-white`}>{p.name}</div>
      <div className={`w-full ${t.sub} leading-tight text-cyan-200/90`}>{p.category}</div>
      {p.tags.length > 0 && <div className={`mt-0.5 w-full truncate ${t.tag} font-semibold text-orange-300`}>{p.tags.join(' · ')}</div>}
    </div>
  )
}

function CardBack({ p }: { p: Planet }) {
  const r = RARITY_STYLE[p.rarity]
  const row = (k: string, v: string) => <div className="flex justify-between gap-2 border-b border-white/5 py-1"><span className="text-slate-400">{k}</span><span className="font-semibold text-white tabular-nums">{v}</span></div>
  return (
    <div className={`flex h-full flex-col rounded-xl border-2 ${r.ring} bg-space-900 p-3 text-left text-sm leading-snug`}>
      <div className="truncate font-display text-lg font-bold text-white">{p.name}</div>
      <div className={`mb-2 text-xs font-bold uppercase tracking-wider ${p.confirmed ? 'text-emerald-300' : 'text-amber-300'}`}>
        {p.confirmed ? 'Confirmed planet' : 'Planet candidate'}
      </div>
      {row('Radius', `${fmt(p.radius)} × Earth`)}
      {row('Temperature', `${fmt(p.teq, 0)} K`)}
      {row('Year', `${fmt(p.period, 2)} days`)}
      <p className="mt-2 text-cyan-100/90">{p.fact}</p>
      <div className="mt-auto pt-1 text-[11px] text-slate-500">{p.name !== p.koi ? `${p.koi} · ` : ''}{p.category}{p.tags.length ? ` · ${p.tags.join(' · ')}` : ''}</div>
    </div>
  )
}

/** A large card that flips between front and back. */
export function FlipCard({ p, flipped, isNew, onClick, className = '', big }: {
  p: Planet; flipped: boolean; isNew?: boolean; onClick?: () => void; className?: string; big?: boolean
}) {
  const reduce = useReducedMotion()
  const face = 'absolute inset-0 [backface-visibility:hidden]'
  return (
    <button type="button" onClick={onClick} aria-label={`${p.name}, ${flipped ? 'details' : RARITY_STYLE[p.rarity].label + ' ' + p.category}. Tap to flip.`}
      className={`relative block w-full [perspective:800px] ${className}`}>
      {reduce ? (
        <div className="absolute inset-0">{flipped ? <CardBack p={p} /> : <CardFront p={p} isNew={isNew} big={big} />}</div>
      ) : (
        <motion.div className="absolute inset-0 [transform-style:preserve-3d]" animate={{ rotateY: flipped ? 180 : 0 }} transition={{ duration: 0.45 }}>
          <div className={face}><CardFront p={p} isNew={isNew} big={big} /></div>
          <div className={`${face} [transform:rotateY(180deg)]`}><CardBack p={p} /></div>
        </motion.div>
      )}
    </button>
  )
}

export function LockedCard() {
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 bg-space-900/50 p-2 text-center">
      <div className="font-display text-3xl font-black text-slate-700">?</div>
      <div className="text-[11px] text-slate-500">Not found yet</div>
    </div>
  )
}
