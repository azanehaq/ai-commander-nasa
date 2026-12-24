// Renders covers.html to release/store/*.png with the installed Chrome.
// Needs playwright-core (not a dependency of the game): npm i --no-save --prefix frontend playwright-core
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const require = createRequire(join(process.env.PW_DIR ?? join(import.meta.dirname, '../../frontend'), 'x.js'))
const { chromium } = require('playwright-core')

const OUT = join(import.meta.dirname, '../../release/store')
mkdirSync(OUT, { recursive: true })
const SIZES = { landscape: '1920x1080', portrait: '800x1200', square: '800x800' } // docs.crazygames.com/requirements/game-covers
const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage()
await page.goto(pathToFileURL(join(import.meta.dirname, 'covers.html')).href)
for (const variant of ['a', 'b']) for (const [layout, size] of Object.entries(SIZES)) {
  const url = await page.evaluate(([l, v]) => window.render(l, v), [layout, variant])
  const file = `cover-${variant}-${layout}-${size}.png`
  writeFileSync(join(OUT, file), Buffer.from(url.split(',')[1], 'base64'))
  console.log(file)
}
await browser.close()
