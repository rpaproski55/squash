#!/usr/bin/env node
/*
 * End to end on made-up clips: the stock swing, altered, drawn on the court from
 * a known camera and encoded with ffmpeg, goes through every step, with marks
 * projected from the known pose. No real footage.
 *
 *   node tools/swing-test/e2e.mjs [outDir]     (default: a temporary folder; must be unused)
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer as createHttp } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { createServer } from 'vite'

const { chromium } = createRequire(import.meta.url)('playwright')
const here = import.meta.dirname
const root = join(here, '..', '..')
const out = process.argv[2] ?? mkdtempSync(join(tmpdir(), 'swing-e2e-'))
const data = join(out, 'data')
const env = { ...process.env, SWING_DATA: data, SWING_RECORD: join(out, 'swing-test.md') }
const W = 1280
const H = 720
const FPS = 30
const write = (file, value) => writeFileSync(file, JSON.stringify(value))
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const node = (script, ...args) => execFileSync('node', [join(here, script), ...args], { env, encoding: 'utf8' })
const check = (ok, what) => {
  if (!ok) throw new Error(`FAILED: ${what}`)
  console.log(`ok  ${what}`)
}

if (existsSync(data)) throw new Error(`${out} was used before. Give a new folder.`)
mkdirSync(data, { recursive: true })
writeFileSync(env.SWING_RECORD, '# e2e\n\n<!-- results -->\n')
execFileSync('npx', ['vite', 'build', '-c', 'tools/swing-test/vite.config.ts'], { cwd: root, stdio: 'ignore' })

const browser = await chromium.launch()

// 1. Draw and encode the clips with the app's own renderer.
const vite = await createServer({ root, configFile: false, logLevel: 'error', server: { port: 0, hmr: false, watch: null } })
await vite.listen()
const cases = [['c1', 'behind'], ['c2', 'behind-right'], ['c3', 'side']]
const truths = {}
{
  const page = await browser.newPage()
  const { synthetic } = await vite.ssrLoadModule('/src/swing/synthetic.ts')
  await page.route('**/blank.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><canvas></canvas>' }))
  await page.goto(`${vite.resolvedUrls.local[0]}blank.html`)
  for (const [i, [id, angle]] of cases.entries()) {
    const s = synthetic({ angle, seed: i + 1, fps: FPS })
    truths[id] = s
    const dir = join(out, 'frames', id)
    mkdirSync(dir, { recursive: true })
    for (let n = 0; n < s.info.frameTimes.length; n++) {
      const t = s.info.frameTimes[n] - 3
      const url = await page.evaluate(async ({ truth, camera, t, n, W, H }) => {
        const [{ CanvasStageRenderer }, { placeSwing }, css] = await Promise.all([
          import('/src/anim/render/canvas.ts'), import('/src/swing/fit.ts'), import('/src/styles.css?inline'),
        ])
        const { STAGE_TOKENS } = await import('/src/anim/render/colors.ts')
        if (!document.querySelector('style')) document.head.append(Object.assign(document.createElement('style'), { textContent: css.default }))
        const styles = getComputedStyle(document.documentElement)
        const colors = Object.fromEntries(STAGE_TOKENS.map((k) => [k, styles.getPropertyValue('--' + k).trim()]))
        const canvas = document.querySelector('canvas')
        const r = new CanvasStageRenderer(canvas)
        r.resize(W, H, 1)
        r.draw({ t: 0, tau: 0, camera, figures: [placeSwing(truth, t)], colors, size: { w: W, h: H } })
        // the frame number in binary, so the page check can read which frame is on screen
        const ctx = canvas.getContext('2d')
        for (let b = 0; b < 9; b++) {
          ctx.fillStyle = (n >> b) & 1 ? '#fff' : '#000'
          ctx.fillRect(b * 5, 0, 5, 5)
        }
        return canvas.toDataURL('image/jpeg', 0.92)
      }, { truth: s.truth, camera: s.camera, t, n, W, H })
      writeFileSync(join(dir, `f${String(n).padStart(5, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64'))
    }
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', join(dir, 'f%05d.jpg'),
      '-c:v', 'libvpx-vp9', '-b:v', '3M', '-deadline', 'realtime', '-cpu-used', '5', '-pix_fmt', 'yuv420p', join(out, `${id}.webm`)])
    node('frames.mjs', 'probe', join(out, `${id}.webm`), id, angle)
  }
  await page.close()
}
await vite.close()

// 2. Serve the built page with a stand-in database.
const site = join(root, '.video-test', 'swing', 'page')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }
const http = createHttp((req, res) => {
  const path = req.url === '/' ? '/index.html' : req.url.split('?')[0]
  try {
    const body = readFileSync(join(site, path))
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404).end()
  }
}).listen(0)
const url = `http://localhost:${http.address().port}/`
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
const stubDb = () => {
  const subs = {}
  const get = (p) => localStorage.getItem('db:' + p)
  const snap = (p) => ({ exists: get(p) !== null, data: () => JSON.parse(get(p)) })
  const doc = (p) => ({
    get: async () => snap(p),
    set: async (v) => {
      localStorage.setItem('db:' + p, JSON.stringify(v))
      for (const f of subs[p] ?? []) f(snap(p))
    },
    onSnapshot: (next) => {
      ;(subs[p] ??= new Set()).add(next)
      setTimeout(() => next(snap(p)))
      return () => subs[p].delete(next)
    },
  })
  window.db = { doc }
  window.claude = { use: async () => window.db }
}
await context.addInitScript(stubDb)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const getDoc = (p) => page.evaluate((p) => JSON.parse(localStorage.getItem('db:' + p)), p)
const setDoc = (p, v) => page.evaluate(([p, v]) => window.db.doc(p).set(v), [p, v])
const button = (name) => page.getByRole('button', { name, exact: true })
const scrub = (value) => page.getByLabel('Scrub').evaluate((el, v) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v))
  el.dispatchEvent(new Event('input', { bubbles: true }))
}, value)
const settle = async () => {
  await page.waitForTimeout(100)
  await page.waitForFunction(() => !document.querySelector('video')?.seeking)
  await page.waitForTimeout(100)
}
/** The frame the video is really showing, read from its stamp. */
const shown = () => page.evaluate(() => {
  const v = document.querySelector('video')
  const c = Object.assign(document.createElement('canvas'), { width: v.videoWidth, height: v.videoHeight })
  const x = c.getContext('2d')
  x.drawImage(v, 0, 0)
  let n = 0
  for (let b = 0; b < 9; b++) if (x.getImageData(b * 5 + 2, 2, 1, 1).data[0] > 128) n |= 1 << b
  return n
})
const chooseClip = async (id, name) => {
  await button(name).click()
  await page.locator('input[type=file]').setInputFiles(join(out, `${id}.webm`))
  await page.waitForFunction(() => document.querySelector('video')?.readyState >= 2)
}
const NAMES = { c1: 'Clip 1', c2: 'Clip 2', c3: 'Clip 3' }
const POSITIONS = { ready: 'Ready', backswing: 'Backswing', contact: 'Contact', follow: 'Follow-through', recovery: 'Recovery' }

await page.goto(url)
await page.locator('input[type=number]').fill('175')
await button('Save').click()
await page.getByText('Saved', { exact: true }).waitFor()
check((await getDoc('settings/player')).heightCm === 175, 'height is saved')

/** Claude's side of one clip: what /replay-swing does, with marks from the known pose. */
function mark(id) {
  const s = truths[id]
  const dir = join(data, id)
  const k = W / s.info.width
  const info = read(join(dir, 'info.json'))
  check(info.frameTimes.length === s.info.frameTimes.length, `${id}: every frame is read`)
  write(join(dir, 'events.json'), s.marks.events)
  write(join(dir, 'court.json'), s.marks.court.map((c) => ({ point: c.point, x: c.x * k, y: c.y * k })))
  check(node('run.mjs', 'camera', id).includes('Pass.'), `${id}: the camera gate passes`)
  node('run.mjs', 'plan', id)
  const { frames } = read(join(dir, 'plan.json'))
  check(frames.join() === s.marks.passes[0].map((f) => f.frame).join(), `${id}: ${frames.length} frames planned`)
  node('frames.mjs', 'all', id, String(frames[0]), String(frames.at(-1)))
  for (const c of s.marks.crops) node('frames.mjs', 'crop', id, String(c.frame), String(c.x * k), String(c.y * k), String(c.size * k))
  const crops = new Map(read(join(dir, 'crops.json')).map((c) => [c.frame, c]))
  write(join(dir, 'plants.json'), s.marks.plants)
  s.marks.passes.forEach((pass, i) => write(join(dir, `pass${i + 1}.json`), pass.map(({ frame, joints }) => {
    const from = s.marks.crops.find((c) => c.frame === frame)
    const to = crops.get(frame)
    const move = (v, a, b) => (((from[a] + (v / 1000) * from.size) * k - to[b]) / to.size) * 1000
    return { frame, joints: Object.fromEntries(Object.entries(joints).map(([j, m]) => [j, m.seen === 'hidden' ? m : { ...m, x: move(m.x, 'x', 'x'), y: move(m.y, 'y', 'y') }])) }
  })))
}
function solve(id, round) {
  const flags = round === 'fix' ? ['--fix'] : []
  console.log('   ', node('run.mjs', 'fit', id, '175', ...flags).trim().split('\n')[0])
  node('overlay.mjs', id, ...flags)
  node('run.mjs', 'freeze', id, 'e2e', ...flags)
  return read(join(data, id, `${round}.json`))
}

async function watchAndCheck(id, swing) {
  await page.getByText('Is that your swing?').waitFor()
  await button('Yes').click()
  await page.getByText('Check the solid parts').waitFor()
  check(await button('Finish').isDisabled(), `${id}: cannot finish before checking all five`)
  for (const name of Object.values(POSITIONS)) {
    await page.getByRole('button', { name: new RegExp(`^${name}( ✓)?$`) }).click()
    await button('Nothing wrong').click()
  }
  await button('Finish').click()
  return swing
}

const swings = {}
for (const [id] of cases) {
  const s = truths[id]
  const e = s.marks.events
  await chooseClip(id, NAMES[id])
  check((await page.locator('canvas').count()) === 0, `${id}: no mannequin before the tap`)
  await scrub(e.contact.frame / FPS + 0.01)
  await settle()
  await button('This is the shot').click()
  await page.getByText('Saved. Claude is working').waitFor()
  const clip = await getDoc(`clips/${id}`)
  write(join(data, id, 'tap.json'), clip)
  console.log('   ', node('frames.mjs', 'match', id, join(data, id, 'tap.json')).trim())
  const offset = read(join(data, id, 'info.json')).offset
  check(Math.abs(offset) < 0.5 / FPS, `${id}: the tapped frame is found (offset ${offset.toFixed(4)} s)`)
  await setDoc(`clips/${id}`, { ...clip, started: true })
  await page.getByText('Claude is working on this one.').waitFor()
  check((await button('This is the shot').count()) === 0, `${id}: the tap locks once Claude starts`)
  await page.reload()
  await page.getByRole('button', { name: NAMES[id], exact: true }).click()
  await page.getByText('Claude is working on this one.').waitFor()
  check(true, `${id}: the tap is still saved after a reload`)

  mark(id)
  swings[id] = solve(id, 'first')
  await setDoc(`swings/${id}`, swings[id])

  // step 3: the owner's five positions, with no replay
  await chooseClip(id, NAMES[id])
  await page.getByRole('button', { name: 'Lock in my five' }).waitFor()
  check((await page.locator('canvas').count()) === 0, `${id}: the replay is locked while marking`)
  for (const [k, name] of Object.entries(POSITIONS)) {
    await scrub(e[k].frame)
    await settle()
    check((await shown()) === e[k].frame, `${id}: stepping to ${name} shows that frame`)
    await button(`Set ${name} here`).click()
  }
  await button('Lock in my five').click()

  // step 4: which is yours, with no video
  await page.getByText('One of these is your swing').waitFor()
  check((await page.locator('video').count()) === 0 && (await page.locator('canvas').count()) === 2, `${id}: two mannequins and no video`)
  await page.screenshot({ path: join(out, `${id}-pick-390.png`), fullPage: true })
  await button('A is mine').click()

  // step 5: side by side
  await page.getByText('Is that your swing?').waitFor()
  await page.locator('video').waitFor()
  await page.waitForFunction(() => document.querySelector('video').readyState >= 2)
  await settle()
  let wrong = 0
  for (let i = 0; i < 20; i++) {
    const want = Math.floor(Math.random() * s.info.frameTimes.length)
    await scrub(want)
    await settle()
    const got = await shown()
    const drawn = Number(await page.locator('[data-frame]').getAttribute('data-frame'))
    if (got !== want || drawn !== want) {
      wrong++
      console.log("    seek", want, "video", got, "mannequin", drawn)
    }
  }
  check(wrong === 0, `${id}: video and mannequin show the same frame after 20 random seeks`)
  await button('1×').click()
  await scrub(0)
  await settle()
  await button('Play').click()
  await page.waitForTimeout(900)
  await button('Pause').click()
  await settle()
  const [got, drawn] = [await shown(), Number(await page.locator('[data-frame]').getAttribute('data-frame'))]
  check(got > 5 && Math.abs(got - drawn) <= 1, `${id}: they stay together while playing (${got} and ${drawn})`)
  await button('Contact').click()
  await settle()
  for (const [width, height] of [[390, 844], [1280, 800]]) {
    for (const scheme of ['light', 'dark']) {
      await page.setViewportSize({ width, height })
      await page.emulateMedia({ colorScheme: scheme })
      await settle()
      await page.screenshot({ path: join(out, `${id}-watch-${width}-${scheme}.png`), fullPage: true })
      const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      check(sideways <= 0, `${id}: no sideways scroll at ${width} ${scheme}`)
      if (width === 390) {
        const boxes = await page.locator('.box').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => r.bottom - r.top + 0))
        const [a, b] = await Promise.all([page.locator('.box').nth(0).boundingBox(), page.locator('.box').nth(1).boundingBox()])
        await page.evaluate(() => scrollTo(0, 0))
        const bottom = await page.locator('.box').nth(1).evaluate((el) => el.getBoundingClientRect().bottom)
        check(boxes.length === 2 && b.y > a.y && bottom <= 660, `${id}: phone stacks video over mannequin, both fit on screen`)
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ colorScheme: 'light' })
  await button('Side').click()
  await page.getByText('From here, depth is a guess.').waitFor()
  await page.screenshot({ path: join(out, `${id}-side-view.png`) })
  await button('Clip angle').click()
  await watchAndCheck(id, swings[id])
  await page.getByText('Done. Thank you').waitFor()
  check(true, `${id}: all steps done`)
}

