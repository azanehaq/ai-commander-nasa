// The CrazyGames wrapper and the save on top of it, against a fake SDK.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Cb = { adStarted: () => void; adFinished: () => void; adError: (e: { code: string }) => void }
const KEY = 'ai-commander-planet-hunter'
let ls: Map<string, string>
let calls: string[]
let cloud: Map<string, string>
let request: ((cb: Cb) => void)

function fakeSdk(over: object = {}) {
  const log = (n: string) => () => { calls.push(n) }
  return {
    environment: 'crazygames', init: async () => {},
    ad: { requestAd: (type: string, cb: Cb) => { calls.push(type); request(cb) }, hasAdblock: async () => false },
    game: {
      settings: { muteAudio: false }, addSettingsChangeListener: () => {},
      gameplayStart: log('start'), gameplayStop: log('stop'), loadingStart: log('loadStart'), loadingStop: log('loadStop'), happytime: log('happy'),
    },
    user: { isUserAccountAvailable: true, getUser: async () => null, showAuthPrompt: async () => ({ username: 'Late.User', profilePictureUrl: '' }), addAuthListener: () => {} },
    data: { getItem: (k: string) => cloud.get(k) ?? null, setItem: (k: string, v: string) => { cloud.set(k, v) } },
    ...over,
  }
}

/** Fresh modules with this SDK (or a blocked script), as after a page load. */
async function boot(sdk: object | 'blocked', hostname = 'game.crazygames.com') {
  vi.resetModules()
  let scripts = 0
  vi.stubGlobal('location', { hostname, search: '' })
  vi.stubGlobal('window', { CrazyGames: { SDK: sdk } })
  vi.stubGlobal('localStorage', { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => { ls.set(k, v) } })
  vi.stubGlobal('document', {
    createElement: () => ({}),
    head: { append: (s: { onload: () => void; onerror: () => void }) => { scripts++; queueMicrotask(() => (sdk === 'blocked' ? s.onerror() : s.onload())) } },
  })
  const p = await import('../src/platform/crazygames')
  const save = await import('../src/game/save')
  await p.initPlatform()
  return { p, save, scripts: () => scripts }
}

beforeEach(() => {
  ls = new Map(); cloud = new Map(); calls = []
  request = (cb) => { cb.adStarted(); cb.adFinished() }
  vi.spyOn(console, 'info').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); vi.useRealTimers() })

const boom = () => { throw new Error('sdk broken') }

describe('without a working SDK', () => {
  it('does not even load the script outside CrazyGames', async () => {
    const { p, scripts } = await boot(fakeSdk(), 'planet-hunter.example')
    expect(scripts()).toBe(0)
    expect(await p.showAd('midgame')).toBe(false)
    expect(p.canOfferRewarded(0)).toBe(false)
  })
  const broken: [string, object | 'blocked'][] = [
    ['script blocked', 'blocked'],
    ['init rejects', fakeSdk({ init: async () => boom() })],
    ['disabled environment', fakeSdk({ environment: 'disabled' })],
    ['every module throws', Object.defineProperties({ environment: 'crazygames', init: async () => {} }, { ad: { get: boom }, game: { get: boom }, data: { get: boom }, user: { get: boom } })],
  ]
  for (const [name, sdk] of broken) {
    it(`falls back quietly: ${name}`, async () => {
      const { p, save } = await boot(sdk)
      p.loadingDone(); p.setGameplay(true); p.setGameplay(false); p.happytime()
      expect(await p.showAd('midgame')).toBe(false)
      expect(await p.showAd('rewarded')).toBe(false)
      expect(p.isAdBusy()).toBe(false)
      save.writeSave({ ...save.freshSave(), coins: 77 })
      expect(JSON.parse(ls.get(KEY)!).coins).toBe(77)
      expect(save.loadSave().coins).toBe(77)
    })
  }
  it('gives up on an SDK that never answers', async () => {
    vi.useFakeTimers()
    const booting = boot(fakeSdk({ init: () => new Promise(() => {}) }))
    await vi.advanceTimersByTimeAsync(9000)
    expect(await (await booting).p.showAd('midgame')).toBe(false)
  })
})

describe('events', () => {
  it('reports each gameplay change once', async () => {
    const { p } = await boot(fakeSdk())
    p.loadingDone(); p.setGameplay(true); p.setGameplay(true); p.setGameplay(false); p.setGameplay(false)
    expect(calls).toEqual(['loadStart', 'loadStop', 'start', 'stop'])
  })
  it('follows the platform mute setting', async () => {
    let tell: (s: object) => void = () => {}
    const sdk = fakeSdk()
    Object.assign(sdk.game, { settings: { muteAudio: true }, addSettingsChangeListener: (fn: typeof tell) => { tell = fn } })
    const { p } = await boot(sdk)
    expect(p.isPlatformMuted()).toBe(true)
    tell({ muteAudio: false })
    expect(p.isPlatformMuted()).toBe(false)
  })
})

