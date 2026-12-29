// AI Commander: Planet Hunter. Loop: HANGAR -> LAUNCH -> OBSERVE -> RESULTS -> HANGAR.
// First visit skips the hangar: starter telescope launches straight into a practice run.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { setSoundEnabled } from './audio/sound'
import { NamePrompt } from './components/Commander'
import { Starfield } from './components/Starfield'
import { Toasts } from './components/Toasts'
import { award, type Achievement } from './game/achievements'
import { chosenNode, NODES } from './game/campaign'
import { nextStreak, today } from './game/daily'
import { openChest, rollDay } from './game/dailyMissions'
import type { NextGoal } from './game/nextGoal'
import { settle, type RunReport } from './game/progress'
import type { LaunchMod, RunSetup, RunStats } from './game/run'
import { dailySetup, nodeSetup, weeklySetup } from './game/setup'
import { loadSave, spend, writeSave, type Save } from './game/save'
import { REWARDED_GAP_SECONDS, type Slot } from './game/tuning'
import { canOfferRewarded, happytime, hasAccounts, isAdBusy, isPlatformMuted, showAd, watchPlatform } from './platform/crazygames'
import { Hangar } from './screens/Hangar'
import { LaunchSeq } from './screens/LaunchSeq'
import { Observe } from './screens/Observe'
import { RunResults } from './screens/RunResults'

type View =
  | { screen: 'hangar'; slot?: Slot }
  | { screen: 'launch'; setup: RunSetup }
  | { screen: 'observe'; setup: RunSetup }
  | { screen: 'results'; setup: RunSetup; report: RunReport; canDouble: boolean }

