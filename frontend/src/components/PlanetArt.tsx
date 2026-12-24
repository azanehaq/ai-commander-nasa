// Planets drawn in SVG. The kind of world comes from the real catalog numbers (radius, temperature); the looks are
// invented, and seeded by the KOI so every planet always looks the same and no two look alike.
//   giant: warm banded gas giant   ice: smooth blue/teal ice giant   small: oceans and land, or craters   lava: glowing cracks
import { memo, useId, type ReactNode } from 'react'
import { hash, type Planet } from '../game/album'
import { makeRng, type Rng } from '../game/rng'

type Kind = 'giant' | 'ice' | 'ocean' | 'rock' | 'lava'
export function kindOf(p: Planet): Kind {
  if (p.teq >= 1500) return 'lava'
  if (p.radius >= 6) return 'giant'
  if (p.radius >= 3) return 'ice'
  return hash(p.koi) % 3 === 0 ? 'rock' : 'ocean'
}

/** Disc radius in a 100x100 box: grows with the square root of the real radius, so small worlds stay visible. */
const artRadius = (earthRadii: number) => 20 + 24 * Math.min(1, Math.sqrt(earthRadii / 14))
const hsl = (h: number, s: number, l: number) => `hsl(${Math.round((h + 360) % 360)} ${Math.round(s)}% ${Math.round(l)}%)`
const n1 = (x: number) => Math.round(x * 10) / 10

// [hue, saturation, lightness] of the light and dark bands of a gas giant
const GIANTS: [number, number, number, number, number, number][] = [
  [38, 75, 76, 22, 62, 42], // cream and rust
  [28, 85, 62, 12, 70, 33], // orange and brick
  [48, 80, 72, 34, 70, 44], // yellow and ochre
  [8, 65, 60, 355, 60, 30], // red
  [30, 35, 80, 20, 28, 45], // pale latte
  [18, 80, 74, 340, 45, 42], // salmon and plum
]

/** Closed wobbly blob around (x, y). */
function blob(r: Rng, x: number, y: number, size: number, squash = 1) {
  const n = 9
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, d = size * (0.55 + r() * 0.65)
    return [x + Math.cos(a) * d, y + Math.sin(a) * d * squash]
  })
  const mid = (a: number[], b: number[]) => `${n1((a[0] + b[0]) / 2)} ${n1((a[1] + b[1]) / 2)}`
  return `M${mid(pts[n - 1], pts[0])}${pts.map((p, i) => `Q${n1(p[0])} ${n1(p[1])} ${mid(p, pts[(i + 1) % n])}`).join('')}Z`
}

/** Jagged crack from one point outwards, with a side branch. */
function crack(r: Rng, x: number, y: number, angle: number, length: number) {
  let d = `M${n1(x)} ${n1(y)}`
  for (let i = 0; i < 5; i++) {
    angle += (r() - 0.5) * 1.3
    x += Math.cos(angle) * (length / 5); y += Math.sin(angle) * (length / 5)
    d += `L${n1(x)} ${n1(y)}`
    if (i === 1 || i === 3) {
      const b = angle + (r() < 0.5 ? 1 : -1) * (0.7 + r() * 0.5)
      d += `l${n1(Math.cos(b) * length * 0.17)} ${n1(Math.sin(b) * length * 0.17)}M${n1(x)} ${n1(y)}`
    }
  }
  return d
}

interface Look { base: string; glow: string; tilt: number; surface: ReactNode; ring?: string }

function giantLook(r: Rng, R: number): Look {
  const [h1, s1, l1, h2, s2, l2] = GIANTS[Math.floor(r() * GIANTS.length)]
  const shift = (r() - 0.5) * 14, bands = 5 + Math.floor(r() * 5)
  const edges = [-1.1]
  for (let i = 1; i < bands * 2; i++) edges.push(edges[i - 1] + (2.2 / (bands * 2)) * (0.6 + r() * 0.8))
  const bend = R * (0.1 + r() * 0.16) // bands curve as on a sphere seen slightly from above
  const at = (y: number) => 50 + y * R
  const surface = <>
    {edges.map((y, i) => i % 2 === 1 && (
      <path key={i} fill={hsl(h2 + shift + r() * 10, s2, l2 + (r() - 0.5) * 16)} opacity={0.55 + r() * 0.4}
        d={`M${50 - R} ${n1(at(y))}Q50 ${n1(at(y) + bend * 2)} ${50 + R} ${n1(at(y))}V${n1(at(edges[i + 1] ?? 1.2))}Q50 ${n1(at(edges[i + 1] ?? 1.2) + bend * 2)} ${50 - R} ${n1(at(edges[i + 1] ?? 1.2))}Z`} />
    ))}
    {r() < 0.6 && (() => { // storm
      const x = 50 + (r() - 0.5) * R * 0.9, y = 50 + (0.15 + r() * 0.35) * R, w = R * (0.16 + r() * 0.14)
      return <><ellipse cx={x} cy={y} rx={w * 1.25} ry={w * 0.75} fill={hsl(h1 + shift, s1, 88)} opacity="0.75" /><ellipse cx={x} cy={y} rx={w * 0.85} ry={w * 0.45} fill={hsl(h2 + shift - 8, s2 + 15, l2 + 6)} /></>
    })()}
  </>
  return { base: hsl(h1 + shift, s1, l1), glow: hsl(h1 + shift, 80, 60), tilt: (r() - 0.5) * 56, surface }
}

