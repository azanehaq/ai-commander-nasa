// The star map: one winding path of 7 stars per sector, and the card of the selected star.
import { Blend, CircleDot, CloudFog, Crown, Flame, Lock, Moon, Music, Orbit, Star, Waves } from 'lucide-react'
import { useState } from 'react'
import { sfx } from '../audio/sound'
import { Panel } from '../components/kit'
import { NODES, nodeStars, nodeUnlocked, sectorName, starsTotal, type StarNode } from '../game/campaign'
import { SLOT_INFO } from '../game/parts'
import type { Save } from '../game/save'
import { BOSS_COINS, MAX_SECTOR, NODE_CLEAR_SECONDS, NODE_MODS, SECTORS, type ModifierId } from '../game/tuning'

export const MOD_ICON: Record<ModifierId, typeof Moon> = {
  calm: Moon, noisy: Waves, binary: Blend, flare: Flame, rhythm: Music, gaps: CloudFog, spotted: CircleDot, twin: Orbit, boss: Crown,
}
// Place of each star in the map box, in percent. One shape per sector.
const X = [7, 21, 35.5, 50, 64.5, 78, 91]
const Y = [[68, 28, 58, 24, 64, 30, 52], [30, 66, 34, 70, 40, 68, 40], [60, 30, 26, 62, 66, 30, 50], [26, 32, 68, 60, 26, 64, 44], [70, 60, 26, 30, 66, 28, 50]]
const COLOR = ['#22d3ee', '#c084fc', '#2dd4bf', '#fb7185', '#fbbf24']

export function Stars({ n, className = 'h-3 w-3' }: { n: number; className?: string }) {
  return (
    <span className="inline-flex" role="img" aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map((i) => <Star key={i} className={`${className} ${i < n ? 'fill-amber-300 text-amber-300' : 'text-slate-600'}`} />)}
    </span>
  )
}

export function StarMap({ save, selected, onSelect }: { save: Save; selected: StarNode; onSelect: (n: StarNode) => void }) {
  const [sector, setSector] = useState(selected.sector)
  const nodes = NODES.filter((n) => n.sector === sector)
  const locked = sector > save.unlockedSectors
  const color = COLOR[sector - 1], ys = Y[sector - 1]
  const point = (i: number) => `${X[i]} ${ys[i]}`
  const path = (to: number) => nodes.slice(0, to).map((_, i) => `${i ? 'L' : 'M'} ${point(i)}`).join(' ')
  const cleared = nodes.filter((n) => nodeStars(save, n.id) > 0).length
  const Icon = MOD_ICON[selected.mod]
  const best = save.nodes[selected.id]
  return (
    <section aria-label="Star map">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="truncate font-display text-base font-bold text-white">Sector {sector} · {sectorName(sector)}</h2>
        <span className="flex shrink-0 items-center gap-1 font-display text-sm font-bold text-amber-200 tabular-nums" aria-label={`${starsTotal(save)} of ${NODES.length * 3} stars`}>
          <Star className="h-4 w-4 fill-amber-300 text-amber-300" />{starsTotal(save)}<span className="text-slate-500">/{NODES.length * 3}</span>
        </span>
      </div>
      <div className="mb-2 grid grid-cols-5 gap-1.5" role="tablist" aria-label="Sectors">
        {SECTORS.map((s) => (
          <button key={s.id} role="tab" aria-selected={s.id === sector} aria-label={`Sector ${s.id}, ${s.name}${s.id > save.unlockedSectors ? ', locked' : ''}`} onClick={() => { sfx.click(); setSector(s.id) }}
            className={`flex min-h-11 items-center justify-center gap-1 rounded-xl font-display text-sm font-bold transition ${s.id === sector ? 'bg-cyan-400/20 text-white ring-2 ring-cyan-400' : 'bg-space-800/60 text-slate-300'}`}>
            {s.id > save.unlockedSectors && <Lock className="h-3.5 w-3.5" />}{s.id}
          </button>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_280px]">
        <div className="relative h-52 overflow-hidden rounded-2xl border border-white/10 md:h-56 [@media(max-height:500px)]:h-44"
          style={{ background: `radial-gradient(circle at 75% 25%, ${color}26, transparent 55%), radial-gradient(circle at 15% 90%, ${color}1a, transparent 50%), #050816` }}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
            <path d={path(7)} fill="none" stroke="#475569" strokeWidth="1.5" strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
            {cleared > 0 && <path d={path(Math.min(7, cleared + 1))} fill="none" stroke={color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />}
          </svg>
          {nodes.map((n, i) => {
            const open = nodeUnlocked(save, n), stars = nodeStars(save, n.id), on = n.id === selected.id
            const isNext = open && stars === 0
            const M = MOD_ICON[n.mod]
            return (
              <button key={n.id} disabled={!open} aria-pressed={on} onClick={() => { sfx.select(); onSelect(n) }}
                aria-label={`${n.name}, ${NODE_MODS[n.mod].name}, ${open ? `${stars} of 3 stars` : 'locked'}`}
                className="absolute flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center" style={{ left: `${X[i]}%`, top: `${ys[i]}%` }}>
                <span className={`flex items-center justify-center rounded-full border-2 ${n.boss ? 'h-12 w-12 sm:h-14 sm:w-14' : 'h-10 w-10 sm:h-11 sm:w-11'} ${isNext ? 'next-action' : ''} ${on ? 'ring-2 ring-white ring-offset-2 ring-offset-space-950' : ''}`}
                  style={{ borderColor: open ? (n.boss ? '#fb7185' : color) : '#334155', background: stars ? `${color}40` : '#0c1328', color: open ? '#fff' : '#64748b' }}>
                  {open ? <M className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
                </span>
                <span className={`absolute left-1/2 -translate-x-1/2 ${n.boss ? 'top-[3.4rem]' : 'top-[2.9rem]'}`}><Stars n={stars} /></span>
              </button>
            )
          })}
          {locked && (
            <div className="absolute inset-0 flex items-center justify-center bg-space-950/75 p-4 text-center">
              <p className="flex items-center gap-2 font-display text-sm font-bold text-slate-200"><Lock className="h-5 w-5 shrink-0" />Needs the {SLOT_INFO.rocket.tiers[MAX_SECTOR.findIndex((m) => m >= sector)]}</p>
            </div>
          )}
        </div>

        <Panel className="p-3.5">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cyan-400/15 text-cyan-200"><Icon className="h-6 w-6" /></span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-base font-bold text-white">{selected.name}</div>
              <div className={`text-xs font-semibold ${selected.boss ? 'text-rose-300' : 'text-cyan-300'}`}>{selected.id} · {NODE_MODS[selected.mod].name}</div>
            </div>
            <Stars n={best?.stars ?? 0} className="h-5 w-5" />
          </div>
          <p className="mt-2 text-sm text-slate-300">{NODE_MODS[selected.mod].hint}</p>
          <ul className="mt-2 space-y-0.5 text-xs text-slate-400">
            <li>★ {selected.boss ? 'Survive all 2 minutes' : `Last ${NODE_CLEAR_SECONDS} seconds`}</li>
            <li>★★ Survive with 2 missions or 80% accuracy</li>
            <li>★★★ Survive with all 3 missions</li>
          </ul>
          <p className="mt-2 text-xs text-slate-400">
            {selected.boss && !best?.stars ? <b className="text-amber-200">First win: +{BOSS_COINS[selected.sector - 1]} coins and a new paint</b>
              : best?.score ? <>Best score: <b className="text-white tabular-nums">{best.score.toLocaleString()}</b></> : 'Not observed yet'}
          </p>
        </Panel>
      </div>
    </section>
  )
}
