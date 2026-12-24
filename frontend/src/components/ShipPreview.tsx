// Animated SVG spacecraft that visibly grows with every upgrade tier (0-3) of each part.
import { motion, useReducedMotion } from 'framer-motion'
import { useId } from 'react'
import type { Loadout } from '../game/parts'
import { PAINTS } from '../game/tuning'

const CHIPS = [1, 3, 5, 6]
const ORBIT_COLOR = ['#64748b', '#22d3ee', '#a78bfa', '#fbbf24']
const spring = { type: 'spring' as const, stiffness: 160, damping: 14 }

export function ShipPreview({ loadout, paint, deployed = true, className = 'h-40 w-full' }: { loadout: Loadout; paint?: string; deployed?: boolean; className?: string }) {
  const reduce = useReducedMotion()
  // Unique gradient ids: several previews can be on the page (one may be hidden), and SVG ids are document-wide.
  const uid = useId().replace(/:/g, '')
  const id = (n: string) => `${n}-${uid}`
  const cx = 160, busY = 150
  const { tube: hull, body } = PAINTS.find((p) => p.id === paint) ?? PAINTS[0]
  const tube = [{ w: 34, h: 70 }, { w: 48, h: 92 }, { w: 62, h: 112 }, { w: 78, h: 128 }][loadout.telescope]
  const segs = loadout.solar + 1
  const segW = 26
  const cam = loadout.camera
  const ant = loadout.antenna
  const orbit = loadout.orbit

  return (
    <svg viewBox="0 0 320 240" className={className} role="img" aria-label="Your spacecraft">
      <defs>
        <linearGradient id={id('sp-tube')} x1="0" x2="1"><stop offset="0" stopColor={hull[1]} /><stop offset="0.5" stopColor={hull[0]} /><stop offset="1" stopColor={hull[1]} /></linearGradient>
        <linearGradient id={id('sp-panel')} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#1d4ed8" /><stop offset="1" stopColor="#0e7490" /></linearGradient>
        <linearGradient id={id('sp-gold')} x1="0" x2="1"><stop offset="0" stopColor={body[1]} /><stop offset="0.5" stopColor={body[0]} /><stop offset="1" stopColor={body[1]} /></linearGradient>
        <radialGradient id={id('sp-glow')}><stop offset="0" stopColor="#22d3ee" stopOpacity="0.3" /><stop offset="1" stopColor="#22d3ee" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx={cx} cy={130} r={110} fill={`url(#${id('sp-glow')})`} />
      {/* Orbit ring: colour and dashes by tier */}
      <motion.ellipse key={`o${orbit}`} cx={cx} cy={150} rx={150} ry={26} fill="none" stroke={ORBIT_COLOR[orbit]} strokeOpacity={0.55}
        strokeWidth={1 + orbit * 0.5} strokeDasharray={orbit === 0 ? '4 6' : orbit === 3 ? undefined : '12 6'}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} />

      <motion.g animate={reduce ? undefined : { y: [0, -4, 0] }} transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}>
        {/* Solar wings: one more segment per tier on each side */}
        {[-1, 1].map((side) => Array.from({ length: segs }, (_, i) => {
          const x = side < 0 ? cx - 40 - (i + 1) * (segW + 3) : cx + 44 + i * (segW + 3)
          return (
            <motion.g key={`${side}-${i}`} initial={{ opacity: 0, scaleX: 0 }} animate={{ opacity: 1, scaleX: deployed ? 1 : 0 }}
              transition={{ ...spring, delay: i * 0.06 }} style={{ originX: side < 0 ? '100%' : '0%' }}>
              <rect x={x} y={busY - 2} width={segW} height={44} rx={2} fill={`url(#${id('sp-panel')})`} stroke="#67e8f9" strokeOpacity={0.6} />
              {[1, 2, 3].map((k) => <line key={k} x1={x} x2={x + segW} y1={busY - 2 + k * 11} y2={busY - 2 + k * 11} stroke="#a5f3fc" strokeOpacity={0.3} />)}
              {!reduce && <motion.rect x={x} y={busY - 2} width={6} height={44} fill="#ffffff" opacity={0}
                animate={{ opacity: [0, 0.35, 0], x: [x, x + segW - 6] }} transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 3 + i, delay: side > 0 ? 0.6 : 0 }} />}
            </motion.g>
          )
        }))}
        <line x1={cx - 40} x2={cx + 44} y1={busY + 20} y2={busY + 20} stroke="#cbd5e1" strokeWidth={3} />

        {/* Bus */}
        <rect x={cx - 40} y={busY} width={84} height={46} rx={6} fill={`url(#${id('sp-gold')})`} stroke="#fde68a" strokeOpacity={0.6} />

        {/* Camera module: more detector chips per tier */}
        <motion.g key={`c${cam}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
          <rect x={cx - 24} y={busY - 14} width={52} height={14} rx={2} fill="#0f172a" stroke={cam === 3 ? '#a78bfa' : '#22d3ee'} strokeOpacity={0.9} />
          {Array.from({ length: CHIPS[cam] }, (_, i) => (
            <rect key={i} x={cx + 2 - CHIPS[cam] * 3.75 + i * 7.5} y={busY - 11} width={5} height={8} fill={cam >= 2 ? '#a78bfa' : '#38bdf8'} />
          ))}
        </motion.g>

        {/* Telescope tube */}
        <motion.g key={`t${loadout.telescope}`} initial={{ opacity: 0, scaleY: 0.4 }} animate={{ opacity: 1, scaleY: 1 }} transition={spring} style={{ originY: '100%' }}>
          <rect x={cx + 2 - tube.w / 2} y={busY - 14 - tube.h} width={tube.w} height={tube.h} rx={4} fill={`url(#${id('sp-tube')})`} />
          {loadout.telescope >= 2 && <rect x={cx + 2 - tube.w / 2} y={busY - 14 - tube.h * 0.55} width={tube.w} height={5} fill="#0ea5e9" opacity={0.8} />}
          <path d={`M ${cx + 2 - tube.w / 2} ${busY - 14 - tube.h} L ${cx + 2 + tube.w / 2 + 10} ${busY - 14 - tube.h - 18} L ${cx + 2 + tube.w / 2} ${busY - 14 - tube.h + 30} Z`} fill="#cbd5e1" opacity={0.5} />
          <ellipse cx={cx + 2} cy={busY - 14 - tube.h} rx={tube.w / 2 - 3} ry={5} fill="#0b1226" stroke="#67e8f9" strokeOpacity={0.6} />
        </motion.g>

        {/* Antenna: whip, dish, bigger dish, big gold dish */}
        <motion.g key={`a${ant}`} initial={{ opacity: 0, rotate: -30 }} animate={{ opacity: 1, rotate: 0 }} transition={spring} style={{ originX: '50%', originY: '0%' }}>
          <line x1={cx + 10} x2={cx + 10} y1={busY + 46} y2={busY + 62} stroke="#cbd5e1" strokeWidth={2} />
          {ant === 0 && <><line x1={cx + 10} x2={cx + 10} y1={busY + 62} y2={busY + 78} stroke="#e2e8f0" strokeWidth={2} /><circle cx={cx + 10} cy={busY + 79} r={3} fill="#e2e8f0" /></>}
          {ant > 0 && (() => {
            const r = [0, 16, 24, 32][ant]
            return <path d={`M ${cx + 10 - r} ${busY + 62} Q ${cx + 10} ${busY + 62 + r * 1.2} ${cx + 10 + r} ${busY + 62} Z`}
              fill={ant === 3 ? `url(#${id('sp-gold')})` : '#e2e8f0'} stroke={ant === 3 ? '#fde68a' : '#94a3b8'} />
          })()}
        </motion.g>
      </motion.g>
    </svg>
  )
}
