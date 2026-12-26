#!/usr/bin/env node
// Draws a made-up swing with the app's own mannequin, for timing a phone without anyone's video.
//   node tools/swing-review/made-up-clip.mjs <out.mp4>     contact is at 3.0 s, the body at 1250, 500
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'vite'

const { chromium } = createRequire(import.meta.url)('playwright')
const [out] = process.argv.slice(2)
if (!out) throw new Error('Usage: made-up-clip.mjs <out.mp4>')
const root = join(import.meta.dirname, '..', '..')
const dir = mkdtempSync(join(tmpdir(), 'made-up-'))
const vite = await createServer({ root, configFile: false, logLevel: 'error', server: { port: 0, hmr: false, watch: null } })
await vite.listen()
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const { synthetic } = await vite.ssrLoadModule('/src/swing/synthetic.ts')
  const s = synthetic({ angle: 'behind', seed: 1, fps: 30 })
  await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><canvas></canvas>' }))
  await page.goto(`${vite.resolvedUrls.local[0]}blank.html`)
  const shots = await page.evaluate(async ({ truth, camera, times }) => {
    const [{ CanvasStageRenderer }, { placeSwing }, { STAGE_TOKENS }, css] = await Promise.all([
      import('/src/anim/render/canvas.ts'), import('/src/swing/fit.ts'), import('/src/anim/render/colors.ts'), import('/src/styles.css?inline'),
    ])
    document.head.append(Object.assign(document.createElement('style'), { textContent: css.default }))
    const styles = getComputedStyle(document.documentElement)
    const colors = Object.fromEntries(STAGE_TOKENS.map((k) => [k, styles.getPropertyValue('--' + k).trim()]))
    const canvas = document.querySelector('canvas')
    const size = { w: 1280, h: 720 }
    const r = new CanvasStageRenderer(canvas)
    r.resize(size.w, size.h, 1)
    return times.map((t) => {
      r.draw({ t: 0, tau: 0, camera, figures: [placeSwing(truth, t)], colors, size })
      return canvas.toDataURL('image/jpeg', 0.92).split(',')[1]
    })
  }, { truth: s.truth, camera: s.camera, times: s.info.frameTimes.map((t) => t - 3) })
  shots.forEach((b64, n) => writeFileSync(join(dir, `f${String(n).padStart(5, '0')}.jpg`), Buffer.from(b64, 'base64')))
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', '30', '-i', join(dir, 'f%05d.jpg'),
    // drawn small and enlarged: with the finer outlines of a full-size drawing the tracker sees nobody
    '-vf', 'scale=1920:1080', '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out])
} finally {
  await browser.close()
  await vite.close()
  rmSync(dir, { recursive: true })
}
