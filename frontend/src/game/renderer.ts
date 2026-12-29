// Canvas 2D drawing of the engine state: parallax starfield, the observed star, the light curve and the HUD.
// Performance: gradients are baked into cached offscreen sprites; per frame only fills, strokes and drawImage.
import { GOOD, type Engine } from './engine'
import { DURATION_U, RED_LINE, type DataGap, type Kind, type RhythmTrack, type SignalEvent } from './signal'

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

// Nebula colours per sector (inner, outer).
const NEBULA: [string, string][] = [
  ['rgba(34,211,238,0.16)', 'rgba(37,99,235,0.10)'],
  ['rgba(168,85,247,0.18)', 'rgba(59,130,246,0.10)'],
  ['rgba(20,184,166,0.18)', 'rgba(132,204,22,0.08)'],
  ['rgba(244,63,94,0.16)', 'rgba(147,51,234,0.10)'],
  ['rgba(251,191,36,0.15)', 'rgba(234,88,12,0.10)'],
]
// Star types, picked from the run seed: [disc colour, glow colour, size factor]
const STAR_TYPES: [string, string, number][] = [
  ['#fff7d6', '#fbbf24', 1], // sun-like
  ['#ffd7a8', '#fb923c', 0.9], // orange dwarf
  ['#ffb4a2', '#ef4444', 0.75], // red dwarf
  ['#f5f9ff', '#93c5fd', 1.12], // white
  ['#dbeafe', '#60a5fa', 1.2], // blue-white
]
const COMBO_COLOR = ['', '', '', '#22d3ee', '#a78bfa', '#fbbf24']

type Ctx = CanvasRenderingContext2D
interface DrawOpts { paused: boolean; shake: boolean; calm: boolean } // calm: reduced motion

interface Layout {
  fs: number; x0: number; scanX: number; ppu: number; H: number; base: number
  top: number; star: { cx: number; cy: number; R: number }; nameY: number
}

function layout(w: number, h: number, g: Engine, sizeK: number): Layout {
  const fs = Math.max(13, Math.min(20, Math.min(w, h) * 0.034))
  const below = fs * 4 + 60 // feedback text + slow-motion button
  if (h > w * 1.05) {
    // Portrait: star view between the HUD and the curve.
    const hud = fs * 4.4
    const scanX = Math.round(w * 0.24)
    const ppu = (w - scanX) / g.lookAhead
    const room = h - hud - below
    const H = Math.min(ppu * 1.6, (room * 0.52) / 1.7)
    const curveTop = h - below - 1.7 * H
    const base = curveTop + 0.6 * H
    const regionTop = hud, regionH = curveTop - fs * 2.4 - hud
    const R = Math.max(18, Math.min(w * 0.28, (regionH - fs * 2.2) * 0.42) * sizeK)
    const cy = regionTop + (regionH - fs * 1.6) / 2
    return { fs, x0: 0, scanX, ppu, H, base, top: curveTop, star: { cx: w / 2, cy, R }, nameY: cy + R + fs * 1.1 }
  }
  // Landscape: star view in a panel left of the curve.
  const above = fs * 6.2
  const x0 = Math.round(Math.min(h * 0.5, w * 0.24))
  const scanX = Math.round(x0 + (w - x0) * 0.2)
  const ppu = (w - scanX) / g.lookAhead
  const room = h - above - below
  const H = Math.min(room / 1.7, ppu * 1.6)
  const base = Math.round(above + (room - 1.7 * H) / 2 + 0.6 * H)
  const R = Math.max(16, Math.min(x0 * 0.34, H * 0.62) * sizeK)
  const cy = base + H * 0.2
  return { fs, x0, scanX, ppu, H, base, top: base - 0.6 * H, star: { cx: x0 / 2 + 4, cy, R }, nameY: cy + R + fs * 1.1 }
}

// ---- cached sprites ----
let nebulaKey = ''
let nebula: HTMLCanvasElement | null = null
function nebulaSprite(w: number, h: number, sector: number) {
  const key = `${Math.round(w / 8)}x${Math.round(h / 8)}:${sector}`
  if (nebula && key === nebulaKey) return nebula
  const c = document.createElement('canvas')
  c.width = Math.max(8, Math.round(w / 4)); c.height = Math.max(8, Math.round(h / 4)) // low-res, scaled up = soft for free
  const x = c.getContext('2d')!
  const [a, b] = NEBULA[(sector - 1) % NEBULA.length]
  const blob = (fx: number, fy: number, fr: number, col: string) => {
    const gr = x.createRadialGradient(c.width * fx, c.height * fy, 0, c.width * fx, c.height * fy, Math.max(c.width, c.height) * fr)
    gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)')
    x.fillStyle = gr; x.fillRect(0, 0, c.width, c.height)
  }
  blob(0.75, 0.25, 0.6, a); blob(0.2, 0.85, 0.55, b); blob(0.5, 0.55, 0.35, b)
  nebula = c; nebulaKey = key
  return c
}