function iceLook(r: Rng, R: number, id: string): Look {
  const h = 166 + r() * 72, l = 40 + r() * 34, s = 38 + r() * 47 // teal to deep blue, pale to dark
  const surface = <>
    <defs>
      <linearGradient id={`${id}i`} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor={hsl(h - 14, s, l + 20)} /><stop offset="0.5" stopColor={hsl(h, s, l)} /><stop offset="1" stopColor={hsl(h + 22, s, l - 22)} />
      </linearGradient>
    </defs>
    <rect x={50 - R} y={50 - R} width={R * 2} height={R * 2} fill={`url(#${id}i)`} />
    {r() < 0.5 && Array.from({ length: 3 }, (_, i) => ( // some have wide soft bands
      <rect key={i} x={50 - R} width={R * 2} y={50 + (i - 1.3 + r() * 0.5) * R * 0.6} height={R * (0.12 + r() * 0.16)} fill={hsl(h - 25, s, l + (i % 2 ? 24 : -14))} opacity="0.5" />
    ))}
    {Array.from({ length: 1 + Math.floor(r() * 4) }, (_, i) => { // thin white clouds
      const x = 50 + (r() - 0.5) * R, y = 50 + (r() - 0.5) * R * 1.3, w = R * (0.25 + r() * 0.4)
      return <path key={i} d={`M${n1(x - w)} ${n1(y)}q${n1(w)} ${n1(R * 0.1)} ${n1(w * 2)} 0`} stroke="#fff" strokeWidth={n1(R * (0.03 + r() * 0.05))} strokeLinecap="round" fill="none" opacity={0.35 + r() * 0.35} />
    })}
    {r() < 0.45 && <ellipse cx={50 + (r() - 0.5) * R * 0.8} cy={50 + R * 0.25} rx={R * 0.2} ry={R * 0.11} fill={hsl(h + 25, 70, 24)} opacity="0.55" />}
  </>
  return { base: hsl(h, s, l), glow: hsl(h, 80, 60), tilt: (r() - 0.5) * 70, surface, ring: r() < 0.55 ? hsl(h + 10, 45, 82) : undefined }
}

function oceanLook(r: Rng, R: number): Look {
  const sea = 200 + r() * 30, land = [105, 82, 42, 28][Math.floor(r() * 4)] + r() * 12
  const surface = <>
    {Array.from({ length: 4 + Math.floor(r() * 3) }, (_, i) => {
      const a = r() * Math.PI * 2, d = R * (0.15 + r() * 0.7)
      const x = 50 + Math.cos(a) * d, y = 50 + Math.sin(a) * d, size = R * (0.24 + r() * 0.26)
      const shape = blob(r, x, y, size, 0.8)
      return <g key={i}><path d={shape} fill={hsl(sea - 18, 70, 58)} stroke={hsl(sea - 18, 70, 58)} strokeWidth={R * 0.09} opacity="0.55" /><path d={shape} fill={hsl(land, 45, 40)} /><path d={blob(r, x, y, size * 0.5)} fill={hsl(land - 18, 42, 30)} opacity="0.8" /></g>
    })}
    <ellipse cx="50" cy={50 - R} rx={R * (0.45 + r() * 0.25)} ry={R * 0.2} fill="#f8fafc" opacity="0.95" />
    {[0, 1, 2].map((i) => { const y = 50 + (i - 0.9 + r() * 0.5) * R * 0.5, x = 50 + (r() - 0.7) * R; return <path key={i} d={`M${n1(x)} ${n1(y)}q${n1(R * 0.35)} ${n1(-R * 0.16)} ${n1(R * 0.8)} 0`} stroke="#fff" strokeWidth={n1(R * 0.08)} strokeLinecap="round" fill="none" opacity="0.6" /> })}
  </>
  return { base: hsl(sea, 75, 34), glow: hsl(sea, 85, 65), tilt: (r() - 0.5) * 50, surface }
}

