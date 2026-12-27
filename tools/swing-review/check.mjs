#!/usr/bin/env node
/*
 * Opens the built check page in Chromium, as a phone would: the speed check, then opening one clip and tapping the player.
 *
 *   node tools/swing-review/check.mjs <clip> <contactSeconds> <x> <y> [screenshot.png]     x and y in video pixels
 *
 * With MISS=<x>,<y> as well, it taps there first, where nobody is, and then taps again.
 * With ANSWERS=<a dry.mjs run folder> it goes through the review instead, giving the replies kept there.
 */
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { extname, join } from 'node:path'

const { chromium } = createRequire(import.meta.url)('playwright')
const site = join(import.meta.dirname, '..', '..', '.video-test', 'review', 'page')
const [clip, at, x, y, shot] = process.argv.slice(2)
if (!y) throw new Error('Usage: check.mjs <clip> <contactSeconds> <x> <y> [screenshot.png]')

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.wasm': 'application/wasm' }
const http = createServer((req, res) => {
  const file = join(site, req.url === '/' ? 'index.html' : req.url.split('?')[0])
  if (!existsSync(file)) return res.writeHead(404).end()
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'content-length': statSync(file).size })
  createReadStream(file).pipe(res)
}).listen(0)
const url = `http://localhost:${http.address().port}/`

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
const outside = []
const errors = []
page.on('request', (r) => !r.url().startsWith(url) && !/^(blob|data):/.test(r.url()) && outside.push(r.url()))
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.text().startsWith('No replay') && console.log(m.text()))
const answers = process.env.ANSWERS
const reply = (kind) => JSON.parse(readFileSync(join(answers, kind, 'reply.json'), 'utf8'))
await page.exposeFunction('answer', (prompt) => {
  if (!prompt.includes('marking a squash')) return reply(prompt.includes('reading a squash court') ? 'court' : prompt.includes('timing one squash') ? 'moments' : 'coach')
  // the frames can differ a little from the kept run: this checks the page, not the marks
  const { frames } = reply('joints-1')
  const asked = prompt.match(/they are frames ([\d, ]+)\./)[1].split(',').map(Number)
  const nearest = (n) => frames.reduce((a, b) => (Math.abs(b.frame - n) < Math.abs(a.frame - n) ? b : a))
  return { frames: asked.map((frame) => ({ ...nearest(frame), frame })) }
})
await page.addInitScript((skipSpeed) => {
  window.saved = {}
  const uses = {
    db: { doc: (path) => ({ set: async (v) => { window.saved[path] = v }, get: async () => ({ exists: path === 'settings/phone' && skipSpeed, data: () => ({ timing: 'done', seconds: 60 }) }) }) },
    sample: { json: (prompt) => window.answer(prompt), limits: async () => ({ maxPromptBytes: 262144, images: { maxCount: 4, maxInputBytes: 2e7, mediaTypes: ['image/jpeg'] } }) },
  }
  window.claude = { use: async (name) => uses[name] ?? null }
}, !!answers)
await page.goto(url)
const tapAt = async (px, py) => {
  const [box, size] = await page.locator('#stage video').evaluate((v) => [v.getBoundingClientRect().toJSON(), [v.videoWidth, v.videoHeight]])
  await page.locator('#stage').click({ position: { x: (px / size[0]) * box.width, y: (py / size[1]) * box.height } })
}
const openClip = async (px, py) => {
  await page.locator('#clip').setInputFiles(clip)
  await page.locator('#scrub').waitFor({ timeout: 30_000 })
  if (shot) await page.screenshot({ path: shot.replace('.png', '-opened.png'), fullPage: true })
  await page.locator('#scrub').evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input')) }, at)
  await page.waitForTimeout(500)
  await tapAt(px, py)
  await page.locator('#review').waitFor()
}
if (answers) {
  // the lighter tracker is close enough here, and twice as fast
  await page.route('**/pose_landmarker_heavy.wasm', (r) => r.continue({ url: r.request().url().replace('heavy', 'full') }))
  const miss = process.env.MISS?.split(',')
  await openClip(...(miss ?? [x, y]))
  const press = (name) => page.getByRole('button', { name, exact: true }).click()
  await page.locator('#height').fill('180')
  await page.locator('#review').click()
  await page.locator('#bar button').first().waitFor()
  for (const n of [0, 1, 2]) {
    await page.locator('#bar input[type=range]').evaluate((el, v) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v)
      el.dispatchEvent(new Event('input', { bubbles: true }))
    }, String(34 + 4 * n))
    await page.waitForTimeout(700)
    await page.locator('#bar button', { hasText: /^Set / }).nth(n).click()
  }
  await press('Lock in my three')
  if (miss) {
    await page.getByRole('button', { name: 'Back to my video' }).waitFor({ timeout: 120_000 })
    console.log(await page.locator('#bar').innerText())
    console.log(await page.evaluate(() => Object.values(window.saved).filter((d) => d.why).map((d) => [d.why, JSON.stringify(d.seen)])))
    if (shot) await page.screenshot({ path: shot.replace('.png', '-miss.png'), fullPage: true })
    await press('Back to my video')
    await page.waitForTimeout(500)
    if (shot) await page.screenshot({ path: shot.replace('.png', '-again.png'), fullPage: true })
    await tapAt(x, y)
    await page.locator('#review').click()
  }
  const next = page.getByRole('button', { name: 'Yes', exact: true }).or(page.getByRole('button', { name: 'Try again' })).or(page.locator('#bar strong', { hasText: 'Saved.' }))
  await next.first().waitFor({ timeout: 900_000 })
  await page.locator('#bar button', { hasText: /contact/i }).first().click().catch(() => {})
  await page.waitForTimeout(1000)
  if (shot) await page.locator('#bar').screenshot({ path: shot })
  if (await page.getByRole('button', { name: 'Yes', exact: true }).count()) {
    await press('Yes')
    for (let n = 0; n < 3; n++) {
      await page.locator('.card .row').first().locator('button').nth(n).click()
      await press('Nothing wrong')
    }
    await press('Finish')
  }
  await page.waitForTimeout(500)
  if (shot) await page.locator('#bar').screenshot({ path: shot.replace('.png', '-done.png') })
  const saved = await page.evaluate(() => window.saved)
  for (const [path, doc] of Object.entries(saved)) console.log(path, Object.keys(doc).join(' '), `${JSON.stringify(doc).length} bytes`, doc.failed ?? '')
  console.log(await page.locator('#bar').innerText())
  console.log(`Page errors: ${errors.join('; ') || 'none'}`)
  await browser.close()
  http.close()
  process.exit()
}
if (shot) await page.screenshot({ path: shot })
await page.locator('#start').click()
await page.waitForFunction(() => Object.entries(window.saved).some(([path, d]) => path.startsWith('checks/') && ['done', 'failed'].includes(d.state)), null, { timeout: 900_000, polling: 1000 })
console.log(JSON.stringify(await page.evaluate(() => window.saved), null, 1))
await openClip(x, y)
if (shot) await page.screenshot({ path: shot.replace('.png', '-tapped.png'), fullPage: true })
console.log(`Requests to other sites: ${outside.length ? outside.join(', ') : 'none'}. Page errors: ${errors.join('; ') || 'none'}`)
await browser.close()
http.close()