// the fix round repeats steps 5 and 6 only
await setDoc('swings/c1-fix', solve('c1', 'fix'))
await chooseClip('c1', NAMES.c1)
await page.getByText('Round two').waitFor()
await watchAndCheck('c1 fix', null)
await page.getByText('Done. Thank you').waitFor()

mkdirSync(join(out, 'db', 'judgements'), { recursive: true })
for (const id of ['c1', 'c2', 'c3', 'c1-fix']) write(join(out, 'db', 'judgements', `${id}.json`), await getDoc(`judgements/${id}`))
console.log('   ', node('run.mjs', 'score', join(out, 'db')).trim())
const record = readFileSync(env.SWING_RECORD, 'utf8')
check(record.includes('**Result: pass**') && record.includes('After fixes (does not change the result): c1 yes'), 'the made-up run scores as a pass')
// a clip loaded in beside the page: nothing to choose, tap or type
const hosted = await browser.newContext({ viewport: { width: 390, height: 844 } })
await hosted.addInitScript(stubDb)
const phone = await hosted.newPage()
phone.on('pageerror', (e) => errors.push(e.message))
await phone.route('**/clips/c1.webm', (r) => r.fulfill({ contentType: 'video/webm', body: readFileSync(join(out, 'c1.webm')) }))
await phone.goto(url)
await phone.evaluate(([clip, swing]) => {
  localStorage.setItem('db:clips/c1', JSON.stringify(clip))
  localStorage.setItem('db:swings/c1', JSON.stringify(swing))
}, [{ angle: 'behind', duration: 6, video: './clips/c1.webm' }, swings.c1])
await phone.reload()
await phone.getByRole('button', { name: 'Lock in my five' }).waitFor()
await phone.waitForFunction(() => document.querySelector('video')?.readyState >= 2)
check(
  (await phone.locator('input[type=file], input[type=number], nav button').count()) === 0,
  'a loaded-in clip opens straight on the five moments',
)
await hosted.close()

check(errors.length === 0, `no page errors ${errors.join('; ')}`)

await browser.close()
http.close()
console.log(`Screenshots and record in ${out}`)
