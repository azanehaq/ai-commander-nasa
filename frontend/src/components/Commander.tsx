// The player's identity. On CrazyGames it is their account (never asked for, never stored); elsewhere a typed name.
import { LogIn, Shuffle, UserRound } from 'lucide-react'
import { useState, useSyncExternalStore, type FormEvent } from 'react'
import { cleanName, NAME_MAX, randomName } from '../game/name'
import type { Save } from '../game/save'
import { hasAccounts, login, platformUser, watchPlatform } from '../platform/crazygames'
import { Button, Modal, Panel } from './kit'

export interface Identity { name: string; avatar: string | null; account: boolean }
export function useCommander(save: Save): Identity {
  const user = useSyncExternalStore(watchPlatform, platformUser)
  if (user) return { name: user.username, avatar: user.profilePictureUrl || null, account: true }
  return { name: save.name ? `Commander ${save.name}` : 'Commander', avatar: null, account: false }
}

/** Account picture; nothing if there is none or it does not load. */
export function Avatar({ src, className = 'h-10 w-10' }: { src: string | null; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null)
  if (!src || failed === src) return null
  return <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setFailed(src)} className={`shrink-0 rounded-full bg-space-800 object-cover ${className}`} />
}

function NameField({ value, onChange, autoFocus }: { value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div className="flex items-stretch gap-2">
      <label className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-xl border border-cyan-300/30 bg-space-950/70 px-3 focus-within:border-cyan-300">
        <span className="shrink-0 text-sm text-slate-400">Commander</span>
        <input type="text" value={value} maxLength={NAME_MAX} autoComplete="off" spellCheck={false} aria-label="Your name" enterKeyHint="done"
          {...(autoFocus ? { 'data-autofocus': true } : {})} onChange={(e) => onChange(e.target.value)}
          className="w-full min-w-0 bg-transparent py-2 text-base font-semibold text-white !outline-none" />
      </label>
      <button type="button" onClick={() => onChange(randomName())} aria-label="Random name" title="Random name"
        className="flex w-12 shrink-0 items-center justify-center rounded-xl border border-cyan-300/25 text-cyan-200 hover:bg-cyan-400/10"><Shuffle className="h-5 w-5" /></button>
    </div>
  )
}
const Problem = ({ show }: { show: boolean }) => (
  <p className={`mt-1.5 text-xs text-rose-300 ${show ? '' : 'invisible'}`} role="status">{show ? 'Please type a name (no links).' : '\u00a0'}</p>
)

/** Asked once, after the first run. Skipping keeps the suggested name. */
export function NamePrompt({ open, onDone }: { open: boolean; onDone: (name: string) => void }) {
  const [suggested] = useState(randomName)
  const [value, setValue] = useState(suggested)
  const [bad, setBad] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const name = cleanName(value)
    if (name) onDone(name)
    else setBad(true)
  }
  const mouse = typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches // no surprise keyboard on phones
  return (
    <Modal open={open} onClose={() => onDone(suggested)} label="Your name" maxWidth="max-w-sm">
      <Panel className="!bg-space-900 p-5">
        <form onSubmit={submit}>
          <h2 className="text-center font-display text-lg font-black text-white">What&apos;s your name, Commander?</h2>
          <div className="mt-4"><NameField value={value} onChange={(v) => { setValue(v); setBad(false) }} autoFocus={mouse} /></div>
          <Problem show={bad} />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <Button type="button" variant="ghost" onClick={() => onDone(suggested)}>SKIP</Button>
            <Button type="submit" {...(mouse ? {} : { 'data-autofocus': true })}>SAVE</Button>
          </div>
          <p className="mt-3 text-center text-[11px] text-slate-400">Saved on this device only. You can change it in Settings.</p>
        </form>
      </Panel>
    </Modal>
  )
}

/** Settings row: rename here, or show the CrazyGames account. */
export function NameSetting({ save, onRename }: { save: Save; onRename: (name: string) => void }) {
  const me = useCommander(save)
  const [value, setValue] = useState(save.name ?? '')
  const [state, setState] = useState<'idle' | 'saved' | 'bad'>('idle')
  if (hasAccounts()) {
    return (
      <div className="mt-3 flex min-h-12 items-center gap-3 rounded-xl bg-space-800/70 px-4 py-2 text-sm text-slate-200">
        {me.avatar ? <Avatar src={me.avatar} className="h-8 w-8" /> : <UserRound className="h-5 w-5 text-cyan-300" />}
        <span className="min-w-0 flex-1 truncate font-semibold text-white">{me.account ? me.name : 'Playing as a guest'}</span>
        {me.account ? <span className="shrink-0 text-xs text-slate-400">CrazyGames</span>
          : <Button variant="ghost" className="shrink-0 !px-3 !py-2 text-xs" onClick={() => void login()}><LogIn className="h-4 w-4" />Log in with CrazyGames</Button>}
      </div>
    )
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const name = cleanName(value)
    if (!name) { setState('bad'); return }
    setValue(name); setState('saved'); onRename(name)
  }
  return (
    <form className="mt-3" onSubmit={submit}>
      <NameField value={value} onChange={(v) => { setValue(v); setState('idle') }} />
      <div className="mt-2 flex items-center gap-3">
        <Button type="submit" variant="ghost" className="!py-2">{state === 'saved' ? 'SAVED' : 'SAVE NAME'}</Button>
        <Problem show={state === 'bad'} />
      </div>
    </form>
  )
}
