// Thin wrapper around the CrazyGames HTML5 SDK v3 (https://docs.crazygames.com/sdk/intro/).
// Every function is safe to call anywhere: without the SDK (Vercel, localhost) or when it fails, it does nothing.
import { setMuted } from '../audio/sound'

type AdType = 'midgame' | 'rewarded'
interface AdError { code?: string; message?: string }
interface Settings { muteAudio?: boolean }
interface DataStore { getItem(key: string): string | null; setItem(key: string, value: string): void }
/** The parts of the SDK this game uses. Full types: https://sdk.crazygames.com/crazygames-sdk-v3.d.ts */
interface Sdk {
  init(): Promise<void>
  readonly environment: 'crazygames' | 'local' | 'disabled' | 'uninitialized'
  readonly ad: {
    requestAd(type: AdType, cb: { adStarted: () => void; adFinished: () => void; adError: (e: AdError) => void }): void
    hasAdblock(): Promise<boolean>
  }
  readonly game: {
    readonly settings: Settings
    addSettingsChangeListener(fn: (s: Settings) => void): void
    gameplayStart(): void; gameplayStop(): void; loadingStart(): void; loadingStop(): void; happytime(): void
  }
  readonly data: DataStore
  readonly user: {
    readonly isUserAccountAvailable: boolean
    getUser(): Promise<PlatformUser | null>
    showAuthPrompt(): Promise<PlatformUser | null>
    addAuthListener(fn: (u?: PlatformUser | null) => void): void
  }
}
export interface PlatformUser { username: string; profilePictureUrl: string }

const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js'
const SCRIPT_TIMEOUT_MS = 6000
const INIT_TIMEOUT_MS = 8000
const AD_START_TIMEOUT_MS = 15_000 // no ad and no answer by then: carry on without one

let sdk: Sdk | null = null
// 'unknown' until the first ad request answers. Basic Launch has no ads, and an offer that cannot work is not allowed
// there, so rewarded ads are only offered once an answer has shown that this session has ads.
let ads: 'unknown' | 'on' | 'off' = 'unknown'
let busy = false
let playing = false
let platformMuted = false
let accounts = false // CrazyGames accounts work here (not the case on sites that embed the game)
let user: PlatformUser | null = null
let lastRewardedAt = -Infinity
const watchers = new Set<() => void>()
const changed = () => watchers.forEach((fn) => fn())

/** The `npm run release` build always loads the SDK; other builds only on CrazyGames or with ?crazygames in the URL. */
function wanted() {
  return import.meta.env.MODE === 'crazygames' || /(^|\.)crazygames\./.test(location.hostname)
    || new URLSearchParams(location.search).has('crazygames')
}

/** Runs an SDK call; a failing SDK must never break the game. */
function safe(fn: (s: Sdk) => void) {
  if (!sdk) return
  try { fn(sdk) } catch (e) { console.info('CrazyGames SDK call skipped:', e) }
}

function timeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((ok, fail) => {
    const t = setTimeout(() => fail(new Error('timed out')), ms)
    p.then((v) => { clearTimeout(t); ok(v) }, (e) => { clearTimeout(t); fail(e) })
  })
}

const loadScript = () => new Promise<void>((ok, fail) => {
  const s = document.createElement('script')
  s.src = SDK_URL
  s.onload = () => ok()
  s.onerror = () => fail(new Error('script blocked'))
  document.head.append(s)
})

/** Loads and starts the SDK. Always resolves; await it before reading the save. */
export async function initPlatform() {
  if (!wanted()) return
  try {
    await timeout(loadScript(), SCRIPT_TIMEOUT_MS)
    const s = (window as unknown as { CrazyGames: { SDK: Sdk } }).CrazyGames.SDK
    await timeout(s.init(), INIT_TIMEOUT_MS)
    if (s.environment !== 'crazygames' && s.environment !== 'local') return // 'disabled': every module throws
    sdk = s
    if (s.environment === 'local') ads = 'on' // test ads
  } catch (e) {
    console.info('CrazyGames SDK not available, playing without it:', e)
    return
  }
  safe((s) => s.game.loadingStart())
  const applySettings = (set?: Settings) => {
    platformMuted = !!set?.muteAudio
    setMuted('platform', platformMuted)
    changed()
  }
  safe((s) => { applySettings(s.game.settings); s.game.addSettingsChangeListener(applySettings) })
  safe((s) => {
    if (!s.user.isUserAccountAvailable) return
    accounts = true
    s.user.addAuthListener((u) => setUser(u ?? null))
    s.user.getUser().then(setUser, () => {}) // not awaited: the name may appear a moment later, the game does not wait
  })
  safe((s) => { s.ad.hasAdblock().then((yes) => { if (yes) ads = 'off' }, () => {}) })
}

export const loadingDone = () => safe((s) => s.game.loadingStop())
export const happytime = () => safe((s) => s.game.happytime())

/** true while the player is actually playing. Repeated calls with the same value are ignored. */
export function setGameplay(on: boolean) {
  if (on === playing) return
  playing = on
  safe((s) => (on ? s.game.gameplayStart() : s.game.gameplayStop()))
}

const setUser = (u: PlatformUser | null) => { user = u?.username ? u : null; changed() }
/** Opens the CrazyGames login. Only ever call this from a button the player pressed. */
export async function login() {
  try { setUser(await sdk!.user.showAuthPrompt()) } catch { /* cancelled, or already open */ }
}

/** The player's cloud save, or null when there is none. It may still throw (module off, size limit). */
export const cloudStore = (): DataStore | null => {
  try { return sdk?.data ?? null } catch { return null }
}

// ---- state for React (useSyncExternalStore) ----
export const watchPlatform = (fn: () => void) => { watchers.add(fn); return () => { watchers.delete(fn) } }
export const isAdBusy = () => busy
export const hasAccounts = () => accounts
export const platformUser = () => user
export const isPlatformMuted = () => platformMuted

// ---- ads ----
/** Whether a rewarded ad may be offered now. `gapSeconds`: minimum time since the last one watched. */
export const canOfferRewarded = (gapSeconds: number) =>
  !!sdk && ads === 'on' && !busy && performance.now() - lastRewardedAt > gapSeconds * 1000

/** Shows an ad. Resolves true only if it was watched to the end; false when there is none, for whatever reason. */
export function showAd(type: AdType): Promise<boolean> {
  if (!sdk || busy || ads === 'off') return Promise.resolve(false)
  const s = sdk
  setGameplay(false)
  return new Promise((resolve) => {
    const block = (on: boolean) => { busy = on; changed() }
    const end = (watched: boolean) => {
      clearTimeout(timer)
      setMuted('ad', false)
      block(false)
      resolve(watched) // only the first call counts
    }
    const timer = setTimeout(() => end(false), AD_START_TIMEOUT_MS)
    block(true)
    try {
      s.ad.requestAd(type, {
        adStarted: () => { clearTimeout(timer); ads = 'on'; setMuted('ad', true); block(true) }, // mute only once it really starts
        adFinished: () => { ads = 'on'; if (type === 'rewarded') lastRewardedAt = performance.now(); end(true) },
        adError: (e) => {
          if (e?.code === 'adsDisabled' || e?.code === 'adblock') ads = 'off'
          else if (e?.code === 'unfilled' || e?.code === 'adCooldown') ads = 'on'
          end(false)
        },
      })
    } catch { end(false) }
  })
}