const starCache = new Map<string, HTMLCanvasElement>()
/** Glowing disc sprite, size 4R x 4R, centred. */
function starSprite(R: number, core: string, glow: string) {
  const r = Math.round(R)
  const key = `${r}:${core}:${glow}`
  let c = starCache.get(key)
  if (c) return c
  if (starCache.size > 12) starCache.clear()
  c = document.createElement('canvas')
  c.width = c.height = r * 4
  const x = c.getContext('2d')!
  const m = r * 2
  const halo = x.createRadialGradient(m, m, r * 0.8, m, m, r * 2)
  halo.addColorStop(0, hexA(glow, 0.45)); halo.addColorStop(0.4, hexA(glow, 0.12)); halo.addColorStop(1, hexA(glow, 0))
  x.fillStyle = halo; x.fillRect(0, 0, c.width, c.height)
  const disc = x.createRadialGradient(m - r * 0.25, m - r * 0.25, r * 0.1, m, m, r)
  disc.addColorStop(0, '#ffffff'); disc.addColorStop(0.55, core); disc.addColorStop(1, glow) // limb darkening
  x.fillStyle = disc
  x.beginPath(); x.arc(m, m, r, 0, Math.PI * 2); x.fill()
  starCache.set(key, c)
  return c
}

const FLARE_GLOW = '#fde68a'
const COMPANION = 0.78 // size of the eclipsing star relative to the main one
/** The eclipsing star has a contrasting colour. */
function companion(type: [string, string, number]) {
  const warm = type[1] === '#fb923c' || type[1] === '#ef4444' || type[1] === '#fbbf24'
  return { warm, core: warm ? '#c7d2fe' : '#ffb08a', glow: warm ? '#6366f1' : '#dc2626' }
}

/** Builds every sprite a run needs up front, so no frame during play has to. Call after a resize. */
export function prewarm(ctx: Ctx, w: number, h: number, g: Engine) {
  const type = STAR_TYPES[g.seed % STAR_TYPES.length]
  const { R } = layout(w, h, g, type[2]).star
  const c = companion(type)
  ctx.save()
  ctx.globalAlpha = 0 // drawing once also uploads the sprites to the GPU
  for (const s of [nebulaSprite(w, h, g.sector.id), starSprite(R, type[0], type[1]), starSprite(R, '#ffffff', FLARE_GLOW), starSprite(R * COMPANION, c.core, c.glow)]) {
    ctx.drawImage(s, 0, 0, w, h)
  }
  ctx.restore()
}

// Parallax star layers in unit coordinates, fixed for the session.
const LAYERS = [0, 1, 2].map((layer) => {
  let s = 9301 + layer * 49297
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  return Array.from({ length: 34 + layer * 6 }, () => [rnd(), rnd(), 0.8 + rnd() * (0.6 + layer * 0.5)] as const)
})
const LAYER_SPEED = [6, 16, 34] // px per u of curve
const LAYER_ALPHA = ['rgba(255,255,255,0.35)', 'rgba(255,255,255,0.55)', 'rgba(220,240,255,0.85)']

