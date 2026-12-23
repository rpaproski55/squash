#!/usr/bin/env node
/*
 * Self-check pictures (design.md step 8): the solved skeleton drawn over each
 * marked frame's crop, with Claude's marks as dots.
 *
 *   node tools/swing-test/overlay.mjs <id> [--fix]
 *
 * Writes .video-test/swing/<id>/overlay/fNNNNN.jpg
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { DATA, withModules } from './load.mjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const [id] = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const round = process.argv.includes('--fix') ? 'fix' : 'first'
const at = (...p) => join(DATA, id ?? '', ...p)
const read = (f) => JSON.parse(readFileSync(f, 'utf8'))
if (!id || !existsSync(at(`draft-${round}.json`))) {
  console.error('Usage: overlay.mjs <id> [--fix], after run.mjs fit')
  process.exit(1)
}
const info = read(at('info.json'))
const swing = read(at(`draft-${round}.json`))
const passes = [read(at('pass1.json')), read(at('pass2.json'))]

const BONES = [
  ['head', 'shoulderL'], ['head', 'shoulderR'], ['shoulderL', 'shoulderR'], ['shoulderL', 'hipL'], ['shoulderR', 'hipR'], ['hipL', 'hipR'],
  ['hipL', 'kneeL'], ['kneeL', 'ankleL'], ['ankleL', 'toeL'], ['hipR', 'kneeR'], ['kneeR', 'ankleR'], ['ankleR', 'toeR'],
  ['shoulderL', 'elbowL'], ['elbowL', 'handL'], ['shoulderR', 'elbowR'], ['elbowR', 'handR'], ['handR', 'racquetHead'],
]
const colour = (j) => (j.endsWith('L') ? '#19c2ff' : j.endsWith('R') || j === 'racquetHead' ? '#ff5a2a' : '#ffffff')

await withModules(['/src/swing/fit.ts', '/src/anim/camera.ts'], async ({ placeSwing, jointOf }, { makeProjector }) => {
  const P = makeProjector(swing.camera, info.width, info.height)
  const out = at('overlay')
  mkdirSync(out, { recursive: true })
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1000, height: 1000 } })
  for (const crop of read(at('crops.json'))) {
    const t = info.frameTimes[crop.frame] - swing.contactTime
    const image = at('crops', `f${String(crop.frame).padStart(5, '0')}.jpg`)
    if (!existsSync(image) || !passes[0].some((m) => m.frame === crop.frame)) continue
    const f = placeSwing(swing, t)
    const px = (j) => {
      const q = P.project(jointOf(f, j))
      return [((q.x - crop.x) / crop.size) * 1000, ((q.y - crop.y) / crop.size) * 1000]
    }
    const lines = BONES.map(([a, b]) => {
      const [p, q] = [px(a), px(b)]
      return `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${colour(b)}" stroke-width="4"/>`
    })
    const dots = passes.flatMap((pass) =>
      Object.entries(pass.find((m) => m.frame === crop.frame)?.joints ?? {})
        .filter(([, m]) => m.seen !== 'hidden')
        .map(([j, m]) => `<circle cx="${m.x}" cy="${m.y}" r="6" fill="none" stroke="${colour(j)}" stroke-width="2"/>`))
    const data = readFileSync(image).toString('base64')
    await page.setContent(`<body style="margin:0"><svg width="1000" height="1000" viewBox="0 0 1000 1000">
      <image href="data:image/jpeg;base64,${data}" width="1000" height="1000"/>${lines.join('')}${dots.join('')}
      <text x="10" y="30" fill="#fff" stroke="#000" stroke-width="4" paint-order="stroke" font-size="24">frame ${crop.frame}, ${t.toFixed(2)} s. Blue = left, orange = right.</text></svg></body>`)
    await page.screenshot({ path: join(out, `f${String(crop.frame).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 85 })
  }
  await browser.close()
  console.log(`Overlays in ${out}`)
})
