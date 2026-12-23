// A planet drawn in SVG from its real numbers: colour from equilibrium temperature, size from radius.
// Giants get bands, small worlds get craters, lava worlds get glowing cracks.
import { useId } from 'react'
import type { Planet } from '../game/album'

/** Cool to hot: teal, sand, orange, red. Stops are in kelvin. */
const STOPS: [number, [number, number, number]][] = [[500, [94, 196, 214]], [800, [214, 190, 140]], [1100, [232, 140, 74]], [1400, [214, 76, 52]], [1700, [255, 110, 40]]]

export function tempColor(teq: number) {
  let i = 0
  while (i < STOPS.length - 2 && teq > STOPS[i + 1][0]) i++
  const [t0, a] = STOPS[i], [t1, b] = STOPS[i + 1]
  const k = Math.max(0, Math.min(1, (teq - t0) / (t1 - t0)))
  const c = a.map((v, j) => Math.round(v + (b[j] - v) * k))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

/** Disc radius in a 100x100 box: grows with the square root of the real radius, so small worlds stay visible. */
export const artRadius = (earthRadii: number) => 12 + 30 * Math.min(1, Math.sqrt(earthRadii / 14))

export function PlanetArt({ planet, className = '', locked = false }: { planet: Planet; className?: string; locked?: boolean }) {
  const id = useId().replace(/:/g, '')
  const r = artRadius(planet.radius)
  const col = locked ? '#1e293b' : tempColor(planet.teq)
  const giant = planet.radius >= 6
  const lava = planet.teq >= 1500
  const seed = [...planet.koi].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0
  const rnd = (n: number) => ((seed * (n + 1) * 2654435761) >>> 0) / 4294967296
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <defs>
        <radialGradient id={`${id}s`} cx="35%" cy="32%" r="75%">
          <stop offset="0" stopColor="#fff" stopOpacity={locked ? 0.05 : 0.45} />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.65" />
        </radialGradient>
        <radialGradient id={`${id}g`}>
          <stop offset="0.6" stopColor={col} stopOpacity={locked ? 0 : 0.35} />
          <stop offset="1" stopColor={col} stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}c`}><circle cx="50" cy="50" r={r} /></clipPath>
      </defs>
      <circle cx="50" cy="50" r={r * 1.35} fill={`url(#${id}g)`} />
      <circle cx="50" cy="50" r={r} fill={col} />
      {!locked && (
        <g clipPath={`url(#${id}c)`}>
          {giant && [-0.55, -0.2, 0.15, 0.5].map((y, i) => (
            <rect key={i} x="0" y={50 + y * r - r * 0.08} width="100" height={r * (0.1 + rnd(i) * 0.12)} fill="#000" opacity={0.12 + rnd(i + 4) * 0.1} />
          ))}
          {!giant && [0, 1, 2].map((i) => (
            <circle key={i} cx={50 + (rnd(i) - 0.5) * r * 1.2} cy={50 + (rnd(i + 3) - 0.5) * r * 1.2} r={r * (0.12 + rnd(i + 6) * 0.12)} fill="#000" opacity="0.16" />
          ))}
          {lava && <path d={`M${50 - r} ${50 + r * 0.1} q${r * 0.5} ${-r * 0.4} ${r} 0 t${r} ${-r * 0.2} M${50 - r * 0.4} ${50 - r * 0.6} l${r * 0.3} ${r * 0.5} l${r * 0.4} ${-r * 0.1}`}
            stroke="#ffd27a" strokeWidth={Math.max(1, r * 0.06)} fill="none" opacity="0.85" />}
          <circle cx="50" cy="50" r={r} fill={`url(#${id}s)`} />
        </g>
      )}
      {locked && <text x="50" y="50" dy="0.35em" textAnchor="middle" fontSize={r * 0.9} fontWeight="800" fill="#475569">?</text>}
    </svg>
  )
}
