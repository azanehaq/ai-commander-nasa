// Records the two store preview videos from the real game (real speed, no sound), opening on the static cover.
// A bot plays: it taps when a planet dip is on the line and leaves traps alone. Time is stepped by hand, so every
// frame is captured however slow the screenshots are.
// Needs ffmpeg, playwright-core (see covers.mjs) and the dev server: npm run dev, then node tools/store/video.mjs
import { createRequire } from 'node:module'
import { execFileSync, spawn } from 'node:child_process'
import { statSync } from 'node:fs'
import { join } from 'node:path'
const require = createRequire(join(process.env.PW_DIR ?? join(import.meta.dirname, '../../frontend'), 'x.js'))
const { chromium } = require('playwright-core')

const URL = process.env.GAME_URL ?? 'http://127.0.0.1:5173/'
const OUT = join(import.meta.dirname, '../../release/store')
const FPS = 60
const only = process.argv[2] // landscape or portrait; both when missing. COVER=b opens on the other cover
// 1080p at 16:9 and at 2:3
const VIDEOS = [
  { name: 'landscape-1920x1080', w: 960, h: 540, cover: 'cover-' + (process.env.COVER ?? 'a') + '-landscape-1920x1080.png' },
  { name: 'portrait-1080x1620', w: 540, h: 810, cover: 'cover-' + (process.env.COVER ?? 'a') + '-portrait-800x1200.png' },
].filter((v) => !only || v.name.startsWith(only))

