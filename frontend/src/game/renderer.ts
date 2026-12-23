// Grey-box Canvas 2D drawing of the engine state. Plain shapes only.
import { GOOD, type Engine } from './engine'
import { RED_LINE, type Kind } from './signal'

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
const TONE = { good: '#4ade80', bad: '#f87171', info: '#fbbf24', ai: '#c4b5fd' } as const

const TEACH: Record<Kind, string> = {
  planet: 'PLANET: tap when it reaches the line',
  eclipse: "Crosses the red line: DON'T tap",
  spot: "Slow and wide: DON'T tap",
  spike: "Thin glitch: DON'T tap",
  flare: "Goes up: DON'T tap",
  flat: "Just noise: DON'T tap",
}

type Ctx = CanvasRenderingContext2D

export function draw(ctx: Ctx, w: number, h: number, g: Engine, paused: boolean) {
  const scanX = Math.round(w * 0.24)
  const ppu = (w - scanX) / g.lookAhead
  const fs = Math.max(13, Math.min(20, Math.min(w, h) * 0.034))
  // Reserve text rows above (score, combo, hint) and below (feedback) so they never cover the curve.
  const above = fs * 6.2, below = fs * 4 + 60 // + room for the slow-motion button
  const room = h - above - below
  const H = Math.min(room / 1.7, ppu * 1.6) // the curve uses 0.6 H above the baseline and 1.1 H below
  const base = Math.round(above + (room - 1.7 * H) / 2 + 0.6 * H)

  ctx.fillStyle = g.slowing ? '#0b1530' : '#070b1a'
  ctx.fillRect(0, 0, w, h)

  // "Too deep" line
  const redY = base + RED_LINE * H
  ctx.strokeStyle = '#b91c1c'
  ctx.lineWidth = 1.5
  ctx.setLineDash([8, 6])
  ctx.beginPath(); ctx.moveTo(0, redY); ctx.lineTo(w, redY); ctx.stroke()
  ctx.setLineDash([])
  text(ctx, 'TOO DEEP', w - 8, redY + fs * 0.85, fs * 0.75, '#ef4444', 'right')

  // Tap window + scan line
  const win = GOOD * g.speed * ppu
  ctx.fillStyle = g.t - g.lastTapAt < 0.12 ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.05)'
  ctx.fillRect(scanX - win, base - H * 0.6, win * 2, H * 1.7)
  ctx.fillStyle = '#e5e7eb'
  ctx.fillRect(scanX - 1, base - H * 0.6, 2, H * 1.7)

  // Curve: wide faint pass + thin bright pass. The unread part (right) is dimmer.
  ctx.lineJoin = 'round'
  trace(ctx, g, 0, scanX, scanX, ppu, base, H)
  ctx.strokeStyle = 'rgba(125,211,252,0.22)'; ctx.lineWidth = 7; ctx.stroke()
  ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 2.5; ctx.stroke()
  trace(ctx, g, scanX, w, scanX, ppu, base, H)
  ctx.strokeStyle = '#93a4bd'; ctx.lineWidth = 2.5; ctx.stroke()
  disc(ctx, scanX, base + g.valueAt(g.pos) * H, 6, '#ffffff')

  // Markers on judged events; in the first run, a hint on the next upcoming one
  let hinted = !(g.teach && g.t < g.practiceSeconds + 2)
  const teaching = !hinted
  for (const e of g.events) {
    const x = scanX + (e.center - g.pos) * ppu
    if (e.resolved) {
      const color = e.resolved === 'hit' ? TONE.good : e.resolved === 'wrong' ? TONE.bad : TONE.info
      disc(ctx, x, base - H * 0.16, 5, color)
    } else if (!hinted && e.center > g.pos - 0.1) {
      hinted = true
      if (x > w + ppu * 0.3) continue
      const size = fs * 0.95
      ctx.font = `700 ${size}px ${FONT}`
      const half = ctx.measureText(TEACH[e.kind]).width / 2
      text(ctx, TEACH[e.kind], Math.max(half + 8, Math.min(w - half - 8, x)), base - H * 0.6 - fs, size,
        e.kind === 'planet' ? TONE.good : TONE.bad, 'center')
    }
  }

  // HUD
  ctx.fillStyle = '#1f2937'; ctx.fillRect(0, 0, w, 4)
  ctx.fillStyle = '#7dd3fc'; ctx.fillRect(0, 0, (w * g.t) / g.runSeconds, 4)
  const top = fs * 2
  for (let i = 0; i < g.maxLives; i++) disc(ctx, 20 + i * 22, top, 7, i < g.lives ? '#f87171' : '#374151')
  text(ctx, String(g.score), w / 2, top, fs * 1.9, '#ffffff', 'center')
  if (g.combo > 0) {
    text(ctx, `x${g.multiplier}  (${g.combo} in a row)`, w / 2, top + fs * 1.8, fs, g.multiplier > 1 ? TONE.good : '#9ca3af', 'center')
  }
  if (g.safe) text(ctx, `PRACTICE ${Math.ceil(g.practiceSeconds - g.t)}s`, 12, top + fs * 1.8, fs * 0.85, '#9ca3af', 'left')
  else text(ctx, `SECTOR ${g.sector.id}`, 12, top + fs * 1.8, fs * 0.75, '#64748b', 'left')

  // AI Scientist: one-line bubble above the next hinted dip (real CNN score of that Kepler curve)
  const hint = teaching ? null : g.activeHint
  if (hint?.hint) {
    const x = scanX + (hint.center - g.pos) * ppu
    const say = hint.hint.planet ? 'Looks like a planet!' : 'Probably nothing'
    const msg = `AI: ${say} (${Math.round(hint.hint.score * 100)}%)`
    const size = fs * 0.85
    ctx.font = `700 ${size}px ${FONT}`
    const half = ctx.measureText(msg).width / 2 + 10
    const cx = Math.max(half + 6, Math.min(w - half - 6, x))
    const y = base - H * 0.6 - fs
    ctx.fillStyle = 'rgba(76,29,149,0.85)'
    ctx.beginPath(); ctx.roundRect(cx - half, y - size, half * 2, size * 2, size * 0.6); ctx.fill()
    ctx.beginPath(); ctx.moveTo(x - 6, y + size); ctx.lineTo(x + 6, y + size); ctx.lineTo(x, y + size + 8); ctx.fill()
    text(ctx, msg, cx, y, size, '#ede9fe', 'center')
  }

  // Feedback text
  const p = g.popup
  if (p && g.t - p.at < 1.1) {
    const k = (g.t - p.at) / 1.1
    ctx.globalAlpha = 1 - k * k
    const y = base + H * 1.1 + fs * (1.6 - 0.5 * k)
    text(ctx, p.text, w / 2, y, fs * 1.6, TONE[p.tone], 'center')
    if (p.sub) text(ctx, p.sub, w / 2, y + fs * 1.5, fs * 0.9, '#d1d5db', 'center')
    ctx.globalAlpha = 1
  }
  const sinceWrong = g.t - g.lastWrongAt
  if (sinceWrong < 0.25) {
    ctx.fillStyle = `rgba(239,68,68,${0.3 * (1 - sinceWrong / 0.25)})`
    ctx.fillRect(0, 0, w, h)
  }

  if (paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(0, 0, w, h)
    text(ctx, 'PAUSED', w / 2, h / 2 - fs, fs * 2, '#ffffff', 'center')
    text(ctx, 'tap to continue', w / 2, h / 2 + fs, fs, '#d1d5db', 'center')
  }
}

function trace(ctx: Ctx, g: Engine, x0: number, x1: number, scanX: number, ppu: number, base: number, H: number) {
  // Sample on a grid fixed to the curve (not the screen) so narrow spikes don't shimmer while scrolling.
  const step = 2 / ppu
  const uStart = g.pos + (x0 - scanX) / ppu
  const uEnd = g.pos + (x1 - scanX) / ppu
  ctx.beginPath()
  ctx.moveTo(x0, base + g.valueAt(uStart) * H)
  for (let u = Math.ceil(uStart / step) * step; u < uEnd; u += step) {
    ctx.lineTo(scanX + (u - g.pos) * ppu, base + g.valueAt(u) * H)
  }
  ctx.lineTo(x1, base + g.valueAt(uEnd) * H)
}

function disc(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill()
}

function text(ctx: Ctx, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign) {
  ctx.font = `700 ${size}px ${FONT}`
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(s, x, y)
}