function rockLook(r: Rng, R: number): Look {
  const h = 18 + r() * 24, s = 14 + r() * 26
  const surface = <>
    {[0, 1, 2].map((i) => <path key={i} d={blob(r, 50 + (r() - 0.5) * R * 1.4, 50 + (r() - 0.5) * R * 1.4, R * 0.5)} fill={hsl(h - 6, s, 34)} opacity="0.6" />)}
    {Array.from({ length: 9 }, (_, i) => {
      const x = 50 + (r() - 0.5) * R * 1.7, y = 50 + (r() - 0.5) * R * 1.7, c = R * (0.07 + r() * 0.14)
      return <g key={i}><circle cx={x} cy={y} r={c} fill={hsl(h, s, 74)} /><circle cx={x + c * 0.18} cy={y + c * 0.18} r={c * 0.85} fill={hsl(h, s, 28)} /></g>
    })}
  </>
  return { base: hsl(h, s, 52), glow: hsl(h, 40, 60), tilt: r() * 90, surface }
}

function lavaLook(r: Rng, R: number): Look {
  const h = 8 + r() * 12
  const start = r() * Math.PI * 2
  const cracks = Array.from({ length: 6 }, (_, i) => {
    const a = start + (i / 6) * Math.PI * 2
    return crack(r, 50 + Math.cos(a) * R * 0.12, 50 + Math.sin(a) * R * 0.12, a, R * 1.15)
  }).join('')
  const surface = <>
    {[0, 1, 2, 3].map((i) => <path key={i} d={blob(r, 50 + (r() - 0.5) * R * 1.5, 50 + (r() - 0.5) * R * 1.5, R * 0.45)} fill={hsl(h, 22, 19)} />)}
    <path d={cracks} stroke={hsl(h, 100, 45)} strokeWidth={R * 0.17} fill="none" opacity="0.45" strokeLinejoin="round" />
    <path d={cracks} stroke={hsl(h + 14, 100, 54)} strokeWidth={R * 0.075} fill="none" strokeLinejoin="round" />
    <path d={cracks} stroke="#fff3b0" strokeWidth={R * 0.025} fill="none" strokeLinejoin="round" />
    {[0, 1].map((i) => { const x = 50 + (r() - 0.5) * R * 1.2, y = 50 + (r() - 0.5) * R * 1.2; return <path key={i} d={blob(r, x, y, R * 0.14)} fill="#ffd166" stroke={hsl(h + 10, 100, 50)} strokeWidth={R * 0.05} /> })}
  </>
  return { base: hsl(h, 25, 11), glow: hsl(h + 6, 100, 50), tilt: 0, surface }
}

export const PlanetArt = memo(function PlanetArt({ planet, className = '' }: { planet: Planet; className?: string }) {
  const id = useId().replace(/:/g, '')
  const kind = kindOf(planet)
  const rng = makeRng(hash(planet.koi))
  const R = Math.min(artRadius(planet.radius), kind === 'ice' ? 32 : 44)
  const look = kind === 'giant' ? giantLook(rng, R) : kind === 'ice' ? iceLook(rng, R, id)
    : kind === 'ocean' ? oceanLook(rng, R) : kind === 'rock' ? rockLook(rng, R) : lavaLook(rng, R)
  const ring = (half: 0 | 1) => look.ring && ( // back half first, front half over the planet
    <path d={`M${50 - R * 1.5} 50A${R * 1.5} ${R * 0.36} 0 0 ${half} ${50 + R * 1.5} 50`} stroke={look.ring} strokeWidth={R * 0.11} fill="none" opacity={half ? 0.4 : 0.75} />
  )
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id={`${id}s`} cx="33%" cy="30%" r="78%">
          <stop offset="0" stopColor="#fff" stopOpacity={kind === 'lava' ? 0.12 : 0.4} />
          <stop offset="0.4" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity={kind === 'lava' ? 0.45 : 0.7} />
        </radialGradient>
        <radialGradient id={`${id}g`}>
          <stop offset="0.65" stopColor={look.glow} stopOpacity={kind === 'lava' ? 0.6 : 0.3} />
          <stop offset="1" stopColor={look.glow} stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}c`}><circle cx="50" cy="50" r={R} /></clipPath>
      </defs>
      <circle cx="50" cy="50" r={Math.min(50, R * 1.3)} fill={`url(#${id}g)`} />
      <g transform={`rotate(${n1(look.tilt)} 50 50)`}>
        {ring(1)}
        <circle cx="50" cy="50" r={R} fill={look.base} />
        <g clipPath={`url(#${id}c)`}>{look.surface}</g>
      </g>
      <circle cx="50" cy="50" r={R} fill={`url(#${id}s)`} />
      <g transform={`rotate(${n1(look.tilt)} 50 50)`}>{ring(0)}</g>
    </svg>
  )
})
