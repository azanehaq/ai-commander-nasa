import { useEffect, useRef, useState } from 'react'
import { setSoundEnabled, sfx, unlockAudio } from '../audio/sound'
import curves from '../data/curves.json'
import { Engine, type Sound } from '../game/engine'
import { draw } from '../game/renderer'
import type { Curve } from '../game/signal'

const SAVE_KEY = 'transit-save-v1'
interface Save { best: number; taught: boolean; sound: boolean }
interface Summary { won: boolean; score: number; best: number; isBest: boolean; hits: number; seen: number; perfects: number; bestCombo: number }

function loadSave(): Save {
  const fresh: Save = { best: 0, taught: false, sound: true }
  try {
    return { ...fresh, ...(JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') as Partial<Save>) }
  } catch {
    return fresh
  }
}

function persist(save: Save) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)) } catch { /* storage blocked */ }
}

const SOUNDS: Record<Sound, () => void> = {
  perfect: sfx.select, good: sfx.click, miss: sfx.deploy, wrong: sfx.error, over: sfx.failure, complete: sfx.success,
}

const RETRY_LOCK_MS = 400 // ignores a leftover tap from the run that just ended

export function Play() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [save] = useState(loadSave) // one mutable object for the whole session
  const [summary, setSummary] = useState<Summary | null>(null)
  const [sound, setSound] = useState(save.sound)

  useEffect(() => {
    setSoundEnabled(sound)
    save.sound = sound
    persist(save)
  }, [sound, save])

  // The game loop lives here, outside React rendering. React only shows the game-over panel.
  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d', { alpha: false })!
    let w = 0, h = 0, raf = 0, last = 0, overAt = 0, paused = false

    const newGame = () => {
      const g = new Engine(curves as Curve[], {
        seed: (Math.random() * 2 ** 32) >>> 0,
        teach: !save.taught,
        onSound: (s) => SOUNDS[s](),
      })
      overAt = 0
      last = performance.now()
      setSummary(null)
      if (import.meta.env.DEV) Object.assign(window, { __transit: g })
      return g
    }
    let game = newGame()

    const finish = (now: number) => {
      overAt = now
      const isBest = game.score > save.best
      save.best = Math.max(save.best, game.score)
      save.taught = true
      persist(save)
      setSummary({
        won: game.over === 'complete', score: game.score, best: save.best, isBest, hits: game.hits,
        seen: game.planetsSeen, perfects: game.perfects, bestCombo: game.bestCombo,
      })
    }

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      w = canvas.clientWidth
      h = canvas.clientHeight
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now
      if (!paused) game.update(dt)
      if (game.over && !overAt) finish(now)
      if (w && h) draw(ctx, w, h, game, paused)
    }

    const press = (stamp: number) => {
      unlockAudio()
      if (paused) { paused = false; last = performance.now(); return }
      if (game.over) {
        if (overAt && performance.now() - overAt > RETRY_LOCK_MS) game = newGame()
        return
      }
      // Judge the moment of the tap, not the moment of the next frame.
      game.tap(Math.max(-0.05, Math.min(0.05, (stamp - last) / 1000)))
    }
    const onPointer = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0) return
      e.preventDefault()
      press(e.timeStamp)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return
      e.preventDefault()
      if (!e.repeat) press(e.timeStamp)
    }
    const onHide = () => { if (document.hidden && !game.over) paused = true }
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
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      canvas.removeEventListener('pointerdown', onPointer)
      canvas.removeEventListener('pointerup', unlockAudio)
      canvas.removeEventListener('contextmenu', noMenu)
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [save])

  return (
    <main className="play-root">
      <canvas ref={canvasRef} className="play-canvas" aria-label="Tap when a planet dip reaches the line" />
      <button type="button" className="play-mute"
        onClick={(e) => { e.currentTarget.blur(); setSound((s) => !s) }}>
        {sound ? 'Sound on' : 'Sound off'}
      </button>
      {summary && (
        <div className="play-over" role="status">
          <div className="play-over-title">{summary.won ? 'RUN COMPLETE' : 'OUT OF LIVES'}</div>
          <div className="play-over-score">{summary.score}</div>
          <div>{summary.isBest ? 'New best!' : `Best ${summary.best}`}</div>
          <div className="play-over-stats">
            {summary.hits} of {summary.seen} planets · {summary.perfects} perfect · best streak {summary.bestCombo}
          </div>
          <div className="play-over-retry">TAP OR PRESS SPACE TO RETRY</div>
          <p className="play-over-credit">
            Planet and eclipse dip shapes are real data from the Kepler mission, via the NASA Exoplanet Archive and MAST.
            Depths are rescaled; timing, glitches, starspots, flares and added noise are simulated.
            Not affiliated with or endorsed by NASA.
          </p>
        </div>
      )}
    </main>
  )
}