export function draw(ctx: Ctx, w: number, h: number, g: Engine, opts: DrawOpts) {
  const type = STAR_TYPES[g.seed % STAR_TYPES.length]
  const L = layout(w, h, g, type[2])
  const { fs, x0, scanX, ppu, H, base } = L

  // Shake on wrong taps (disabled by the setting and by reduced motion)
  const sinceWrong = g.t - g.lastWrongAt
  ctx.save()
  if (opts.shake && sinceWrong < 0.22) {
    const k = 5 * (1 - sinceWrong / 0.22)
    ctx.translate((Math.random() * 2 - 1) * k, (Math.random() * 2 - 1) * k)
  }

  // Background: base, nebula, parallax stars
  ctx.fillStyle = '#050816'
  ctx.fillRect(-8, -8, w + 16, h + 16)
  ctx.drawImage(nebulaSprite(w, h, g.sector.id), 0, 0, w, h)
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = LAYER_ALPHA[i]
    const shift = g.pos * LAYER_SPEED[i]
    for (const [sx, sy, sz] of LAYERS[i]) {
      const x = (((sx * w - shift) % w) + w) % w
      ctx.fillRect(x, sy * h, sz, sz)
    }
  }

  drawStar(ctx, g, L, type, opts.calm)

  // "Too deep" line
  const redY = base + RED_LINE * H
  ctx.strokeStyle = 'rgba(220,38,38,0.8)'
  ctx.lineWidth = 1.5
  ctx.setLineDash([8, 6])
  ctx.beginPath(); ctx.moveTo(x0, redY); ctx.lineTo(w, redY); ctx.stroke()
  ctx.setLineDash([])
  text(ctx, 'TOO DEEP', w - 8, redY + fs * 0.85, fs * 0.75, '#ef4444', 'right')

  // Tap window + scan line (glows in the combo colour at x3+)
  const win = GOOD * g.speed * ppu
  ctx.fillStyle = g.t - g.lastTapAt < 0.12 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.045)'
  ctx.fillRect(scanX - win, L.top, win * 2, H * 1.7)
  const mult = g.multiplier
  if (mult >= 3) {
    const col = COMBO_COLOR[mult]
    ctx.fillStyle = hexA(col, 0.18 + 0.06 * Math.sin(g.t * 8)); ctx.fillRect(scanX - 9, L.top, 18, H * 1.7)
    ctx.fillStyle = hexA(col, 0.45); ctx.fillRect(scanX - 3, L.top, 6, H * 1.7)
  }
  ctx.fillStyle = '#e5e7eb'
  ctx.fillRect(scanX - 1, L.top, 2, H * 1.7)

  // Curve: wide faint pass + thin bright pass. Read part (left) is coloured, unread part dimmer.
  ctx.lineJoin = 'round'
  trace(ctx, g, x0, scanX, scanX, ppu, base, H)
  ctx.strokeStyle = 'rgba(56,189,248,0.18)'; ctx.lineWidth = 9; ctx.stroke()
  ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 2.5; ctx.stroke()

  // Unread curve ahead of the scan line: clip out data gap interiors so the hidden dip stays a true rhythm prediction.
  const aheadGaps = g.gaps.filter((gap) => {
    const gx1 = scanX + (gap.end - g.pos) * ppu
    return gx1 > scanX && scanX + (gap.start - g.pos) * ppu < w
  })
  if (aheadGaps.length === 0) {
    trace(ctx, g, scanX, w, scanX, ppu, base, H)
    ctx.strokeStyle = 'rgba(148,163,184,0.12)'; ctx.lineWidth = 7; ctx.stroke()
    ctx.strokeStyle = '#8796ad'; ctx.lineWidth = 2; ctx.stroke()
  } else {
    ctx.save()
    ctx.beginPath()
    let cursor = scanX
    const sorted = [...aheadGaps].sort((a, b) => a.start - b.start)
    for (const gap of sorted) {
      const gx0 = Math.max(scanX, scanX + (gap.start - g.pos) * ppu)
      const gx1 = Math.min(w, scanX + (gap.end - g.pos) * ppu)
      if (gx0 > cursor) ctx.rect(cursor, 0, gx0 - cursor, h)
      cursor = Math.max(cursor, gx1)
    }
    if (cursor < w) ctx.rect(cursor, 0, w - cursor, h)
    ctx.clip()
    trace(ctx, g, scanX, w, scanX, ppu, base, H)
    ctx.strokeStyle = 'rgba(148,163,184,0.12)'; ctx.lineWidth = 7; ctx.stroke()
    ctx.strokeStyle = '#8796ad'; ctx.lineWidth = 2; ctx.stroke()
    ctx.restore()
  }

  // Draw frosted cloud/static overlays for data gaps ahead of the scan line.
  drawDataGaps(ctx, g, L, w, aheadGaps)

  const dotY = base + g.valueAt(g.pos) * H
  disc(ctx, scanX, dotY, 6, '#ffffff')

  // Ring burst on a hit
  const hit = g.lastHit
  if (hit && g.t >= hit.at && g.t - hit.at < 0.4) {
    const k = (g.t - hit.at) / 0.4
    ctx.globalAlpha = 1 - k
    ctx.strokeStyle = hit.perfect ? '#fde68a' : '#86efac'
    ctx.lineWidth = hit.perfect ? 4 : 2.5
    ctx.beginPath(); ctx.arc(scanX, dotY, 8 + k * (hit.perfect ? 46 : 28), 0, Math.PI * 2); ctx.stroke()
    if (hit.perfect) { ctx.beginPath(); ctx.arc(scanX, dotY, 4 + k * 24, 0, Math.PI * 2); ctx.stroke() }
    ctx.globalAlpha = 1
  }

  // Rhythm tick marks on the timeline once a periodic planet has been seen RHYTHM_REVEAL_TRANSITS times.
  drawRhythmTicks(ctx, g, L, w)

  // Markers on judged events; in the first run, a hint on the next upcoming one
  let hinted = !(g.teach && g.t < g.practiceSeconds + 2)
  const teaching = !hinted
  const rowY = L.top - fs
  for (const e of g.events) {
    const x = scanX + (e.center - g.pos) * ppu
    if (e.resolved) {
      if (x < x0) continue
      const color = e.resolved === 'hit' ? TONE.good : e.resolved === 'wrong' ? TONE.bad : TONE.info
      verdict(ctx, x, base - H * 0.16, e.resolved, color)
    } else if (!hinted && e.center > g.pos - 0.1) {
      hinted = true
      if (x > w + ppu * 0.3) continue
      const size = fs * 0.95
      ctx.font = `700 ${size}px ${FONT}`
      const half = ctx.measureText(TEACH[e.kind]).width / 2
      text(ctx, TEACH[e.kind], Math.max(half + 8, Math.min(w - half - 8, x)), rowY, size,
        e.kind === 'planet' ? TONE.good : TONE.bad, 'center')
    }
  }

  // First-time data-gap teaching hint
  const gapHint = teaching ? null : g.activeGapHint
  const rhythmHint = !teaching && !gapHint && g.showRhythmHint
  if (gapHint || rhythmHint) {
    const mid = gapHint ? scanX + ((gapHint.start + gapHint.end) / 2 - g.pos) * ppu : (x0 + w) / 2
    const msg = gapHint ? 'DATA GAP: tap when the tick hits the line' : 'NEW: the tick shows when this planet returns'
    const size = fs * 0.85
    ctx.font = `700 ${size}px ${FONT}`
    const half = ctx.measureText(msg).width / 2 + 10
    const cx = Math.max(x0 + half + 6, Math.min(w - half - 6, mid))
    ctx.fillStyle = 'rgba(14,116,144,0.92)'
    ctx.beginPath(); ctx.roundRect(cx - half, rowY - size, half * 2, size * 2, size * 0.6); ctx.fill()
    text(ctx, msg, cx, rowY, size, '#cffafe', 'center')
  }

  // AI Scientist: one-line bubble above the next hinted dip (real CNN score of that Kepler curve)
  const hint = teaching || gapHint || rhythmHint ? null : g.activeHint
  if (hint?.hint) {
    const x = scanX + (hint.center - g.pos) * ppu
    const msg = `AI: ${hint.hint.planet ? 'Looks like a planet!' : 'Probably nothing'} (${Math.round(hint.hint.score * 100)}%)`
    const size = fs * 0.85
    ctx.font = `700 ${size}px ${FONT}`
    const half = ctx.measureText(msg).width / 2 + 10
    const cx = Math.max(x0 + half + 6, Math.min(w - half - 6, x))
    ctx.fillStyle = 'rgba(76,29,149,0.88)'
    ctx.beginPath(); ctx.roundRect(cx - half, rowY - size, half * 2, size * 2, size * 0.6); ctx.fill()
    ctx.beginPath(); ctx.moveTo(x - 6, rowY + size); ctx.lineTo(x + 6, rowY + size); ctx.lineTo(x, rowY + size + 8); ctx.fill()
    text(ctx, msg, cx, rowY, size, '#ede9fe', 'center')
  }

  // HUD
  ctx.fillStyle = 'rgba(31,41,55,0.9)'; ctx.fillRect(0, 0, w, 4)
  ctx.fillStyle = g.boss ? '#f43f5e' : '#7dd3fc'; ctx.fillRect(0, 0, (w * g.t) / g.runSeconds, 4)
  const top = fs * 2
  battery(ctx, 12, top, g.lives, g.maxLives, g.t - g.lastWrongAt < 0.4 && !g.safe)
  text(ctx, String(g.score), w / 2, top, fs * 1.9, '#ffffff', 'center')
  if (g.combo > 0 && mult < 2) {
    text(ctx, `${g.combo} in a row`, w / 2, top + fs * 1.8, fs * 0.8, '#94a3b8', 'center')
  } else if (g.combo > 0) {
    const pulse = g.t - g.multiplierUpAt < 0.3 ? 1 + 0.35 * (1 - (g.t - g.multiplierUpAt) / 0.3) : 1
    const col = COMBO_COLOR[mult] || TONE.good
    const y = top + fs * 1.8
    const badge = `x${mult}`
    ctx.font = `800 ${fs * pulse}px ${FONT}`
    const bw = ctx.measureText(badge).width + fs * 0.8
    ctx.fillStyle = hexA(col, 0.18)
    ctx.beginPath(); ctx.roundRect(w / 2 - bw - 4, y - fs * 0.7 * pulse, bw, fs * 1.4 * pulse, fs * 0.5); ctx.fill()
    text(ctx, badge, w / 2 - bw / 2 - 4, y, fs * pulse, col, 'center', 800)
    text(ctx, `${g.combo} in a row`, w / 2 + 4, y, fs * 0.8, '#cbd5e1', 'left')
  }
  if (g.safe) text(ctx, `PRACTICE ${Math.ceil(g.practiceSeconds - g.t)}s`, 12, top + fs * 1.8, fs * 0.85, '#9ca3af', 'left')
  else text(ctx, g.label, 12, top + fs * 1.8, fs * 0.75, '#64748b', 'left')

  // Planet name pops under the star after a hit
  if (hit?.name && g.t >= hit.at && g.t - hit.at < 1.5) {
    const k = (g.t - hit.at) / 1.5
    ctx.globalAlpha = k < 0.8 ? 1 : (1 - k) / 0.2
    const s = fs * (0.95 + 0.25 * Math.max(0, 1 - k * 6))
    text(ctx, hit.name, L.star.cx, L.nameY - k * fs * 0.6, s, '#fde68a', 'center')
    ctx.globalAlpha = 1
  }

  // Boss intro, over before the first dip arrives
  if (g.boss && g.t < 1.9) {
    ctx.globalAlpha = Math.min(1, g.t * 4, (1.9 - g.t) * 4)
    text(ctx, 'BOSS STAR', (x0 + w) / 2, base + H * 1.1 + fs * 1.6, fs * 1.8, '#fb7185', 'center', 800)
    text(ctx, 'two planets, many gaps', (x0 + w) / 2, base + H * 1.1 + fs * 3.2, fs * 0.9, '#fecdd3', 'center')
    ctx.globalAlpha = 1
  }

  // Feedback text
  const p = g.popup
  if (p && g.t - p.at < 1.1) {
    const k = (g.t - p.at) / 1.1
    ctx.globalAlpha = 1 - k * k
    const cx = (x0 + w) / 2
    const y = base + H * 1.1 + fs * (1.6 - 0.5 * k)
    text(ctx, p.text, cx, y, fs * 1.6, TONE[p.tone], 'center')
    if (p.sub) text(ctx, p.sub, cx, y + fs * 1.5, fs * 0.9, '#d1d5db', 'center')
    ctx.globalAlpha = 1
  }
  ctx.restore()

  // Full-screen tints (outside the shake transform)
  if (sinceWrong < 0.25) {
    ctx.fillStyle = `rgba(239,68,68,${0.28 * (1 - sinceWrong / 0.25)})`
    ctx.fillRect(0, 0, w, h)
  }
  if (g.slowing) {
    ctx.fillStyle = 'rgba(59,130,246,0.13)'
    ctx.fillRect(0, 0, w, h)
  }
  if (opts.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(0, 0, w, h)
    text(ctx, 'PAUSED', w / 2, h / 2 - fs, fs * 2, '#ffffff', 'center')
    text(ctx, 'tap to continue', w / 2, h / 2 + fs, fs, '#d1d5db', 'center')
  }
}

