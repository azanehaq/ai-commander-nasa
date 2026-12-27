import { Check, Clapperboard, Coins, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/kit'
import { sfx, unlockAudio } from '../audio/sound'
import curves from '../data/curves.json'
import { Engine, type Sound, type SoundDetail } from '../game/engine'
import type { MissionProgress } from '../game/missions'
import { draw, prewarm } from '../game/renderer'
import { runConfig, type RunSetup, type RunStats } from '../game/run'
import type { Curve } from '../game/signal'
import { REVIVE_COINS, REVIVE_LIVES, REWARDED_GAP_SECONDS } from '../game/tuning'
import { canOfferRewarded, isAdBusy, setGameplay, showAd, watchPlatform } from '../platform/crazygames'

const SOUNDS: Record<Sound, (d: SoundDetail) => void> = {
  perfect: (d) => sfx.hit(typeof d === 'number' ? d : 1, true), good: (d) => sfx.hit(typeof d === 'number' ? d : 1, false),
  miss: sfx.deploy, wrong: (d) => sfx.trap(typeof d === 'string' ? d : 'none'), over: sfx.failure, complete: sfx.success,
  slow: sfx.scan, bonus: sfx.go, whoosh: sfx.whoosh, mission: sfx.mission,
}
const FREEZE_MS = 60
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

let lastAdOfferAt = -Infinity // the ad revive is a special chance, not something offered after every lost run

const END_DELAY_MS = 1400 // let the last feedback show before the results screen

/** The out-of-lives dialog. `ad`: an ad can be offered, has just failed, or was never an option. */
interface Offer { ad: 'yes' | 'failed' | 'no' }

export function Observe({ setup, sound, shake, coins, onSpend, onToggleSound, onDone }: {
  setup: RunSetup; sound: boolean; shake: boolean; onToggleSound: () => void
  coins: number; onSpend: (coins: number) => boolean // pays from the save; false if there is not enough
  onDone: (stats: RunStats, adOffered: boolean) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gameRef = useRef<Engine | null>(null)
  const doneRef = useRef(onDone)
  const shakeRef = useRef(shake)
  shakeRef.current = shake
  const price = REVIVE_COINS[setup.sector - 1]
  const canPayRef = useRef(false)
  canPayRef.current = coins >= price
  doneRef.current = onDone
  const [slowLabel, setSlowLabel] = useState('')
  const [missions, setMissions] = useState<MissionProgress[]>([])
  const [offer, setOffer] = useState<Offer | null>(null)
  const loopRef = useRef({ revive: () => {}, finish: () => {} })

  // The game loop lives here, outside React rendering.
  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d', { alpha: false })!
    let w = 0, h = 0, raf = 0, last = performance.now(), overAt = 0, paused = false, label = '', missionKey = '', freezeUntil = 0
    let seenHit: unknown = null, offered = false, adOffered = false, choosing = false
    const reduce = reducedMotion()
    const game = new Engine(curves as Curve[], runConfig(setup), (s, d) => SOUNDS[s](d))
    gameRef.current = game
    if (import.meta.env.DEV) Object.assign(window, { __transit: game })

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (w && h) prewarm(ctx, w, h, game)
    }

    const slowText = () => game.slowing ? `SLOW ${game.slowLeft.toFixed(1)}s`
      : game.slowCharges <= 0 ? 'SLOW 0' : game.slowCooldown > 0 ? `SLOW ${Math.ceil(game.slowCooldown)}s` : `SLOW x${game.slowCharges}`

    const finish = () => {
      choosing = false
      doneRef.current({
        survived: game.over === 'complete', score: game.score, hits: game.hits, perfects: game.perfects,
        planetsSeen: game.planetsSeen, wrongTaps: game.wrongTaps, accuracy: game.accuracy, bestCombo: game.bestCombo,
        outsmarted: game.outsmarted, found: game.found,
        livesLeft: game.lives, slowUsed: game.slowUsed, predicted: game.predicted, wrongKinds: { ...game.wrongKinds },
      }, adOffered)
    }
    const revive = () => {
      if (!game.revive(REVIVE_LIVES)) return
      overAt = 0
      choosing = false
      paused = true // the player continues with a tap when ready
    }
    loopRef.current = { revive, finish }
    /** One offer per run, only when out of lives, and only if there is a way to take it. */
    const reviveOffer = (): Offer | null => {
      if (game.over !== 'lost' || offered || setup.mode === 'practice') return null
      const ad = canOfferRewarded(REWARDED_GAP_SECONDS) && performance.now() - lastAdOfferAt > REWARDED_GAP_SECONDS * 1000
      return ad || canPayRef.current ? { ad: ad ? 'yes' : 'no' } : null
    }

    const syncMissions = () => {
      if (!game.missions.length) return
      const ms = game.missionStatus()
      const key = ms.map((m) => `${m.current}:${m.status}`).join('|')
      if (key !== missionKey) { missionKey = key; setMissions(ms) }
    }
    syncMissions()

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now
      // Freeze-frame: hold the game for a moment after a PERFECT (not with reduced motion)
      if (game.lastHit !== seenHit) {
        seenHit = game.lastHit
        if (game.lastHit?.perfect && !reduce) freezeUntil = now + FREEZE_MS
      }
      if (!paused && now >= freezeUntil) game.update(dt)
      if (game.over) {
        if (!overAt) { overAt = now; setGameplay(false) }
        else if (now - overAt > END_DELAY_MS && overAt > 0) {
          overAt = -1
          const next = reviveOffer()
          if (next) {
            offered = choosing = true
            if (next.ad === 'yes') { adOffered = true; lastAdOfferAt = performance.now() }
            setOffer(next)
          } else finish()
        }
      }
      if (w && h) draw(ctx, w, h, game, { paused, shake: shakeRef.current && !reduce })
      const next = slowText()
      if (next !== label) { label = next; setSlowLabel(next) }
      syncMissions()
    }

    const press = (stamp: number) => {
      unlockAudio()
      if (isAdBusy()) return
      if (paused) { paused = false; last = performance.now(); setGameplay(true); return }
      // Judge the moment of the tap, not the moment of the next frame.
      game.tap(Math.max(-0.05, Math.min(0.05, (stamp - last) / 1000)))
    }
    const onPointer = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0) return
      e.preventDefault()
      press(e.timeStamp)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || choosing || isAdBusy()) return
      if (e.code === 'Space') { e.preventDefault(); press(e.timeStamp) }
      else if (e.code === 'KeyS' && !paused) game.slow()
      else if (e.code === 'Escape' || e.code === 'KeyP') { if (!game.over) { paused = !paused; setGameplay(!paused) } }
    }
    // Tab switches pause the game but are not reported: the platform tracks those itself
    const onHide = () => { if (document.hidden && !game.over) paused = true }
    const offAds = watchPlatform(() => { if (isAdBusy() && !game.over) { paused = true; setGameplay(false) } })
    const noMenu = (e: Event) => e.preventDefault()

    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    canvas.addEventListener('pointerdown', onPointer)
    canvas.addEventListener('pointerup', unlockAudio) // iOS only unlocks sound when the finger lifts
    canvas.addEventListener('contextmenu', noMenu)
    window.addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', onHide)
    raf = requestAnimationFrame(frame)
    setGameplay(true)
    return () => {
      setGameplay(false)
      offAds()
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.removeEventListener('pointerdown', onPointer)
      canvas.removeEventListener('pointerup', unlockAudio)
      canvas.removeEventListener('contextmenu', noMenu)
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [setup])

  const watch = async () => {
    if (await showAd('rewarded')) { setOffer(null); loopRef.current.revive() } else setOffer({ ad: 'failed' })
  }
  const pay = () => {
    if (!onSpend(price)) return
    sfx.sparkle()
    setOffer(null)
    loopRef.current.revive()
  }
  const slowReady = slowLabel.startsWith('SLOW x')
  return (
    <main className="play-root">
      <canvas ref={canvasRef} className="play-canvas" aria-label="Tap when a planet dip reaches the line" />
      <button type="button" className="play-mute"
        onClick={(e) => { e.currentTarget.blur(); onToggleSound() }}>
        {sound ? 'Sound on' : 'Sound off'}
      </button>
      {missions.length > 0 && (
        <ul className="play-missions" aria-label="Run missions">
          {missions.map(({ mission, current, target, status }) => (
            <li key={mission.id} className={`play-mission ${status}`}>
              {status === 'done' ? <Check className="h-3 w-3 shrink-0" aria-hidden />
                : status === 'fail' ? <X className="h-3 w-3 shrink-0" aria-hidden />
                : <span className="play-mission-dot" aria-hidden />}
              <span className="truncate">{mission.short}</span>
              {!mission.hold && status === 'active' && (
                <span className="tabular-nums opacity-80">{Math.min(current, target)}/{target}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      <button type="button" className={`play-slow ${slowReady ? 'ready' : ''}`} aria-label="Slow motion (S key)"
        onPointerDown={(e) => { e.preventDefault(); unlockAudio(); gameRef.current?.slow() }}>
        {slowLabel}<span className="play-slow-key">S</span>
      </button>
      {offer && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Out of battery">
          <div className="glass w-full max-w-sm rounded-2xl p-5 text-center">
            <h2 className="font-display text-xl font-black text-white">OUT OF BATTERY</h2>
            <p className="mt-1 text-sm text-slate-300" role="status">
              {offer.ad === 'failed' ? 'No ad available right now. Try again later.' : `Keep playing this run with ${REVIVE_LIVES} lives. Once per run.`}
            </p>
            <div className="mt-4 grid gap-2">
              <Button silent disabled={coins < price} onClick={pay}><Coins className="h-5 w-5" /> REVIVE · {price} COINS</Button>
              {offer.ad === 'yes' && <Button onClick={() => void watch()}><Clapperboard className="h-5 w-5" /> REVIVE · WATCH AD</Button>}
              <Button onClick={() => loopRef.current.finish()}>SEE RESULTS</Button>
            </div>
            <p className="mt-3 text-xs text-slate-400">You have {coins} coins{coins < price ? `, ${price - coins} short` : ''}.</p>
          </div>
        </div>
      )}
    </main>
  )
}