/** Replaces the page's clock: nothing moves until __step(ms). */
function shim() {
  let now = 1000, id = 1
  const day = Date.now()
  let raf = new Map(), timers = new Map()
  performance.now = () => now
  Date.now = () => day + now
  window.requestAnimationFrame = (fn) => { raf.set(id, fn); return id++ }
  window.cancelAnimationFrame = (n) => { raf.delete(n) }
  window.setTimeout = (fn, ms = 0, ...a) => { timers.set(id, { at: now + ms, fn: () => fn(...a) }); return id++ }
  window.setInterval = (fn, ms) => { const n = id++; const go = () => { timers.set(n, { at: now + ms, fn: go }); fn() }; timers.set(n, { at: now + ms, fn: go }); return n }
  window.clearTimeout = window.clearInterval = (n) => { timers.delete(n) }
  window.__step = (ms) => {
    now += ms
    for (const [n, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) if (t.at <= now && timers.delete(n)) t.fn()
    const list = raf; raf = new Map()
    for (const fn of list.values()) fn(now)
    for (const a of document.getAnimations()) {
      if (a.playState === 'running') { a.pause(); a.currentTime ??= 0 }
      const next = (a.currentTime ?? 0) + ms, end = a.effect.getComputedTiming().endTime
      if (next >= end) a.finish(); else a.currentTime = next
    }
  }
  window.__play = () => { // the bot
    const g = window.__transit
    if (g && !g.over) for (const e of g.events) if (e.kind === 'planet' && !e.resolved && g.pos >= e.center - 0.01 && g.pos < e.center + 0.1) g.tap()
  }
}
const planets = JSON.parse(execFileSync(process.execPath, ['-e', `const c=require(${JSON.stringify(join(import.meta.dirname, '../../frontend/src/data/curves.json'))});console.log(JSON.stringify(c.filter(p=>p.type==='planet'&&p.playable).map(p=>p.koi)))`], { encoding: 'utf8' }))
const parts = (telescope, camera, solar, antenna, rocket, orbit) => ({ telescope, camera, solar, antenna, rocket, orbit })
const SAVE = {
  version: 3, coins: 1240, owned: parts(1, 2, 2, 2, 2, 1), equipped: parts(1, 2, 2, 2, 2, 1), unlockedSectors: 4, sector: 1,
  best: { 1: { score: 14250, stars: 3 }, 2: { score: 11800, stars: 3 }, 3: { score: 9300, stars: 2 } }, careerScore: 210000, runs: 22, firstRunDone: true, hangarHintSeen: true,
  settings: { sound: true, shake: true }, album: Object.fromEntries(planets.filter((_, i) => i % 5 !== 3).map((k) => [k, { at: '2026-12-20', seen: true, dupes: 1 }])), milestones: 3,
  daily: { lastPlayed: null, streak: 0, bestStreak: 4, lastScore: 0, lastStars: 0 }, xp: 4200, levelRewarded: 17, name: 'Nova', nameAsked: true, paint: 'emerald',
}

/** Runs in the page: tries seeds and picks the busiest stretch of a run (many planets, an eclipse or flare in between). */
async function busiest([save, sector, starType, seconds]) {
  const [{ Engine }, { runConfig }, { makeSetup }, curves] = await Promise.all(['engine.ts', 'run.ts', 'setup.ts'].map((f) => import('/src/game/' + f)).concat(import('/src/data/curves.json')))
  let best = { score: -1 }
  for (let seed = 1000 + starType; seed < 2500; seed += 5) {
    const g = new Engine(curves.default, runConfig(makeSetup(save, sector, seed))), at = new Map()
    while (!g.over) { g.update(1 / 60); for (const e of g.events) if (!at.has(e) && g.pos >= e.center) at.set(e, g.t) }
    for (let from = 20; from < 78; from += 0.5) {
      const kinds = [...at].filter(([, t]) => t > from + 0.3 && t < from + seconds - 0.7).map(([e]) => e.kind)
      const n = (k) => kinds.filter((x) => x === k).length
      const score = n('planet') * 2 + Math.min(1, n('eclipse')) * 2.5 + Math.min(1, n('flare')) * 1.5 - n('spot') * 2 - n('flat') * 2
      if (score > best.score) best = { score, seed, from, kinds }
    }
  }
  return best
}

const browser = await chromium.launch({ channel: 'chrome' })
for (const v of VIDEOS) {
  const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: 2 })
  const page = await ctx.newPage()
  await page.addInitScript(shim)
  await page.addInitScript((s) => { if (!localStorage.getItem('ai-commander-planet-hunter')) localStorage.setItem('ai-commander-planet-hunter', s) }, JSON.stringify(SAVE))
  await page.goto(URL)
  const cdp = await ctx.newCDPSession(page)
  const file = join(OUT, `preview-${v.name}.mp4`)
  const [W, H] = [v.w * 2, v.h * 2], still = 0.5, fade = 0.4
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-loop', '1', '-framerate', String(FPS), '-t', String(still + fade), '-i', join(OUT, v.cover),
    '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-filter_complex',
    `[0]scale=${W}:${H},setsar=1,format=yuv420p,settb=1/${FPS}[c];[1]scale=${W}:${H},setsar=1,format=yuv420p,settb=1/${FPS}[g];[c][g]xfade=transition=fade:duration=${fade}:offset=${still}[o]`,
    '-map', '[o]', '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] })
  let frames = 0
  const step = async (ms, play) => { await page.evaluate(([ms, play]) => { window.__step(ms); if (play) window.__play() }, [ms, play]); await page.evaluate(() => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0) })) }
  const skip = async (sec, play = false) => { for (let i = 0; i < sec * FPS; i++) await step(1000 / FPS, play) }
  const record = async (sec, play = false, each) => {
    for (let i = 0; i < Math.round(sec * FPS); i++) {
      await each?.(i / FPS)
      await step(1000 / FPS, play)
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95 })
      if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r))
      frames++
    }
  }
  const click = (name) => page.evaluate((n) => { const b = [...document.querySelectorAll('button')].find((b) => b.offsetParent && new RegExp(n).test(b.getAttribute('aria-label') ?? b.textContent)); if (!b) throw new Error('no button ' + n); b.click() }, name)
  const launch = async (seed) => { await page.evaluate((s) => { Math.random = () => s / 2 ** 32 }, seed); await click('LAUNCH · '); await step(1) }
  const skipLaunch = () => page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })))
  const reload = async (change) => {
    await page.evaluate((c) => { const k = 'ai-commander-planet-hunter'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), ...c })) }, change)
    await page.goto('about:blank'); await page.goto(URL); await skip(0.8)
  }

  const one = await page.evaluate(busiest, [SAVE, 1, 0, 5.6])
  const two = await page.evaluate(busiest, [{ ...SAVE, equipped: parts(2, 2, 2, 2, 2, 1) }, 4, 4, 6])
  console.log(one, two)
  await skip(0.8)
  await launch(one.seed); await skipLaunch(); await step(1)
  await skip(one.from, true); await record(5.6, true) // home field, combo running
  await reload({})
  await record(2.6, false, async (t) => { if (Math.abs(t - 0.9) < 0.005) await click('^\\s*BUY 220') }) // hangar: a bigger telescope
  await click('^Planet album'); await skip(0.3); await record(1.8, false, () => page.evaluate(() => window.scrollBy(0, 1.5)))
  await reload({ sector: 4 })
  await launch(two.seed); await skip(1.2); await record(1.4) // 1, liftoff
  await skipLaunch(); await step(1)
  await skip(two.from, true)
  await record(6, true)
  ff.stdin.end()
  await new Promise((ok, no) => ff.on('close', (c) => (c ? no(new Error('ffmpeg failed')) : ok())))
  console.log(`${file}: ${(still + frames / FPS).toFixed(1)} s, ${(statSync(file).size / 1024 / 1024).toFixed(1)} MB`)
  await ctx.close()
}
await browser.close()
