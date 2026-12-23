import { Antenna, BookOpen, Camera, Info, Check, CheckCircle2, Coins, Globe2, Lock, Rocket, Star, Sun, Telescope, Volume2, VolumeX, XCircle } from 'lucide-react'
import { useState } from 'react'
import { sfx } from '../audio/sound'
import { CreditsPanel } from '../components/Credits'
import { DailyCard } from '../components/DailyCard'
import { PLANETS } from '../game/album'
import { Album } from './Album'
import { Button, Panel } from '../components/kit'
import { ShipPreview } from '../components/ShipPreview'
import { Sparkle } from '../components/Sparkle'
import { effectText, evaluate, partStats, price, SLOT_INFO } from '../game/parts'
import { buy, equip, rankFor, type Save } from '../game/save'
import { MAX_SECTOR, RANKS, SECTORS, SLOTS, TIERS, type Slot } from '../game/tuning'

const ICON: Record<Slot, typeof Telescope> = { telescope: Telescope, camera: Camera, solar: Sun, antenna: Antenna, rocket: Rocket, orbit: Globe2 }

export function Hangar({ save, onChange, onLaunch, onDaily, onSeen, onToggleSound, onToggleShake }: {
  save: Save; onChange: (s: Save, persist?: boolean) => void; onLaunch: () => void; onDaily: () => void
  onSeen: (kois: string[]) => void; onToggleSound: () => void; onToggleShake: () => void
}) {
  const [album, setAlbum] = useState(false)
  const hint = !save.hangarHintSeen
  const [slot, setSlot] = useState<Slot>('telescope')
  const [flash, setFlash] = useState<string | null>(null)
  const [credits, setCredits] = useState(false)
  const [burst, setBurst] = useState(0)
  const ev = evaluate(save.equipped)
  const reach = MAX_SECTOR[save.equipped.rocket]
  const sectorOk = save.sector <= reach
  const reason = ev.reason ?? (sectorOk ? null : `Sector ${save.sector} needs the ${SLOT_INFO.rocket.tiers[MAX_SECTOR.findIndex((m) => m >= save.sector)]} equipped.`)
  const rank = rankFor(save.careerScore)
  const info = SLOT_INFO[slot]
  const floor = RANKS[rank.index].min
  const rankShare = rank.next ? Math.min(1, (save.careerScore - floor) / (rank.next.min - floor)) : 1
  const cards = Object.keys(save.album).length
  const unseen = Object.values(save.album).filter((c) => !c.seen).length

  if (album) return <Album save={save} onClose={(seen) => { setAlbum(false); if (seen.length) onSeen(seen) }} />

  const doBuy = (s: Slot) => {
    const next = buy(save, s)
    if (!next) { sfx.error(); return }
    sfx.sparkle()
    setBurst((b) => b + 1)
    next.hangarHintSeen = true
    setFlash(`${SLOT_INFO[s].tiers[next.owned[s]]} installed!`)
    onChange(next, true)
  }
  const doEquip = (s: Slot, tier: number) => { sfx.select(); setFlash(null); onChange(equip(save, s, tier), true) }
  const pickSector = (id: number) => { sfx.click(); onChange({ ...save, sector: id }, true) }

  const launchButton = (
    <Button className={`w-full !py-4 text-lg ${reason ? '' : 'next-action'}`} disabled={!!reason} onClick={onLaunch}>
      <Rocket className="h-5 w-5" /> LAUNCH · SECTOR {save.sector}
    </Button>
  )

  return (
    <main className="safe-x mx-auto w-full max-w-6xl pb-44 pt-[calc(0.75rem+env(safe-area-inset-top))] lg:pb-10">
      {/* Header */}
      <header className="mb-3 flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-display text-[10px] font-bold tracking-[0.25em] text-cyan-300/80 sm:text-xs">AI COMMANDER</div>
          <div className="truncate font-display text-base font-black tracking-wider text-cyan-200 glow-text sm:text-lg sm:tracking-widest">PLANET HUNTER</div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="truncate">{rank.name}</span>
            <span className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-slate-800 sm:w-28" role="progressbar" aria-label="Progress to next rank" aria-valuenow={Math.round(rankShare * 100)}>
              <span className="block h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500" style={{ width: `${rankShare * 100}%` }} />
            </span>
            <span className="hidden truncate sm:inline">{rank.next ? `${(rank.next.min - save.careerScore).toLocaleString()} pts to ${rank.next.name}` : 'Top rank'}</span>
          </div>
        </div>
        <span className="flex items-center gap-1.5 rounded-full bg-amber-400/15 px-3 py-1.5 font-display text-sm font-bold text-amber-200 tabular-nums" aria-label={`${save.coins} coins`}>
          <Coins className="h-4 w-4" />{save.coins}
        </span>
        <button aria-label="Settings and credits" title="Settings and credits" onClick={() => { sfx.click(); setCredits(true) }}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-cyan-200 hover:bg-cyan-400/10"><Info className="h-5 w-5" /></button>
        <button aria-label={save.settings.sound ? 'Mute sound' : 'Enable sound'} onClick={onToggleSound}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-cyan-200 hover:bg-cyan-400/10">
          {save.settings.sound ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
        </button>
      </header>

      {hint && (
        <div className="mb-3 rounded-xl border border-amber-300/40 bg-amber-400/10 px-4 py-3 text-center font-display text-base font-bold text-amber-100" role="status">
          Upgrade your telescope! <span className="block text-xs font-normal text-amber-100/80">A bigger telescope shows dips sooner.</span>
          {save.owned.telescope === 0 && (
            <Button variant="amber" silent className="mt-2 w-full !py-2.5 next-action sm:w-auto" disabled={save.coins < price('telescope', 1)} onClick={() => doBuy('telescope')}>
              <Coins className="h-4 w-4" /> BUY {SLOT_INFO.telescope.tiers[1]} · {price('telescope', 1)}
            </Button>
          )}
        </div>
      )}

      {save.firstRunDone && !hint && (
        <div className="mb-3 grid grid-cols-[96px_minmax(0,1fr)] gap-2 sm:grid-cols-[150px_minmax(0,1fr)] lg:grid-cols-[200px_minmax(0,1fr)] [&>*]:min-w-0">
          <button onClick={() => { sfx.click(); setAlbum(true) }} aria-label={`Planet album, ${cards} of ${PLANETS.length} cards${unseen ? `, ${unseen} new` : ''}`}
            className="relative flex flex-col items-center justify-center gap-0.5 rounded-2xl border border-cyan-300/20 bg-space-800/70 p-2 text-cyan-100 hover:bg-cyan-400/10">
            {unseen > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-space-900">NEW {unseen}</span>}
            <BookOpen className="h-6 w-6" />
            <span className="font-display text-xs font-bold">ALBUM</span>
            <span className="font-display text-sm font-black tabular-nums text-white">{cards}<span className="text-slate-500">/{PLANETS.length}</span></span>
          </button>
          <DailyCard save={save} disabled={ev.reason} onPlay={onDaily} />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_360px] [&>*]:min-w-0">
        <div>
          {/* Spacecraft + checks (phones: compact, on top) */}
          <Panel className="mb-3 p-3 lg:hidden">
            <div className="grid grid-cols-[130px_1fr] items-center gap-3 [@media(max-height:500px)]:grid-cols-1">
              <div className="relative [@media(max-height:500px)]:hidden"><Sparkle burst={burst} /><ShipPreview loadout={save.equipped} className="h-24 w-full" /></div>
              <Checks ev={ev} />
            </div>
          </Panel>

          <SectorPicker save={save} reach={reach} onPick={pickSector} />

          {/* Slot tabs */}
          <div className="mb-3 grid grid-cols-6 gap-1.5" role="tablist" aria-label="Spacecraft parts">
            {SLOTS.map((s) => {
              const Icon = ICON[s]
              const on = s === slot
              return (
                <button key={s} role="tab" aria-selected={on} aria-label={SLOT_INFO[s].label} title={SLOT_INFO[s].label}
                  onClick={() => { sfx.click(); setSlot(s) }}
                  className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl transition ${on ? 'bg-cyan-400/20 text-white ring-2 ring-cyan-400' : 'bg-space-800/60 text-slate-300'} ${hint && s === 'telescope' && !on ? 'next-action' : ''}`}>
                  <Icon className="h-5 w-5" />
                  <span className="flex gap-0.5" aria-hidden>
                    {Array.from({ length: TIERS - 1 }, (_, i) => <i key={i} className={`h-1 w-2 rounded-full ${i < save.owned[s] ? 'bg-emerald-400' : 'bg-slate-600'}`} />)}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="mb-2">
            <h2 className="font-display text-lg font-bold text-white">{info.label}</h2>
            <p className="text-sm text-cyan-100/80">{info.does}</p>
          </div>
          {flash && <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-emerald-300" role="status"><Check className="h-4 w-4" />{flash}</p>}

          <div className="grid grid-cols-2 gap-2" role="list" aria-label={`${info.label} tiers`}>
            {info.tiers.map((name, tier) => {
              const owned = tier <= save.owned[slot]
              const equipped = save.equipped[slot] === tier
              const next = tier === save.owned[slot] + 1
              const cost = price(slot, tier)
              const afford = save.coins >= cost
              const st = partStats(slot, tier)
              return (
                <div key={tier} role="listitem"
                  className={`flex flex-col rounded-2xl p-2.5 sm:p-3 ${equipped ? 'bg-cyan-400/15 ring-2 ring-cyan-400' : owned ? 'bg-space-800/70 ring-1 ring-white/10' : 'bg-space-900/60 ring-1 ring-white/5'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] uppercase tracking-wider text-slate-400">{tier === 0 ? 'Starter' : `Mk ${tier + 1}`}</div>
                      <div title={name} className={`truncate font-display text-sm font-bold ${owned || next ? 'text-white' : 'text-slate-400'}`}>{info.short[tier]}</div>
                      {name !== info.short[tier] && <div className="truncate text-[11px] text-slate-400">{name}</div>}
                      <div className="mt-0.5 text-sm font-semibold text-cyan-300">{effectText(slot, tier)}</div>
                    </div>
                    {equipped && <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-cyan-400 text-slate-950" aria-label="Equipped"><Check className="h-4 w-4" /></span>}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 text-xs tabular-nums text-slate-300">
                    {st.mass !== undefined && <span>{st.mass} kg</span>}
                    {st.power !== undefined && <span className={st.power > 0 ? 'text-emerald-300' : ''}>{st.power > 0 ? '+' : ''}{st.power} W</span>}
                  </div>
                  <div className="mt-auto pt-2">
                    {equipped ? <div className="py-2 text-center text-xs font-bold tracking-wider text-cyan-200">EQUIPPED</div>
                      : owned ? <Button variant="ghost" className="w-full !py-2" onClick={() => doEquip(slot, tier)}>EQUIP</Button>
                      : next ? (
                        <Button variant={afford ? 'amber' : 'ghost'} silent className={`w-full !py-2 ${afford && hint && slot === 'telescope' ? 'next-action' : ''}`} disabled={!afford} onClick={() => doBuy(slot)}>
                          <Coins className="h-4 w-4" /> {afford ? `BUY ${cost}` : cost}
                        </Button>
                      ) : null}
                    {next && !afford && <div className="mt-1 text-center text-[11px] text-slate-400">need {cost - save.coins} more</div>}
                    {!owned && !next && <div className="flex items-center justify-center gap-1.5 py-2 text-xs text-slate-500"><Lock className="h-3.5 w-3.5" />{cost} · Mk {tier} first</div>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Desktop side panel */}
        <div className="hidden lg:sticky lg:top-4 lg:block lg:self-start">
          <Panel className="relative p-4">
            <Sparkle burst={burst} />
            <div className="hud-label">Your spacecraft</div>
            <ShipPreview loadout={save.equipped} className="h-44 w-full" />
            <Checks ev={ev} />
          </Panel>
          <div className="mt-4">{launchButton}</div>
          {reason && <p className="mt-2 text-center text-sm text-rose-300">{reason}</p>}
          <BestLine save={save} />
        </div>
      </div>

      {/* Phones: one big launch button */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-cyan-300/15 bg-space-950/95 pb-[max(0.6rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur-md lg:hidden">
        <div className="safe-x mx-auto max-w-3xl">
          {reason && <p className="mb-1.5 text-center text-xs leading-snug text-rose-300">{reason}</p>}
          {launchButton}
        </div>
      </div>
      <CreditsPanel open={credits} onClose={() => setCredits(false)} shake={save.settings.shake} onToggleShake={onToggleShake} />
    </main>
  )
}

function Checks({ ev }: { ev: ReturnType<typeof evaluate> }) {
  return (
    <ul className="space-y-1.5">
      {ev.checks.map((c) => (
        <li key={c.id} className="flex items-center gap-2 text-sm">
          {c.ok ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" aria-label="OK" /> : <XCircle className="h-5 w-5 shrink-0 text-rose-400" aria-label="Problem" />}
          <span className="min-w-0 flex-1 truncate text-slate-200">{c.id === 'mass' ? 'Weight' : 'Power'}</span>
          <span className={`shrink-0 font-semibold tabular-nums ${c.ok ? 'text-white' : 'text-rose-300'}`}>{c.detail}</span>
        </li>
      ))}
    </ul>
  )
}

function SectorPicker({ save, reach, onPick }: { save: Save; reach: number; onPick: (id: number) => void }) {
  return (
    <div className="mb-3">
      <div className="hud-label mb-1.5">Sector</div>
      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Sector">
        {SECTORS.map((sec) => {
          const locked = sec.id > save.unlockedSectors
          const on = save.sector === sec.id
          const stars = save.best[sec.id]?.stars ?? 0
          return (
            <button key={sec.id} role="radio" aria-checked={on} disabled={locked} onClick={() => onPick(sec.id)}
              title={locked ? `Locked: needs ${SLOT_INFO.rocket.tiers[MAX_SECTOR.findIndex((m) => m >= sec.id)]}` : `${sec.name} · coins x${sec.coinMul}`}
              className={`flex min-h-14 flex-col items-center justify-center rounded-xl text-center transition ${on ? 'bg-cyan-400/20 ring-2 ring-cyan-400' : 'bg-space-800/60'} ${locked ? 'opacity-45' : ''} ${!locked && sec.id > reach ? 'ring-1 ring-rose-400/60' : ''}`}>
              <span className="flex items-center gap-1 font-display text-base font-bold text-white">{locked && <Lock className="h-3.5 w-3.5" />}{sec.id}</span>
              <span className="flex" aria-label={`${stars} stars`}>
                {[0, 1, 2].map((i) => <Star key={i} className={`h-3 w-3 ${i < stars ? 'fill-amber-300 text-amber-300' : 'text-slate-600'}`} />)}
              </span>
            </button>
          )
        })}
      </div>
      <p className="mt-1 text-xs text-slate-400">
        {SECTORS[save.sector - 1].name}{save.sector > 1 ? `: faster, more traps, coins x${SECTORS[save.sector - 1].coinMul}` : ': the easy field'}
        {save.unlockedSectors < 5 && ` · Rocket upgrades unlock more sectors`}
      </p>
    </div>
  )
}

function BestLine({ save }: { save: Save }) {
  const b = save.best[save.sector]
  if (!b) return null
  return <p className="mt-3 text-center text-xs text-slate-400">Best in sector {save.sector}: {b.score.toLocaleString()}</p>
}