/** Drawn radius of a transiting planet. */
const planetR = (R: number, h: number | undefined) => R * Math.min(0.42, Math.max(0.16, Math.sqrt(h ?? 0.3) * 0.42))

/** Place of a periodic planet on its ring: in front of the star exactly while its dip passes the line, behind it otherwise. */
function orbit(pos: number, tr: RhythmTrack, rx: number, R: number) {
  const rp = planetR(R, tr.curve.h)
  const du = ((((pos - tr.firstCenter) / tr.period + 0.5) % 1 + 1) % 1 - 0.5) * tr.period // u from the nearest transit
  const cross = (rx / (R + rp)) * (DURATION_U / 2) // time from ring edge to centre at the speed of the dip
  if (Math.abs(du) <= cross) return { front: true, x: (du / cross) * rx, rp }
  const k = ((du < 0 ? du + tr.period : du) - cross) / (tr.period - 2 * cross)
  return { front: false, x: Math.cos(k * Math.PI) * rx, rp }
}

/** The observed star, with orbiting rhythm planets and whatever is happening at the scan line. */
function drawStar(ctx: Ctx, g: Engine, L: Layout, type: [string, string, number], calm: boolean) {
  const { cx, cy, R } = L.star
  const clipW = L.x0 > 0 ? L.x0 : L.scanX * 4.5
  let e: SignalEvent | null = null
  for (const ev of g.events) if (Math.abs(g.pos - ev.center) < ev.half) { e = ev; break }
  const x = e ? g.pos - e.center : 0

  // Boss star pulsar/accretion ring (lightweight stroked arcs, zero per-frame gradients)
  if (g.boss) {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(calm ? 0.5 : g.t * 0.4)
    ctx.strokeStyle = 'rgba(244,63,94,0.38)'
    ctx.lineWidth = 3
    ctx.beginPath(); ctx.ellipse(0, 0, R * 1.48, R * 0.44, 0.25, 0, Math.PI * 2); ctx.stroke()
    ctx.strokeStyle = 'rgba(251,191,36,0.35)'
    ctx.lineWidth = 2
    ctx.beginPath(); ctx.ellipse(0, 0, R * 1.32, R * 0.34, -0.35, 0, Math.PI * 2); ctx.stroke()
    ctx.restore()
  }

  const maxRx = L.x0 > 0 ? Math.max(R * 1.15, (L.x0 / 2) - 8) : R * 1.8
  // Orbiting rhythm rings behind the star
  for (const tr of g.tracks) {
    const rx = Math.min(maxRx, R * (tr.id === 0 ? 1.28 : 1.5))
    const ry = R * (0.28 + tr.id * 0.08)
    ctx.strokeStyle = hexA(tr.color, g.trackRevealed(tr.id) ? 0.36 : 0.16)
    ctx.lineWidth = 1.25
    ctx.setLineDash([4, 4])
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, Math.PI * 2); ctx.stroke()
    ctx.setLineDash([])
    const o = orbit(g.pos, tr, rx, R)
    if (!o.front) trackBadge(ctx, tr.id, cx + o.x, cy - Math.sqrt(Math.max(0, 1 - (o.x / rx) ** 2)) * ry, Math.max(5, R * 0.12), tr.color)
  }

  // Glitch: the whole view jitters
  let jx = 0
  const glitch = e?.kind === 'spike' && Math.abs(x) < 0.1
  if (glitch && !calm) jx = (Math.random() * 2 - 1) * R * 0.08

  const sprite = starSprite(R, type[0], type[1])
  ctx.drawImage(sprite, cx - R * 2 + jx, cy - R * 2)

  // Front half of orbital rings + planets passing in front (keeps rhythm readable even inside a data gap!)
  for (const tr of g.tracks) {
    const rx = Math.min(maxRx, R * (tr.id === 0 ? 1.28 : 1.5))
    const ry = R * (0.28 + tr.id * 0.08)
    ctx.strokeStyle = hexA(tr.color, g.trackRevealed(tr.id) ? 0.55 : 0.25)
    ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI); ctx.stroke()
    const o = orbit(g.pos, tr, rx, R)
    if (o.front) {
      const px = cx + o.x, py = cy + Math.sqrt(Math.max(0, 1 - (o.x / rx) ** 2)) * ry
      disc(ctx, px, py, o.rp, '#020308')
      ctx.strokeStyle = tr.color; ctx.lineWidth = 2
      ctx.beginPath(); ctx.arc(px, py, o.rp, 0, Math.PI * 2); ctx.stroke()
    }
  }

  if (!e || !clipW || e.trackId !== undefined) return // a periodic planet is already drawn on its ring
  ctx.save()
  if (L.x0 > 0) {
    ctx.beginPath(); ctx.rect(0, 0, L.x0, cy + R * 2.4); ctx.clip()
  }

  if (e.kind === 'planet' || e.kind === 'eclipse') {
    // In sync with the dip: first contact when the dip starts, last contact when it ends.
    const d = x / (DURATION_U / 2)
    const rp = e.kind === 'planet' ? planetR(R, e.curve?.h) : R * COMPANION
    if (Math.abs(d) > 1.35) { ctx.restore(); return }
    const px = cx + d * (R + rp), py = cy + R * (e.kind === 'planet' ? 0.18 : 0.08)
    if (e.kind === 'eclipse') {
      // Companion star in a contrasting colour, dimmer than the main star
      const { warm, core, glow } = companion(type)
      ctx.drawImage(starSprite(rp, core, glow), px - rp * 2, py - rp * 2)
      ctx.fillStyle = warm ? 'rgba(15,15,50,0.5)' : 'rgba(60,10,10,0.55)'
      ctx.beginPath(); ctx.arc(px, py, rp, 0, Math.PI * 2); ctx.fill()
    } else {
      ctx.fillStyle = '#020308'
      ctx.beginPath(); ctx.arc(px, py, rp, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = 'rgba(186,230,253,0.35)'
      ctx.lineWidth = 1.8
      ctx.beginPath(); ctx.arc(px, py, rp, Math.PI * 0.8, Math.PI * 1.5); ctx.stroke()
    }
    ctx.restore()
    return
  }
  const v = e.depthAt(x) // the same number the curve draws
  if (e.kind === 'spot' && v > 0.01) {
    // Dark spots rotating across the disc; darker when the curve dips more
    const k = Math.min(1, v / 0.4)
    ctx.save()
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip()
    ctx.fillStyle = `rgba(40,20,10,${0.62 * k})`
    const t = x / e.half
    for (const [ox, oy, s] of [[0, -0.2, 0.26], [0.32, 0.22, 0.18], [-0.3, 0.32, 0.14]]) {
      const u = t * 1.1 - ox
      const sx = cx + Math.sin(u * 1.4) * R
      ctx.beginPath(); ctx.ellipse(sx, cy + oy * R, R * s * Math.max(0.2, Math.cos(u * 1.4)), R * s, 0, 0, Math.PI * 2); ctx.fill()
    }
    ctx.restore()
  } else if (e.kind === 'flare' && v < -0.01) {
    const k = Math.min(1, -v / 0.45)
    ctx.globalAlpha = k
    // One sprite scaled up: asking for a new size every frame would rebuild its gradients every frame
    const s = R * (1 + 0.25 * k)
    ctx.drawImage(starSprite(R, '#ffffff', FLARE_GLOW), cx - s * 2, cy - s * 2, s * 4, s * 4)
    ctx.strokeStyle = '#fef9c3'; ctx.lineWidth = 2
    ctx.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.3
      ctx.moveTo(cx + Math.cos(a) * R * 1.05, cy + Math.sin(a) * R * 1.05)
      ctx.lineTo(cx + Math.cos(a) * R * (1.3 + k * 0.7), cy + Math.sin(a) * R * (1.3 + k * 0.7))
    }
    ctx.stroke()
    ctx.globalAlpha = 1
  } else if (glitch && calm) {
    // Reduced motion: still bars instead of flicker
    ctx.fillStyle = 'rgba(125,211,252,0.45)'
    for (let i = -2; i <= 2; i++) ctx.fillRect(cx - R * 1.2, cy + i * R * 0.4, R * 2.4, 2)
  } else if (glitch) {
    // Static: bright scan bars across the view
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '125,211,252'},${0.25 + Math.random() * 0.4})`
      ctx.fillRect(cx - R * 1.6 + Math.random() * R * 0.4, cy + (Math.random() * 2 - 1) * R * 1.2, R * (1.2 + Math.random() * 1.6), 1 + Math.random() * 3)
    }
  }
  ctx.restore()
}

/** Draws frosted cloud/static overlays for data gaps ahead of the scan line. */
function drawDataGaps(ctx: Ctx, g: Engine, L: Layout, w: number, aheadGaps: DataGap[]) {
  const { scanX, ppu, top, H, fs } = L
  const boxH = H * 1.55
  for (const gap of aheadGaps) {
    const gx0 = Math.max(scanX, scanX + (gap.start - g.pos) * ppu)
    const gx1 = Math.min(w, scanX + (gap.end - g.pos) * ppu)
    const gw = gx1 - gx0
    if (gw <= 2) continue
    ctx.fillStyle = 'rgba(15,23,42,0.78)'
    ctx.fillRect(gx0, top, gw, boxH)
    // Subtle diagonal static bands (cheap strokes, no gradients)
    ctx.save()
    ctx.beginPath(); ctx.rect(gx0, top, gw, boxH); ctx.clip()
    ctx.strokeStyle = 'rgba(148,163,184,0.16)'
    ctx.lineWidth = 2
    ctx.beginPath()
    for (let sx = gx0 - boxH; sx < gx1 + 12; sx += 18) {
      ctx.moveTo(sx, top + boxH)
      ctx.lineTo(sx + boxH * 0.6, top)
    }
    ctx.stroke()
    ctx.restore()
    // Dashed vertical borders
    ctx.strokeStyle = 'rgba(56,189,248,0.5)'
    ctx.lineWidth = 1.5
    ctx.setLineDash([5, 5])
    ctx.beginPath()
    ctx.moveTo(gx0, top); ctx.lineTo(gx0, top + boxH)
    ctx.moveTo(gx1, top); ctx.lineTo(gx1, top + boxH)
    ctx.stroke()
    ctx.setLineDash([])
    if (gw >= 54) text(ctx, 'DATA GAP', (gx0 + gx1) / 2, top + fs * 0.85, Math.max(11, fs * 0.68), '#7dd3fc', 'center')
  }
}

/** Draws colour + shape rhythm ticks on the baseline for upcoming transits of revealed periodic planets. */
function drawRhythmTicks(ctx: Ctx, g: Engine, L: Layout, w: number) {
  const { scanX, ppu, base, H, x0 } = L
  for (const e of g.events) {
    if (e.trackId === undefined || e.resolved) continue
    if (!g.trackRevealed(e.trackId)) continue
    const x = scanX + (e.center - g.pos) * ppu
    if (x < x0 || x > w) continue
    const col = g.tracks[e.trackId]?.color ?? '#22d3ee'
    // Vertical rhythm guide tick
    ctx.strokeStyle = hexA(col, e.inGap ? 0.9 : 0.55)
    ctx.lineWidth = e.inGap ? 2 : 1.5
    ctx.setLineDash(e.inGap ? [3, 3] : [])
    ctx.beginPath(); ctx.moveTo(x, base - H * 0.36); ctx.lineTo(x, base + H * 0.14); ctx.stroke()
    ctx.setLineDash([])
    const my = base - H * 0.42
    trackBadge(ctx, e.trackId, x, my, 6, col)
  }
}

/** Colour + shape per periodic planet: a cyan diamond and an amber triangle, on the curve and on the orbit. */
function trackBadge(ctx: Ctx, id: 0 | 1, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  if (id === 0) { ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.85, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.85, y) }
  else { ctx.moveTo(x, y - r); ctx.lineTo(x + r, y + r * 0.8); ctx.lineTo(x - r, y + r * 0.8) }
  ctx.closePath(); ctx.fill()
}

/** Mark on a judged event: tick = hit, cross = wrong tap, dash = missed. */
function verdict(ctx: Ctx, x: number, y: number, result: 'hit' | 'wrong' | 'missed', color: string) {
  disc(ctx, x, y, 8, color)
  ctx.strokeStyle = '#050816'; ctx.lineWidth = 2.2
  ctx.beginPath()
  if (result === 'hit') { ctx.moveTo(x - 4, y); ctx.lineTo(x - 1, y + 3); ctx.lineTo(x + 4, y - 3) }
  else if (result === 'wrong') { ctx.moveTo(x - 3, y - 3); ctx.lineTo(x + 3, y + 3); ctx.moveTo(x + 3, y - 3); ctx.lineTo(x - 3, y + 3) }
  else { ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y) }
  ctx.stroke()
}

function battery(ctx: Ctx, x: number, y: number, lives: number, max: number, hurt: boolean) {
  const cw = 9, ch = 16, gap = 3, pad = 3
  const W = max * (cw + gap) - gap + pad * 2
  ctx.strokeStyle = hurt ? '#f87171' : 'rgba(203,213,225,0.8)'
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.roundRect(x, y - ch / 2 - pad, W, ch + pad * 2, 4); ctx.stroke()
  ctx.fillStyle = 'rgba(203,213,225,0.8)'
  ctx.fillRect(x + W, y - 4, 3, 8)
  const color = lives <= 1 ? '#f87171' : lives <= max / 2 ? '#fbbf24' : '#4ade80'
  for (let i = 0; i < max; i++) {
    ctx.fillStyle = i < lives ? color : 'rgba(55,65,81,0.8)'
    ctx.fillRect(x + pad + i * (cw + gap), y - ch / 2, cw, ch)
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

function text(ctx: Ctx, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign, weight = 700) {
  ctx.font = `${weight} ${Math.max(11, size)}px ${FONT}` // nothing smaller stays readable
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(s, x, y)
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`
}
