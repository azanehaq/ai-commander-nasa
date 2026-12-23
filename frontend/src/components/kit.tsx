// Small UI pieces shared by old and new screens. No game store, no network.
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { sfx } from '../audio/sound'

type Variant = 'primary' | 'ghost' | 'danger' | 'success' | 'amber'

const variants: Record<Variant, string> = {
  primary: 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-[0_0_24px_-4px_rgba(34,211,238,0.7)] hover:shadow-[0_0_32px_-2px_rgba(34,211,238,0.9)] hover:brightness-110',
  ghost: 'border border-cyan-300/25 bg-space-950/50 text-cyan-100 hover:bg-cyan-400/10 hover:border-cyan-300/50',
  danger: 'bg-gradient-to-r from-rose-500 to-orange-500 text-white hover:brightness-110',
  success: 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-[0_0_24px_-4px_rgba(16,185,129,0.7)] hover:brightness-110',
  amber: 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 hover:brightness-110',
}

export function Button({ variant = 'primary', className = '', children, onClick, silent, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; silent?: boolean }) {
  return (
    <button
      {...rest}
      onClick={(e) => { if (!silent) sfx.click(); onClick?.(e) }}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 py-3 text-center font-display text-sm font-bold tracking-wider transition-all duration-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none disabled:hover:brightness-100 ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  )
}

export function Panel({ children, className = '', id }: { children: ReactNode; className?: string; id?: string }) {
  return <div id={id} className={`glass rounded-2xl ${className}`}>{children}</div>
}

export function StatusIcon({ status, className = 'h-5 w-5' }: { status: 'pass' | 'warn' | 'fail'; className?: string }) {
  if (status === 'pass') return <CheckCircle2 className={`${className} shrink-0 text-emerald-400`} aria-label="Passed" />
  if (status === 'warn') return <AlertTriangle className={`${className} shrink-0 text-amber-400`} aria-label="Warning" />
  return <XCircle className={`${className} shrink-0 text-rose-400`} aria-label="Problem" />
}

/** Accessible dialog: scrolls on short screens, respects safe areas, closes with Escape. */
export function Modal({ open, onClose, children, label, maxWidth = 'max-w-lg' }: {
  open: boolean; onClose?: () => void; children: ReactNode; label: string; maxWidth?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && onClose) onClose() }
    window.addEventListener('keydown', onKey)
    const t = setTimeout(() => ref.current?.querySelector<HTMLElement>('[data-autofocus], button')?.focus(), 50)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(t); document.body.style.overflow = ''; prev?.focus?.() }
  }, [open, onClose])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/75 p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center sm:p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div ref={ref} role="dialog" aria-modal="true" aria-label={label}
            initial={{ y: 24, opacity: 0.6 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 24, opacity: 0 }} transition={{ duration: 0.22 }}
            onClick={(e) => e.stopPropagation()} className={`my-auto w-full ${maxWidth}`}>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
