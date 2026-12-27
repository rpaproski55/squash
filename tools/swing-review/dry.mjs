#!/usr/bin/env node
/*
 * Runs the real pipeline (src/review/run.ts) on a clip in Chromium, with the
 * questions for Claude written to files instead of sent.
 *
 *   node tools/swing-review/dry.mjs <id> <clip> <contactSeconds> <x> <y> <heightCm> [maxImages]
 *
 * Works in .video-test/review/runs/<id>/ (gitignored). When it needs an answer
 * it writes the prompt and images to a folder and stops; put the JSON answer
 * there as reply.json and run it again. The tracker's output is kept, so only
 * the first run is slow. Writes result.json at the end.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { extname, join, resolve } from 'node:path'
import { createServer } from 'vite'

const { chromium } = createRequire(import.meta.url)('playwright')
const root = resolve(import.meta.dirname, '..', '..')
const [id, clip, at, x, y, height, maxImages = '20'] = process.argv.slice(2)
if (!height) throw new Error('Usage: dry.mjs <id> <clip> <contactSeconds> <x> <y> <heightCm> [maxImages]')
const dir = join(root, '.video-test', 'review', 'runs', id)
mkdirSync(dir, { recursive: true })

const server = await createServer({ root, configFile: false, logLevel: 'error', server: { port: 0, hmr: false, watch: null }, optimizeDeps: { include: ['@mediapipe/tasks-vision'] } })
await server.listen()
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch()
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('page error:', e.message))
page.on('console', (m) => { if (m.type() === 'warning' && m.text().startsWith('No replay')) console.log(m.text()) })
await page.route('**/dry.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><video muted playsinline></video>' }))

const detections = join(dir, 'detect.json')
let calls = 0
await page.exposeFunction('ask', (prompt, images) => {
  // the joints can take several calls, so those folders are numbered
  const kind = prompt.includes('reading a squash court') ? 'court' : prompt.includes('timing one squash') ? 'moments' : prompt.includes('marking a squash') ? 'joints' : 'coach'
  const folder = join(dir, kind === 'joints' ? `joints-${++calls}` : kind)
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'prompt.md'), prompt)
  images.forEach((b64, i) => writeFileSync(join(folder, `image-${String(i + 1).padStart(2, '0')}.jpg`), Buffer.from(b64, 'base64')))
  const reply = join(folder, 'reply.json')
  if (existsSync(reply)) return JSON.parse(readFileSync(reply, 'utf8'))
  console.log(`Answer wanted: ${reply} (${images.length} images)`)
  return null
})
await page.exposeFunction('progress', (p) => { if (!p.done || p.done % 40 === 0) console.log(p.step, p.done ? `${p.done} of ${p.of}` : '') })
await page.goto(`${base}dry.html`)
const type = extname(clip) === '.webm' ? 'video/webm' : 'video/mp4'

const out = await page.evaluate(async ({ id, at, x, y, height, maxImages, stored, clip, type }) => {
  const [{ openFrames }, { loadDetector }, { createReview }, { claudeReader, promptVersion }] = await Promise.all(
    ['frames', 'tracker', 'run', 'claudeReader'].map((m) => import(`/src/review/${m}.ts`)))
  const video = document.querySelector('video')
  const bytes = Uint8Array.from(atob(clip), (c) => c.charCodeAt(0))
  video.src = URL.createObjectURL(new Blob([bytes], { type }))
  await new Promise((done, fail) => { video.onloadeddata = done; video.onerror = () => fail(new Error('the clip will not play')) })
  const { signal } = new AbortController()
  const src = await openFrames(video, at, signal)
  // kept by the picture asked for, so a changed tracking rule only looks at what is new
  const log = stored ?? {}
  let key = ''
  const { grab } = src
  src.grab = (frame, sq, out) => {
    key = [frame, sq.x, sq.y, sq.size].map(Math.round).join()
    return grab(frame, sq, out)
  }
  let loaded = null
  const detect = (picture) => (log[key] ??= loaded.detect(picture))
  loaded = await loadDetector('/.pose-model')
  const b64 = async (blob) => {
    let s = ''
    for (const b of new Uint8Array(await blob.arrayBuffer())) s += String.fromCharCode(b)
    return btoa(s)
  }
  const sample = {
    async json(prompt, { images }) {
      const reply = await window.ask(prompt, await Promise.all(images.map(b64)))
      if (!reply) throw new Error('waiting for an answer')
      return reply
    },
  }
  const review = createReview({ id, src, detect, reader: claudeReader(sample, maxImages), tapTime: at, tap: [x, y], heightCm: height })
  try {
    return { log, frameTimes: src.frameTimes, promptVersion, result: await review.run(signal, window.progress) }
  } catch (e) {
    return { log, frameTimes: src.frameTimes, error: `${e.name}: ${e.message}` }
  }
}, { id, at: Number(at), x: Number(x), y: Number(y), height: Number(height), maxImages: Number(maxImages), clip: readFileSync(clip).toString('base64'), type, stored: existsSync(detections) ? JSON.parse(readFileSync(detections, 'utf8')) : null })

writeFileSync(detections, JSON.stringify(out.log))
if (out.error) console.log(out.error)
else {
  writeFileSync(join(dir, 'result.json'), JSON.stringify({ ...out.result, frameTimes: out.frameTimes, promptVersion: out.promptVersion }))
  const { track, code, moments, metrics, coaching, swing, noReplay, armAgrees } = out.result
  console.log(JSON.stringify({
    frames: [track.frames[0].frame, track.frames.at(-1).frame], endedEarly: track.endedEarly, code, moments, metrics, armAgrees, noReplay,
    quality: swing?.quality, solidAtContact: swing && Object.entries(swing.sure.find((k) => k.t === 0).sure).filter(([, v]) => v).map(([k]) => k), coaching,
  }, null, 1))
}
await browser.close()
await server.close()