export default function App() {
  const [save, setSave] = useState<Save>(() => rollDay(loadSave()))
  const saveRef = useRef(save) // current save for code that runs after an ad
  const breakAd = useRef(false) // a midgame ad may be requested before the next run
  const [asking, setAsking] = useState<(() => void) | null>(null) // what to do once the name question is answered
  const muted = useSyncExternalStore(watchPlatform, isPlatformMuted)
  const [view, setView] = useState<View>(() => (save.firstRunDone ? { screen: 'hangar' } : { screen: 'launch', setup: nodeSetup(save, NODES[0].id) }))

  useEffect(() => { setSoundEnabled(save.settings.sound) }, [save.settings.sound])

  const [toasts, setToasts] = useState<Achievement[]>([])
  /** Every change of the save goes through here, so an achievement is paid the moment it is reached. */
  const update = useCallback((changed: Save, persist = false) => {
    const { save: next, unlocked } = award(changed)
    saveRef.current = next
    setSave(next)
    if (unlocked.length) setToasts((q) => [...q, ...unlocked])
    if (persist || unlocked.length) writeSave(next)
  }, [])
  useEffect(() => { update(saveRef.current) }, [update]) // pays old saves for what they already did

  const toggleSound = () => update({ ...save, settings: { ...save.settings, sound: !save.settings.sound } }, true)
  const toggleShake = () => update({ ...save, settings: { ...save.settings, shake: !save.settings.shake } }, true)
  /** Asks for a name once, when leaving the first results. CrazyGames players already have one. */
  const askName = (then: () => void) => {
    if (saveRef.current.nameAsked || saveRef.current.name || hasAccounts()) then()
    else setAsking(() => then)
  }
  const named = (name: string) => {
    update({ ...saveRef.current, name, nameAsked: true }, true)
    setAsking(null)
    asking?.()
  }
  /** Starts a run, with an optional ad break first. Only here: never during play or on a menu or shop button. */
  const startRun = async (go: () => void) => {
    if (isAdBusy()) return
    if (breakAd.current) { breakAd.current = false; await showAd('midgame') }
    go()
  }
  const launch = (node = chosenNode(saveRef.current).id) => startRun(() => setView({ screen: 'launch', setup: nodeSetup(saveRef.current, node) }))
  const launchDaily = () => startRun(() => {
    const save = saveRef.current
    if (save.daily.lastPlayed === today()) { setView({ screen: 'launch', setup: dailySetup(save, 'practice') }); return }
    // The attempt (and streak) counts as soon as it starts, so quitting cannot buy a second try
    const streak = nextStreak(save.daily)
    update({ ...save, daily: { ...save.daily, lastPlayed: today(), streak, bestStreak: Math.max(save.daily.bestStreak, streak) } }, true)
    setView({ screen: 'launch', setup: dailySetup(save, 'daily') })
  })

  const launchWeekly = () => startRun(() => setView({ screen: 'launch', setup: weeklySetup(saveRef.current) }))
  const chest = () => {
    const next = openChest(saveRef.current)
    if (next) update(rollDay(next), true)
    return !!next
  }

  const launched = (setup: RunSetup, mod: LaunchMod) => setView({ screen: 'observe', setup: { ...setup, launch: mod } })

  const finished = (setup: RunSetup, stats: RunStats, adOffered: boolean) => {
    const { save: next, report } = settle(rollDay(saveRef.current), setup, stats, today())
    update(next, true)
    breakAd.current = !adOffered // the platform allows a revive ad offer or a midgame ad between two runs, not both
    if (report.rankUp || report.milestone || report.bossBeaten || report.weekCleared || (report.reward.stars === 3 && setup.mode !== 'practice')) happytime()
    setView({ screen: 'results', setup, report, canDouble: report.reward.coins > 0 && canOfferRewarded(REWARDED_GAP_SECONDS) })
  }
  const payCoins = (coins: number) => {
    const next = spend(saveRef.current, coins)
    if (next) update(next, true)
    return !!next
  }
  /** Rewarded ad: pays the run's coins a second time. No reward unless the ad was watched to the end. */
  const doubleCoins = async (report: RunReport) => {
    if (!await showAd('rewarded')) return false
    breakAd.current = false // no second ad straight after this one
    update({ ...saveRef.current, coins: saveRef.current.coins + report.reward.coins }, true)
    return true
  }
  const seenCards = (kois: string[]) => {
    const album = { ...save.album }
    for (const k of kois) if (album[k] && !album[k].seen) album[k] = { ...album[k], seen: true }
    update({ ...save, album }, true)
  }

  const handleGoal = (goal: NextGoal) => {
    if (goal.kind === 'upgrade') askName(() => setView({ screen: 'hangar', slot: goal.slot }))
    else if (goal.kind === 'daily') askName(() => launchDaily())
    else if (goal.kind === 'chest') askName(() => setView({ screen: 'hangar' }))
    else askName(() => launch())
  }

  const notices = <Toasts queue={toasts} onShift={(n) => setToasts((q) => q.slice(n))} />
  switch (view.screen) {
    case 'hangar':
      return <><Starfield />{notices}<Hangar save={save} initialSlot={view.slot} onChange={update} onLaunch={launch} onDaily={launchDaily} onWeekly={launchWeekly} onChest={chest} onSeen={seenCards}
        onToggleSound={toggleSound} onToggleShake={toggleShake} /></>
    case 'launch':
      return <><Starfield /><LaunchSeq key={view.setup.seed + view.setup.mode} loadout={view.setup.loadout} paint={save.paint} seed={view.setup.seed}
        short={view.setup.teach} allowEvent={!view.setup.teach && view.setup.mode === 'normal'} missions={view.setup.missions} node={view.setup.teach ? undefined : view.setup.node}
        onDone={(mod) => launched(view.setup, mod)} /></>
    case 'observe':
      return <Observe setup={view.setup} sound={save.settings.sound && !muted} shake={save.settings.shake} onToggleSound={toggleSound}
        coins={save.coins} onSpend={payCoins} onDone={(stats, adOffered) => finished(view.setup, stats, adOffered)} />
    case 'results':
      return <><Starfield />{notices}<RunResults report={view.report} save={save} onDouble={view.canDouble ? () => doubleCoins(view.report) : undefined}
        onGoal={handleGoal}
        onUpgrade={() => askName(() => setView({ screen: 'hangar' }))}
        onAgain={() => askName(() => view.setup.mode === 'normal'
          ? launch()
          : view.setup.mode === 'weekly' ? launchWeekly() : launchDaily())} /><NamePrompt open={!!asking} onDone={named} /></>
  }
}
