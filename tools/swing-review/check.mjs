#!/usr/bin/env node
/*
 * Goes through the built app in Chromium as a phone would: Today, the Swing review tab, choose a clip, tap, read, review,
 * rate, learn, log a score, then reload with the browser's storage wiped.
 *
 *   node tools/build-claude-page.mjs
 *   node tools/swing-review/check.mjs <clip> <contactSeconds> <x> <y> <answers> [shotsDir]
 *
 * x and y in video pixels. Claude is a stand-in that gives the replies kept in <answers>, a dry.mjs run folder.
 * LOST=1 taps an empty corner instead. DARK=1 uses the dark theme, WIDE=1 a computer's window.
 */
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { extname, join } from 'node:path'

const { chromium } = createRequire(import.meta.url)('playwright')
const site = join(import.meta.dirname, '..', '..', 'dist-page')
const [clip, at, x, y, answers, shots] = process.argv.slice(2)
if (!answers) throw new Error('Usage: check.mjs <clip> <contactSeconds> <x> <y> <answers> [shotsDir]')
if (shots) mkdirSync(shots, { recursive: true })

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' }
const http = createServer((req, res) => {
  const file = join(site, req.url === '/' ? 'index.html' : req.url.split('?')[0])
  if (!existsSync(file)) return res.writeHead(404).end()
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'content-length': statSync(file).size })
  createReadStream(file).pipe(res)
}).listen(0)
const url = `http://localhost:${http.address().port}/`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: process.env.WIDE ? { width: 1280, height: 800 } : { width: 390, height: 844 }, colorScheme: process.env.DARK ? 'dark' : 'light' })
const outside = []
const errors = []
page.on('request', (r) => !r.url().startsWith(url) && !/^(blob|data):/.test(r.url()) && outside.push(r.url()))
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => /^(No replay|Not copied|Not synced)/.test(m.text()) && console.log(m.text()))

const reply = (kind) => JSON.parse(readFileSync(join(answers, kind, 'reply.json'), 'utf8'))
const calls = []
await page.exposeFunction('answer', (prompt) => {
  const kind = prompt.includes('reading a squash court') ? 'court' : prompt.includes('timing one squash') ? 'moments' : prompt.includes('marking a squash') ? 'joints' : 'coach'
  calls.push(kind)
  if (kind !== 'joints') return reply(kind)
  // the frames can differ a little from the kept run: this checks the app, not the marks
  const { frames } = reply('joints-1')
  const asked = prompt.match(/they are frames ([\d, ]+)\./)[1].split(',').map(Number)
  const nearest = (n) => frames.reduce((a, b) => (Math.abs(b.frame - n) < Math.abs(a.frame - n) ? b : a))
  return { frames: asked.map((frame) => ({ ...nearest(frame), frame })) }
})
// kept here, so it outlives a wipe of the browser's storage
const kept = new Map()
await page.exposeFunction('dbSet', (path, value) => void (value ? kept.set(path, value) : kept.delete(path)))
await page.exposeFunction('dbList', (name) => [...kept].filter(([p]) => p.startsWith(`${name}/`)).map(([p, value]) => ({ id: p.split('/')[1], value })))
await page.addInitScript(() => {
  const uses = {
    db: {
      doc: (path) => ({ set: (v) => window.dbSet(path, v), delete: () => window.dbSet(path, null) }),
      collection: (name) => ({ get: async () => ({ docs: (await window.dbList(name)).map((d) => ({ id: d.id, data: () => Object.freeze(d.value) })), metadata: { fromCache: false } }) }),
    },
    sample: { json: (prompt) => window.answer(prompt), limits: async () => ({ images: { maxCount: 4 } }) },
  }
  window.claude = { use: async (name) => uses[name] ?? null }
})
let n = 0
const shot = async (name) => {
  if (!shots) return
  await page.waitForTimeout(500)
  await page.screenshot({ path: join(shots, `${++n}-${name}.png`), fullPage: true })
}
const button = (name) => page.getByRole('button', { name, exact: true })

await page.goto(url)
await page.getByRole('link', { name: 'Practise it' }).waitFor()
await shot('today')
await page.getByRole('link', { name: 'Swing review' }).click()
await page.locator('input[type=file]').waitFor({ state: 'attached' })
await shot('pick')
await page.locator('input[type=file]').setInputFiles(clip)
const scrub = page.getByLabel('Move through the video')
await scrub.waitFor({ timeout: 30_000 })
await scrub.evaluate((el, v) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}, at)
await page.waitForTimeout(500)
const [box, size] = await page.locator('.clip-stage video').evaluate((v) => [v.getBoundingClientRect().toJSON(), [v.videoWidth, v.videoHeight]])
const [px, py] = process.env.LOST ? [size[0] * 0.15, size[1] * 0.2] : [Number(x), Number(y)]
await page.locator('.clip-stage').click({ position: { x: (px / size[0]) * box.width, y: (py / size[1]) * box.height } })
await page.getByLabel('Your height in cm').fill('180')
await shot('tapped')
await button('Review this shot').click()
await page.waitForTimeout(8000)
await shot('reading')
if (await page.getByRole('navigation').isVisible()) errors.push('the tabs show during a review')
const began = Date.now()
await page.getByText('Measured').or(page.getByRole('alert')).first().waitFor({ timeout: 280_000 })
console.log(`Read in ${Math.round((Date.now() - began) / 1000 + 8)} s`)
await shot('review')
console.log(await page.locator('main').innerText())
if (await page.getByText('Is this right?').count()) {
  await button('Partly').first().click()
  await page.getByRole('link', { name: 'Learn it' }).first().click()
  await page.getByText('What to focus on').waitFor()
  await page.waitForTimeout(800)
  if (shots) await page.screenshot({ path: join(shots, `${++n}-lesson.png`) })
  await page.goBack()
  await button('Practise').first().click()
  await page.getByLabel('Forehand', { exact: true }).fill('6')
  await button('Save').click()
}
await page.waitForTimeout(500)
const review = page.url()
await page.goto('about:blank')
await page.goto(url)
await page.evaluate(() => new Promise((done) => { const r = indexedDB.deleteDatabase('squash'); r.onsuccess = r.onblocked = done }))
await page.goto('about:blank')
await page.goto(url)
// the drill was logged after the review, so Today has moved on and the review is in its own tab
await page.getByRole('link', { name: 'Swing review' }).click()
await page.getByText('Your reviews').waitFor()
await shot('reviews')
await page.goto(review)
await page.getByText('Choose the clip again').waitFor()
await shot('review-later')
for (const [path, value] of kept) console.log(path, `${JSON.stringify(value).length} bytes`)
console.log(JSON.stringify([...kept].find(([p]) => p.startsWith('swingLogs'))?.[1]))
console.log(`Calls: ${calls.join(', ')}. Requests to other sites: ${outside.join(', ') || 'none'}. Page errors: ${errors.join('; ') || 'none'}`)
await browser.close()
http.close()
