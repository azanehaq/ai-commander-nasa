// The hangar's home tab: everything there is to do today, one tap away.
import { BookOpen, CalendarRange, CheckCircle2, ChevronRight, Circle, Coins, Gift, Map as MapIcon, Target, Trophy, Wrench } from 'lucide-react'
import { sfx } from '../audio/sound'
import { DailyCard } from '../components/DailyCard'
import { Button, Panel } from '../components/kit'
import { Sparkle } from '../components/Sparkle'
import { ACHIEVEMENTS } from '../game/achievements'
import { PLANETS } from '../game/album'
import { NODES, starsTotal } from '../game/campaign'
import { daysToNextWeek } from '../game/daily'
import { dailyProgress, rollDay } from '../game/dailyMissions'
import { evaluate, price, SLOT_INFO } from '../game/parts'
import type { Save } from '../game/save'
import { CHEST_COINS, CHEST_XP, NODE_MODS, SLOTS, WEEKLY_COINS, type Slot } from '../game/tuning'
import { weeklyEvent } from '../game/weekly'
import { MOD_ICON, Stars } from './StarMap'

export function MissionControl({ save, blocked, chestBurst, onDaily, onWeekly, onChest, onAlbum, onAchievements, onMap, onShop }: {
  save: Save; blocked: string | null // why no run can start with this loadout
  chestBurst: number
  onDaily: () => void; onWeekly: () => void; onChest: () => void; onAlbum: () => void; onAchievements: () => void; onMap: () => void; onShop: (slot: Slot) => void
}) {
  const today = dailyProgress(rollDay(save))
  const event = weeklyEvent()
  const best = save.weekly.week === event.week ? save.weekly : null
  const days = daysToNextWeek()
  const cards = Object.keys(save.album).length
  const unseen = Object.values(save.album).filter((c) => !c.seen).length
  // The cheapest part that still flies with the rest of the loadout
  const upgrade = SLOTS.map((slot) => ({ slot, tier: save.owned[slot] + 1, cost: price(slot, save.owned[slot] + 1) }))
    .filter((o) => o.cost !== undefined && evaluate({ ...save.equipped, [o.slot]: o.tier }).ready).sort((a, b) => a.cost - b.cost)[0]
  const tile = 'relative flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-2xl border border-cyan-300/20 bg-space-800/70 p-2 text-cyan-100 hover:bg-cyan-400/10'
  return (
    <section aria-label="Mission Control" className="grid gap-2.5 sm:grid-cols-2 [&>*]:min-w-0">
      <DailyCard save={save} disabled={blocked} onPlay={onDaily} />

      <Panel className="relative p-3">
        <Sparkle burst={chestBurst} />
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-1.5 font-display text-sm font-bold text-white"><Target className="h-4 w-4 text-cyan-300" />DAILY MISSIONS</h2>
          <span className="text-xs font-bold tabular-nums text-slate-300">{today.done}/3</span>
        </div>
        <ul className="mt-1.5 space-y-1">
          {today.list.map((m) => (
            <li key={m.kind} className="flex items-center gap-2 text-xs">
              {m.current >= m.target ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" aria-label="Done" /> : <Circle className="h-4 w-4 shrink-0 text-slate-600" aria-label="Open" />}
              <span className={`min-w-0 flex-1 truncate ${m.current >= m.target ? 'text-emerald-100' : 'text-slate-200'}`}>{m.label}</span>
              <span className="shrink-0 tabular-nums text-slate-400">{m.current.toLocaleString('en-US')}/{m.target.toLocaleString('en-US')}</span>
            </li>
          ))}
        </ul>
        {today.claimed ? <p className="mt-2 text-center text-xs font-semibold text-emerald-200" role="status">Chest opened. New missions tomorrow!</p>
          : (
            <Button variant={today.ready ? 'amber' : 'ghost'} silent disabled={!today.ready} onClick={onChest} className={`mt-2 w-full !py-2 ${today.ready ? 'next-action' : ''}`}>
              <Gift className="h-4 w-4" />{today.ready ? 'OPEN CHEST' : 'CHEST'} · +{CHEST_COINS} <Coins className="h-4 w-4" /> +{CHEST_XP} XP
            </Button>
          )}
      </Panel>

      <Panel className="p-3">
        <div className="flex items-center gap-2">
          <CalendarRange className="h-5 w-5 shrink-0 text-fuchsia-300" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-display text-sm font-bold text-white">WEEKLY: {event.name.toUpperCase()}</h2>
            <div className="text-xs text-slate-400">{days} day{days === 1 ? '' : 's'} left · same star for everyone</div>
          </div>
          <Stars n={best?.stars ?? 0} className="h-4 w-4" />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {event.mods.map((m) => { const I = MOD_ICON[m]; return <span key={m} className="flex items-center gap-1 rounded-full bg-fuchsia-400/15 px-2 py-0.5 text-xs font-semibold text-fuchsia-100"><I className="h-3.5 w-3.5" />{NODE_MODS[m].name}</span> })}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span className="min-w-0 flex-1 text-xs text-slate-300">{best?.score ? <>Best: <b className="tabular-nums text-white">{best.score.toLocaleString()}</b></> : `First clear: +${WEEKLY_COINS} coins`}</span>
          <Button variant={best?.stars ? 'ghost' : 'primary'} className="!py-2" disabled={!!blocked} title={blocked ?? undefined} onClick={onWeekly}>{best?.score ? 'TRY AGAIN' : 'PLAY'}</Button>
        </div>
      </Panel>

      <div className="grid gap-2.5">
        {upgrade && (
          <button onClick={() => { sfx.click(); onShop(upgrade.slot) }} className="glass flex min-h-14 items-center gap-3 rounded-2xl p-3 text-left hover:brightness-125">
            <Wrench className="h-5 w-5 shrink-0 text-amber-300" />
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-sm font-bold text-white">{SLOT_INFO[upgrade.slot].short[upgrade.tier]}</div>
              <div className="truncate text-xs text-slate-400">{save.coins >= upgrade.cost ? <b className="text-amber-200">Ready to buy</b> : `${upgrade.cost - save.coins} coins to go`} · {SLOT_INFO[upgrade.slot].does}</div>
              <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-slate-700"><span className="block h-full rounded-full bg-amber-400" style={{ width: `${Math.min(100, (100 * save.coins) / upgrade.cost)}%` }} /></span>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-500" />
          </button>
        )}
        <div className="grid grid-cols-3 gap-2.5">
          <button className={tile} onClick={() => { sfx.click(); onAlbum() }} aria-label={`Planet album, ${cards} of ${PLANETS.length} cards${unseen ? `, ${unseen} new` : ''}`}>
            {unseen > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-amber-400 px-1.5 py-0.5 text-[11px] font-black text-space-900">NEW {unseen}</span>}
            <BookOpen className="h-5 w-5" /><span className="font-display text-xs font-bold">ALBUM</span><Count n={cards} of={PLANETS.length} />
          </button>
          <button className={tile} onClick={() => { sfx.click(); onAchievements() }} aria-label={`Achievements, ${save.achievements.length} of ${ACHIEVEMENTS.length}`}>
            <Trophy className="h-5 w-5" /><span className="font-display text-xs font-bold">TROPHIES</span><Count n={save.achievements.length} of={ACHIEVEMENTS.length} />
          </button>
          <button className={tile} onClick={() => { sfx.click(); onMap() }} aria-label={`Star map, ${starsTotal(save)} of ${NODES.length * 3} stars`}>
            <MapIcon className="h-5 w-5" /><span className="font-display text-xs font-bold">MAP</span><Count n={starsTotal(save)} of={NODES.length * 3} />
          </button>
        </div>
      </div>
    </section>
  )
}

const Count = ({ n, of }: { n: number; of: number }) => <span className="font-display text-sm font-black tabular-nums text-white">{n}<span className="text-slate-500">/{of}</span></span>
