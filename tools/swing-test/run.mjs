#!/usr/bin/env node
/*
 * The steps of the swing test that run the TypeScript (design.md, steps 3-8).
 *
 *   node tools/swing-test/run.mjs camera <id>                       camera gate, before marking joints
 *   node tools/swing-test/run.mjs plan   <id>                       frames to mark, and the order for pass 2
 *   node tools/swing-test/run.mjs fit    <id> <heightCm> [--fix]    marks to a draft swing
 *   node tools/swing-test/run.mjs freeze <id> <model> [--fix]       hash and lock the swing
 *   node tools/swing-test/run.mjs score  <dbDir> [--unusable c3]    write handoffs/swing-review/swing-test.md
 *
 * Reads and writes .video-test/swing/<id>/ (gitignored). <dbDir> holds the
 * page's documents as judgements/*.json.
 */
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DATA, ROOT, withModules } from './load.mjs'

const fail = (msg) => { console.error(msg); process.exit(1) }
const read = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : fail(`Missing ${file}`))
const write = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n')

const argv = process.argv.slice(2)
const fix = argv.includes('--fix')
const unusableAt = argv.indexOf('--unusable')
const unusable = unusableAt >= 0 ? argv[unusableAt + 1].split(',') : []
const [cmd, a, b] = argv.filter((x, i) => !x.startsWith('--') && (unusableAt < 0 || i !== unusableAt + 1))
const round = fix ? 'fix' : 'first'
const at = (...p) => join(DATA, a, ...p)

async function camera() {
  const info = read(at('info.json'))
  await withModules(['/src/swing/calibrate.ts'], ({ calibrate, passesCameraGate, COURT_GATE_PX }) => {
    const first = calibrate(read(at('court.json')), info.angle, info.width, info.height)
    console.log(`Court error ${first.errorPx.toFixed(1)} px (gate ${COURT_GATE_PX}).`, passesCameraGate(first.errorPx) ? 'Pass.' : 'FAIL: re-mark once.')
    console.log('Camera', JSON.stringify({ pos: first.camera.pos.map((v) => +v.toFixed(2)), fov: +first.camera.fov.toFixed(1) }))
    // a moved phone: the same points marked on the last frame of the window
    if (existsSync(at('court-end.json'))) {
      const start = new Map(read(at('court.json')).map((c) => [c.point, c]))
      const moved = read(at('court-end.json'))
        .filter((c) => start.has(c.point))
        .map((c) => (Math.hypot(c.x - start.get(c.point).x, c.y - start.get(c.point).y) * 1920) / info.width)
        .sort((x, y) => x - y)
      const median = moved[moved.length >> 1] ?? 0
      console.log(`Phone movement ${median.toFixed(1)} px.`, median > 8 ? 'FAIL: the clip is unusable.' : 'Pass.')
    }
  })
}

async function plan() {
  const info = read(at('info.json'))
  await withModules(['/src/swing/plan.ts'], ({ pickFrames, shuffled }) => {
    const frames = pickFrames(read(at('events.json')), info.frameTimes)
    const out = { frames, pass2: shuffled(frames, 17) }
    write(at('plan.json'), out)
    console.log(`${frames.length} frames, pass 1 in this order:\n${frames.join(' ')}\nPass 2 in this order:\n${out.pass2.join(' ')}`)
  })
}

async function fit() {
  const height = Number(b)
  if (!(height > 100 && height < 230)) fail('Give the player height in cm.')
  const info = read(at('info.json'))
  const marks = {
    clip: a,
    round,
    court: read(at('court.json')),
    events: read(at('events.json')),
    plants: read(at('plants.json')),
    crops: read(at('crops.json')),
    passes: [read(at('pass1.json')), read(at('pass2.json'))],
  }
  await withModules(['/src/swing/fit.ts', '/src/swing/calibrate.ts'], ({ fitSwing }, { passesCameraGate }) => {
    const swing = fitSwing(info, marks, height / 100)
    write(at(`draft-${round}.json`), swing)
    const q = swing.quality
    console.log(`Court ${q.courtErrorPx.toFixed(1)} px, passes differ by ${q.passDiffCm === null ? 'not measured' : `${q.passDiffCm.toFixed(1)} cm`}, fit ${q.fitErrorCm.toFixed(1)} cm.`)
    if (!passesCameraGate(q.courtErrorPx)) console.log('The camera gate FAILS: this swing cannot be frozen.')
    if (q.passDiffCm > 8) console.log('Marking is too loose to trust. The clip is still judged.')
  })
}

async function freeze() {
  if (!b) fail('Name the model that did the marking.')
  const out = at(`${round}.json`)
  if (existsSync(out)) fail(`${out} is already frozen. Nothing changes after that.`)
  const info = read(at('info.json'))
  if (typeof info.offset !== 'number') fail('Run frames.mjs match first: there is no time offset.')
  const swing = read(at(`draft-${round}.json`))
  await withModules(['/src/swing/calibrate.ts'], ({ passesCameraGate }) => {
    if (!passesCameraGate(swing.quality.courtErrorPx)) fail('The camera gate fails.')
    const frozen = { ...swing, model: b, frozenAt: new Date().toISOString(), offset: info.offset, aspect: info.width / info.height }
    const hash = createHash('sha256').update(JSON.stringify(frozen)).digest('hex')
    write(out, { ...frozen, hash })
    console.log(`Frozen ${out}\nsha256 ${hash}\nWrite it to the page as ${fix ? `swings/${a}-fix` : `swings/${a}`}.`)
  })
}

async function score() {
  if (!a) fail('Give the folder that holds judgements/*.json')
  const dir = join(a, 'judgements')
  const judgements = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => read(join(dir, f))) : []
  const swings = ['c1', 'c2', 'c3'].flatMap((id) =>
    ['first', 'fix'].map((r) => join(DATA, id, `${r}.json`)).filter(existsSync).map(read))
  await withModules(['/src/swing/bar.ts'], ({ report, afterFixes, recordMarkdown }) => {
    const r = report(swings, judgements, unusable)
    const file = process.env.SWING_RECORD ?? join(ROOT, 'handoffs', 'swing-review', 'swing-test.md')
    // only what is between the two markers is rewritten: notes after the second one stay
    const [head, rest = ''] = readFileSync(file, 'utf8').split('<!-- results -->')
    const tail = rest.split('<!-- /results -->')[1] ?? ''
    writeFileSync(file, `${head}<!-- results -->\n\n${recordMarkdown(r, afterFixes(swings, judgements)).trimEnd()}\n\n<!-- /results -->${tail || '\n'}`)
    console.log(`${r.result}: written to ${file}`)
  })
}

const commands = { camera, plan, fit, freeze, score }
if (!commands[cmd] || !a) fail('Usage: run.mjs camera|plan|fit|freeze|score … (see the top of the file)')
await commands[cmd]()
