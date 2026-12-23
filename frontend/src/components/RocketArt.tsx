// Launch vehicle drawing (moved from the old Launch screen). heavy: 0 light, 1 medium, 2 heavy.
export function Rocket({ heavy }: { heavy: number }) {
  const w = 22 + heavy * 6
  return (
    <svg viewBox="0 0 100 200" className="h-56 w-auto" aria-hidden>
      <path d={`M50 8 C ${50 + w / 2} 30 ${50 + w / 2} 50 ${50 + w / 2} 70 L ${50 + w / 2} 160 L ${50 - w / 2} 160 L ${50 - w / 2} 70 C ${50 - w / 2} 50 ${50 - w / 2} 30 50 8Z`} fill="#e2e8f0" />
      <rect x={50 - w / 2} y={60} width={w} height={8} fill="#0ea5e9" />
      <path d={`M${50 - w / 2} 130 L ${50 - w / 2 - 14} 165 L ${50 - w / 2} 160Z M${50 + w / 2} 130 L ${50 + w / 2 + 14} 165 L ${50 + w / 2} 160Z`} fill="#94a3b8" />
      {heavy >= 2 && <><rect x={50 - w / 2 - 12} y={90} width={10} height={70} rx={5} fill="#cbd5e1" /><rect x={50 + w / 2 + 2} y={90} width={10} height={70} rx={5} fill="#cbd5e1" /></>}
      <circle cx={50} cy={95} r={5} fill="#1e3a8a" stroke="#93c5fd" />
    </svg>
  )
}