describe('identity', () => {
  const ada = { username: 'Ada_L', profilePictureUrl: 'https://images.crazygames.com/a.png' }
  it('uses the logged-in account', async () => {
    const { p } = await boot(fakeSdk({ user: { isUserAccountAvailable: true, getUser: async () => ada, addAuthListener: () => {} } }))
    await Promise.resolve()
    expect(p.hasAccounts()).toBe(true)
    expect(p.platformUser()).toEqual(ada)
  })
  it('lets guests play, and picks up a later login', async () => {
    let tell: (u: object) => void = () => {}
    const user = { ...fakeSdk().user, addAuthListener: (fn: typeof tell) => { tell = fn } }
    const { p } = await boot(fakeSdk({ user }))
    expect([p.hasAccounts(), p.platformUser()]).toEqual([true, null])
    tell(ada)
    expect(p.platformUser()).toEqual(ada)
  })
  it('logs in on request, and survives a cancelled login', async () => {
    const { p } = await boot(fakeSdk())
    await p.login()
    expect(p.platformUser()?.username).toBe('Late.User')
    const b = await boot(fakeSdk({ user: { ...fakeSdk().user, showAuthPrompt: async () => { throw { code: 'userCancelled' } } } }))
    await b.p.login()
    expect(b.p.platformUser()).toBeNull()
  })
  it('has no accounts on embedding sites or without the SDK', async () => {
    const never = () => { throw new Error('must not be called') }
    const { p } = await boot(fakeSdk({ user: { isUserAccountAvailable: false, getUser: never, addAuthListener: never } }))
    expect(p.hasAccounts()).toBe(false)
    expect((await boot('blocked')).p.hasAccounts()).toBe(false)
  })
})

describe('ads', () => {
  it('blocks the game during an ad and reports a finished one', async () => {
    const { p } = await boot(fakeSdk())
    let cb!: Cb
    request = (c) => { cb = c }
    p.setGameplay(true)
    const ad = p.showAd('rewarded')
    expect(p.isAdBusy()).toBe(true)
    expect(calls.at(-2)).toBe('stop') // gameplay stops before the request
    cb.adStarted(); cb.adFinished()
    expect(await ad).toBe(true)
    expect(p.isAdBusy()).toBe(false)
  })
  for (const code of ['adsDisabled', 'unfilled', 'adblock', 'adCooldown', 'other']) {
    it(`gives no reward on ${code}`, async () => {
      const { p } = await boot(fakeSdk())
      request = (cb) => cb.adError({ code })
      expect(await p.showAd('rewarded')).toBe(false)
      expect(p.isAdBusy()).toBe(false)
      expect(p.canOfferRewarded(0)).toBe(code === 'unfilled' || code === 'adCooldown')
    })
  }
  it('gives no reward if the ad fails after starting, even if "finished" follows', async () => {
    const { p } = await boot(fakeSdk())
    request = (cb) => { cb.adStarted(); cb.adError({ code: 'other' }); cb.adFinished() }
    expect(await p.showAd('rewarded')).toBe(false)
  })
  it('offers rewarded ads only once ads are known to work, and not again right away', async () => {
    const { p } = await boot(fakeSdk())
    expect(p.canOfferRewarded(0)).toBe(false) // a Basic Launch must never show a dead button
    await p.showAd('midgame')
    expect(p.canOfferRewarded(180)).toBe(true)
    await p.showAd('rewarded')
    expect(p.canOfferRewarded(180)).toBe(false)
  })
  it('carries on when an ad request is never answered', async () => {
    const { p } = await boot(fakeSdk())
    vi.useFakeTimers()
    request = () => {}
    const ad = p.showAd('midgame')
    await vi.advanceTimersByTimeAsync(15_000)
    expect(await ad).toBe(false)
    expect(p.isAdBusy()).toBe(false)
  })
})

describe('cloud save', () => {
  it('moves localStorage progress over once, then uses only the data module', async () => {
    const { save } = await boot(fakeSdk())
    ls.set(KEY, JSON.stringify({ ...save.freshSave(), coins: 321, firstRunDone: true }))
    expect(save.loadSave().coins).toBe(321)
    expect(JSON.parse(cloud.get(KEY)!).coins).toBe(321)
    save.writeSave({ ...save.loadSave(), coins: 400 })
    expect(save.loadSave().coins).toBe(400)
    expect(JSON.parse(ls.get(KEY)!).coins).toBe(321)
    cloud.clear() // another account on this browser must not inherit the old progress
    expect(save.loadSave().coins).toBe(0)
  })
  it('never overwrites existing cloud progress', async () => {
    const { save } = await boot(fakeSdk())
    ls.set(KEY, JSON.stringify({ ...save.freshSave(), coins: 1 }))
    cloud.set(KEY, JSON.stringify({ ...save.freshSave(), coins: 999 }))
    expect(save.loadSave().coins).toBe(999)
  })
  it('uses localStorage when the data module is disabled or full', async () => {
    const { save } = await boot(fakeSdk({ data: { getItem: boom, setItem: boom } }))
    save.writeSave({ ...save.freshSave(), coins: 5 })
    expect(save.loadSave().coins).toBe(5)
  })
  it('a full save is far below the 1 MB limit', async () => {
    const { save } = await boot(fakeSdk())
    const { PLANETS } = await import('../src/game/album')
    const s = save.freshSave()
    for (const p of PLANETS) s.album[p.koi] = { at: '2026-12-24', seen: true, dupes: 99999 }
    for (let i = 1; i <= 5; i++) s.best[i] = { score: 9_999_999, stars: 3 }
    expect(JSON.stringify(s).length).toBeLessThan(10_000)
  })
})
