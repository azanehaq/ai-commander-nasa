// AI Commander: Planet Hunter. Loop: HANGAR -> LAUNCH -> OBSERVE -> RESULTS -> HANGAR.
// First visit skips the hangar: starter telescope launches straight into a practice run.
import { useCallback, useEffect, useState } from 'react'
import { setSoundEnabled } from './audio/sound'
import { Starfield } from './components/Starfield'
import { pickRoster } from './game/album'
import { daySeed, nextStreak, today } from './game/daily'
import { settle, type RunReport } from './game/progress'
import { makeRng } from './game/rng'
import type { LaunchMod, RunMode, RunSetup, RunStats } from './game/run'
import { loadSave, writeSave, type Save } from './game/save'
import { DAILY_SECTOR, FIRST_ROSTER, ROSTER_SIZE } from './game/tuning'
import { Hangar } from './screens/Hangar'
import { LaunchSeq } from './screens/LaunchSeq'
import { Observe } from './screens/Observe'
import { RunResults } from './screens/RunResults'

type View =
  | { screen: 'hangar' }
  | { screen: 'launch'; setup: RunSetup }
  | { screen: 'observe'; setup: RunSetup }
  | { screen: 'results'; setup: RunSetup; report: RunReport }

const newSeed = () => (Math.random() * 2 ** 32) >>> 0

function makeSetup(save: Save, sector = save.sector): RunSetup {
  const first = !save.firstRunDone
  const seed = newSeed()
  const s = first ? 1 : sector
  // Run 1 uses only clear (common) planets so a new player collects a few cards straight away
  const roster = pickRoster(makeRng(seed ^ 0x9e3779b9), s, first ? FIRST_ROSTER : ROSTER_SIZE, (k) => !!save.album[k], first)
  return {
    loadout: { ...save.equipped }, sector: s, teach: first,
    aiHints: save.runs >= 1, // AI Scientist joins from the 2nd run
    launch: null, seed, mode: 'normal', roster,
  }
}

/** Today's Daily Star: same seed, sector and planets for every player; only the loadout is the player's own. */
function dailySetup(save: Save, mode: RunMode): RunSetup {
  const day = today()
  const seed = daySeed(day)
  return {
    loadout: { ...save.equipped }, sector: DAILY_SECTOR, teach: false, aiHints: save.runs >= 1, launch: null,
    seed, mode, day, roster: pickRoster(makeRng(seed ^ 0x9e3779b9), DAILY_SECTOR, ROSTER_SIZE, () => true),
  }
}

export default function App() {
  const [save, setSave] = useState<Save>(loadSave)
  const [view, setView] = useState<View>(() => (save.firstRunDone ? { screen: 'hangar' } : { screen: 'launch', setup: makeSetup(save) }))

  useEffect(() => { setSoundEnabled(save.settings.sound) }, [save.settings.sound])

  const update = useCallback((next: Save, persist = false) => {
    setSave(next)
    if (persist) writeSave(next)
  }, [])

  const toggleSound = () => update({ ...save, settings: { ...save.settings, sound: !save.settings.sound } }, true)
  const toggleShake = () => update({ ...save, settings: { ...save.settings, shake: !save.settings.shake } }, true)
  const launch = () => setView({ screen: 'launch', setup: makeSetup(save) })
  const launchDaily = () => {
    if (save.daily.lastPlayed === today()) { setView({ screen: 'launch', setup: dailySetup(save, 'practice') }); return }
    // The attempt (and streak) counts as soon as it starts, so quitting cannot buy a second try
    const streak = nextStreak(save.daily)
    update({ ...save, daily: { ...save.daily, lastPlayed: today(), streak, bestStreak: Math.max(save.daily.bestStreak, streak) } }, true)
    setView({ screen: 'launch', setup: dailySetup(save, 'daily') })
  }

  const launched = (setup: RunSetup, mod: LaunchMod) => setView({ screen: 'observe', setup: { ...setup, launch: mod } })

  const finished = (setup: RunSetup, stats: RunStats) => {
    const { save: next, report } = settle(save, setup, stats, today())
    update(next, true)
    setView({ screen: 'results', setup, report })
  }
  const seenCards = (kois: string[]) => {
    const album = { ...save.album }
    for (const k of kois) if (album[k] && !album[k].seen) album[k] = { ...album[k], seen: true }
    update({ ...save, album }, true)
  }

  switch (view.screen) {
    case 'hangar':
      return <><Starfield /><Hangar save={save} onChange={update} onLaunch={launch} onDaily={launchDaily} onSeen={seenCards}
        onToggleSound={toggleSound} onToggleShake={toggleShake} /></>
    case 'launch':
      return <><Starfield /><LaunchSeq key={view.setup.seed + view.setup.mode} loadout={view.setup.loadout} seed={view.setup.seed}
        allowEvent={!view.setup.teach && view.setup.mode === 'normal'} onDone={(mod) => launched(view.setup, mod)} /></>
    case 'observe':
      return <Observe setup={view.setup} sound={save.settings.sound} shake={save.settings.shake} onToggleSound={toggleSound} onDone={(stats) => finished(view.setup, stats)} />
    case 'results':
      return <><Starfield /><RunResults report={view.report} coins={save.coins}
        onUpgrade={() => setView({ screen: 'hangar' })}
        onAgain={() => view.setup.mode === 'normal'
          ? setView({ screen: 'launch', setup: { ...makeSetup(save, view.setup.sector), loadout: { ...view.setup.loadout } } })
          : launchDaily()} /></>
  }
}
