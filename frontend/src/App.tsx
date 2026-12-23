// AI Commander: Planet Hunter. Loop: HANGAR -> LAUNCH -> OBSERVE -> RESULTS -> HANGAR.
// First visit skips the hangar: starter telescope launches straight into a practice run.
import { useCallback, useEffect, useState } from 'react'
import { setSoundEnabled } from './audio/sound'
import { Starfield } from './components/Starfield'
import { reward, type LaunchMod, type RunSetup, type RunStats } from './game/run'
import { loadSave, rankFor, writeSave, type Save } from './game/save'
import { Hangar } from './screens/Hangar'
import { LaunchSeq } from './screens/LaunchSeq'
import { Observe } from './screens/Observe'
import { RunResults, type RunReport } from './screens/RunResults'

type View =
  | { screen: 'hangar' }
  | { screen: 'launch'; setup: RunSetup }
  | { screen: 'observe'; setup: RunSetup }
  | { screen: 'results'; setup: RunSetup; report: RunReport }

const newSeed = () => (Math.random() * 2 ** 32) >>> 0

function makeSetup(save: Save): RunSetup {
  const first = !save.firstRunDone
  return {
    loadout: { ...save.equipped },
    sector: first ? 1 : save.sector,
    teach: first,
    aiHints: save.runs >= 1, // AI Scientist joins from the 2nd run
    launch: null,
    seed: newSeed(),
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

  const launched = (setup: RunSetup, mod: LaunchMod) => setView({ screen: 'observe', setup: { ...setup, launch: mod } })

  const finished = (setup: RunSetup, stats: RunStats) => {
    const firstRun = !save.firstRunDone
    const r = reward(stats, setup, firstRun)
    const prev = save.best[setup.sector]
    const isBest = !prev || stats.score > prev.score
    const careerAfter = save.careerScore + stats.score
    const next: Save = {
      ...save,
      coins: save.coins + r.coins,
      runs: save.runs + 1,
      firstRunDone: true,
      careerScore: careerAfter,
      rank: rankFor(careerAfter).name,
      best: { ...save.best, [setup.sector]: { score: Math.max(prev?.score ?? 0, stats.score), stars: Math.max(prev?.stars ?? 0, r.stars) } },
    }
    update(next, true)
    setView({ screen: 'results', setup, report: { stats, reward: r, sector: setup.sector, isBest, careerBefore: save.careerScore, careerAfter, firstRun } })
  }

  switch (view.screen) {
    case 'hangar':
      return <><Starfield /><Hangar save={save} onChange={update} onLaunch={launch} onToggleSound={toggleSound} onToggleShake={toggleShake} /></>
    case 'launch':
      return <><Starfield /><LaunchSeq key={view.setup.seed} loadout={view.setup.loadout} seed={view.setup.seed}
        allowEvent={!view.setup.teach} onDone={(mod) => launched(view.setup, mod)} /></>
    case 'observe':
      return <Observe setup={view.setup} sound={save.settings.sound} shake={save.settings.shake} onToggleSound={toggleSound} onDone={(stats) => finished(view.setup, stats)} />
    case 'results':
      return <><Starfield /><RunResults report={view.report} coins={save.coins}
        onUpgrade={() => setView({ screen: 'hangar' })}
        onAgain={() => setView({ screen: 'launch', setup: { ...makeSetup(save), loadout: { ...view.setup.loadout }, sector: view.setup.sector } })} /></>
  }
}
