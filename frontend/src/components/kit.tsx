// Small UI pieces shared by old and new screens. No game store, no network.
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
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
