// Planet album: every playable Kepler planet as a card. Found cards flip to show their real catalog numbers.
import { ArrowLeft, Gift } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { sfx } from '../audio/sound'
import { Modal } from '../components/kit'
import { CardFront, FlipCard, LockedCard, RARITY_STYLE } from '../components/PlanetCard'
import { CATEGORIES, PLANETS, RARITY_ORDER, USED_TAGS } from '../game/album'
import type { Save } from '../game/save'
import { ALBUM_MILESTONES } from '../game/tuning'

export function Album({ save, onClose }: { save: Save; onClose: (seen: string[]) => void }) {
  const [filter, setFilter] = useState('All')
  const [open, setOpen] = useState<string | null>(null)
  const [flipped, setFlipped] = useState(false)
  // Unseen cards keep their NEW badge for this visit; they are marked seen when the album closes
  const unseen = useMemo(() => new Set(Object.entries(save.album).filter(([, c]) => !c.seen).map(([k]) => k)), [save.album])
  const owned = PLANETS.filter((p) => save.album[p.koi]).length
  const share = owned / PLANETS.length
  const close = () => { sfx.click(); onClose([...unseen]) }
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[role=dialog]')) closeRef.current() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const list = PLANETS
    .filter((p) => filter === 'All' || p.category === filter || p.tags.includes(filter))
    .sort((a, b) => (save.album[b.koi] ? 1 : 0) - (save.album[a.koi] ? 1 : 0) || RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity))
  const filters = ['All', ...CATEGORIES, ...USED_TAGS]
  const next = ALBUM_MILESTONES[save.milestones]

  return (
    <main className="safe-x mx-auto w-full max-w-5xl pb-[calc(1.5rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom)))] pt-[calc(0.75rem+var(--safe-area-inset-top,env(safe-area-inset-top)))]" aria-label="Planet album">
      <header className="flex items-center gap-2">
        <button onClick={close} aria-label="Back to hangar" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-cyan-200 hover:bg-cyan-400/10"><ArrowLeft className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-lg font-black tracking-wider text-white">PLANET ALBUM</h1>
          <div className="text-xs text-slate-400">Real Kepler planets, imagined looks. Tap a card for its data.</div>
        </div>
        <div className="font-display text-xl font-black text-cyan-200 tabular-nums">{owned}<span className="text-slate-500">/{PLANETS.length}</span></div>
      </header>

      {/* Progress with milestone markers */}
      <div className="mt-3">
        <div className="relative h-2.5 rounded-full bg-slate-800">
          <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400" style={{ width: `${share * 100}%` }} />
          {ALBUM_MILESTONES.slice(0, -1).map((m) => (
            <i key={m.share} className={`absolute top-1/2 h-4 w-1 -translate-y-1/2 rounded ${share >= m.share ? 'bg-emerald-300' : 'bg-slate-500'}`} style={{ left: `${m.share * 100}%` }} />
          ))}
        </div>
        <div className="mt-1 flex items-center gap-1 text-xs text-slate-400">
          <Gift className="h-3.5 w-3.5 text-amber-300" />
          {next ? <>Next reward at {Math.ceil(next.share * PLANETS.length)} cards: <b className="text-amber-200">{next.coins} coins</b></> : 'Album complete!'}
          <span className="ml-auto hidden gap-2 sm:flex">
            {RARITY_ORDER.map((r) => <span key={r} className={RARITY_STYLE[r].text}>{RARITY_STYLE[r].label} {PLANETS.filter((p) => p.rarity === r && save.album[p.koi]).length}/{PLANETS.filter((p) => p.rarity === r).length}</span>)}
          </span>
        </div>
      </div>

      <div className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Filter by category">
        {filters.map((f) => (
          <button key={f} role="tab" aria-selected={f === filter} onClick={() => { sfx.click(); setFilter(f) }}
            className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${f === filter ? 'bg-cyan-400/25 text-white ring-1 ring-cyan-400' : 'bg-space-800/70 text-slate-300'}`}>
            {f} <span className="text-slate-400">{PLANETS.filter((p) => (f === 'All' || p.category === f || p.tags.includes(f)) && save.album[p.koi]).length}</span>
          </button>
        ))}
      </div>

      <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 [@media(max-height:500px)]:grid-cols-6">
        {list.map((p) => (
          <li key={p.koi} className="aspect-[3/4]">
            {save.album[p.koi]
              ? <button type="button" className="block h-full w-full" aria-label={`${p.name}: open card`}
                  onClick={() => { sfx.flip(); setOpen(p.koi); setFlipped(false); setTimeout(() => setFlipped(true), 350) }}>
                  <CardFront p={p} isNew={unseen.has(p.koi)} />
                </button>
              : <LockedCard />}
          </li>
        ))}
      </ul>

      <Modal open={!!open} onClose={() => setOpen(null)} label="Planet card" maxWidth="max-w-[min(260px,calc((100dvh-5rem)*0.75))]">
        {open && (() => {
          const p = PLANETS.find((x) => x.koi === open)!
          const c = save.album[open]
          return (
            <div>
              <FlipCard p={p} flipped={flipped} className="aspect-[3/4] text-[1.15em]" onClick={() => { sfx.flip(); setFlipped(!flipped) }} big />
              <div className="mt-3 rounded-lg bg-space-950/90 px-2 py-1.5 text-center text-xs text-slate-300">
                Found {c?.at}{c?.dupes ? ` · seen again ${c.dupes}x` : ''} · tap the card to flip
              </div>
            </div>
          )
        })()}
      </Modal>
    </main>
  )
}
