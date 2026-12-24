import { useEffect, useRef, useState } from 'react'
import { sfx, unlockAudio } from '../audio/sound'
import curves from '../data/curves.json'
import { Engine, type Sound, type SoundDetail } from '../game/engine'
import { draw, prewarm } from '../game/renderer'
import { runConfig, type RunSetup, type RunStats } from '../game/run'
import type { Curve } from '../game/signal'

const SOUNDS: Record<Sound, (d: SoundDetail) => void> = {
  perfect: (d) => sfx.hit(typeof d === 'number' ? d : 1, true), good: (d) => sfx.hit(typeof d === 'number' ? d : 1, false),
  miss: sfx.deploy, wrong: (d) => sfx.trap(typeof d === 'string' ? d : 'none'), over: sfx.failure, complete: sfx.success,
  slow: sfx.scan, bonus: sfx.go, whoosh: sfx.whoosh,
}
const FREEZE_MS = 60
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

const END_DELAY_MS = 1400 // let the last feedback show before the results screen

export function Observe({ setup, sound, shake, onToggleSound, onDone }: {
  setup: RunSetup; sound: boolean; shake: boolean; onToggleSound: () => void; onDone: (stats: RunStats) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gameRef = useRef<Engine | null>(null)
  const doneRef = useRef(onDone)
  const shakeRef = useRef(shake)
  shakeRef.current = shake
  doneRef.current = onDone
  const [slowLabel, setSlowLabel] = useState('')

  // The game loop lives here, outside React rendering.
  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d', { alpha: false })!
    let w = 0, h = 0, raf = 0, last = performance.now(), overAt = 0, paused = false, label = '', freezeUntil = 0
    let seenHit: unknown = null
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
        if (!overAt) overAt = now
        else if (now - overAt > END_DELAY_MS && overAt > 0) {
          overAt = -1
          doneRef.current({
            survived: game.over === 'complete', score: game.score, hits: game.hits, perfects: game.perfects,
            planetsSeen: game.planetsSeen, wrongTaps: game.wrongTaps, accuracy: game.accuracy, bestCombo: game.bestCombo,
            outsmarted: game.outsmarted, found: game.found,
          })
        }
      }
      if (w && h) draw(ctx, w, h, game, { paused, shake: shakeRef.current && !reduce })
      const next = slowText()
      if (next !== label) { label = next; setSlowLabel(next) }
    }

    const press = (stamp: number) => {
      unlockAudio()
      if (paused) { paused = false; last = performance.now(); return }
      // Judge the moment of the tap, not the moment of the next frame.
      game.tap(Math.max(-0.05, Math.min(0.05, (stamp - last) / 1000)))
    }
    const onPointer = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0) return
      e.preventDefault()
      press(e.timeStamp)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return
      if (e.code === 'Space') { e.preventDefault(); press(e.timeStamp) }
      else if (e.code === 'KeyS' && !paused) game.slow()
      else if (e.code === 'Escape' || e.code === 'KeyP') paused = !game.over && !paused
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
  }, [setup])

  const slowReady = slowLabel.startsWith('SLOW x')
  return (
    <main className="play-root">
      <canvas ref={canvasRef} className="play-canvas" aria-label="Tap when a planet dip reaches the line" />
      <button type="button" className="play-mute"
        onClick={(e) => { e.currentTarget.blur(); onToggleSound() }}>
        {sound ? 'Sound on' : 'Sound off'}
      </button>
      <button type="button" className={`play-slow ${slowReady ? 'ready' : ''}`} aria-label="Slow motion (S key)"
        onPointerDown={(e) => { e.preventDefault(); unlockAudio(); gameRef.current?.slow() }}>
        {slowLabel}<span className="play-slow-key">S</span>
      </button>
    </main>
  )
}
