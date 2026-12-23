// Short burst of sparkles, replayed whenever `burst` changes. Nothing with reduced motion.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

const N = 14

export function Sparkle({ burst }: { burst: number }) {
  const reduce = useReducedMotion()
  if (reduce || burst === 0) return null
  return (
    <AnimatePresence>
      <motion.div key={burst} className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden
        initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ delay: 0.6, duration: 0.3 }}>
        {Array.from({ length: N }, (_, i) => {
          const a = (i / N) * Math.PI * 2
          const d = 60 + (i % 3) * 22
          return (
            <motion.span key={i} className={`absolute h-2 w-2 rounded-full ${i % 2 ? 'bg-amber-300' : 'bg-cyan-200'}`}
              style={{ boxShadow: '0 0 8px currentColor' }}
              initial={{ x: 0, y: 0, scale: 0.4 }} animate={{ x: Math.cos(a) * d, y: Math.sin(a) * d, scale: [0.4, 1.3, 0] }}
              transition={{ duration: 0.8, ease: 'easeOut' }} />
          )
        })}
      </motion.div>
    </AnimatePresence>
  )
}
