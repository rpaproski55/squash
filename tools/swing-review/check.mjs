#!/usr/bin/env node
/*
 * Opens the built check page in Chromium, as a phone would, and runs it on one clip.
 *
 *   node tools/swing-review/check.mjs <clip> <contactSeconds> <x> <y> [screenshot.png]     x and y in video pixels
 */
import { createReadStream, existsSync, statSync } from 'node:fs'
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
await page.addInitScript(() => {
  window.saved = {}
  const uses = {
    db: { doc: (path) => ({ set: async (v) => { window.saved[path] = v } }) },
    sample: { limits: async () => ({ maxPromptBytes: 262144, images: { maxCount: 5, maxInputBytes: 2e7, mediaTypes: ['image/jpeg'] } }) },
  }
  window.claude = { use: async (name) => uses[name] ?? null }
})
await page.goto(url)
await page.locator('#clip').setInputFiles(clip)
await page.waitForFunction(() => document.querySelector('video').readyState >= 2)
await page.locator('#scrub').evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('input')) }, at)
await page.waitForTimeout(500)
const [box, size] = await page.locator('video').evaluate((v) => [v.getBoundingClientRect().toJSON(), [v.videoWidth, v.videoHeight]])
await page.locator('#stage').click({ position: { x: (x / size[0]) * box.width, y: (y / size[1]) * box.height } })
if (shot) await page.screenshot({ path: shot })
await page.locator('#start').click()
await page.waitForFunction(() => Object.values(window.saved).some((d) => d.state !== 'running'), null, { timeout: 900_000, polling: 1000 })
const [doc] = await page.evaluate(() => Object.values(window.saved))
console.log(doc.state, doc.results, await page.locator('#status').textContent())
if (shot) await page.screenshot({ path: shot.replace('.png', '-done.png'), fullPage: true })
console.log(`Requests to other sites: ${outside.length ? outside.join(', ') : 'none'}. Page errors: ${errors.join('; ') || 'none'}`)
await browser.close()
http.close()
