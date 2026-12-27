/**
 * The private check page, one step at a time: time this phone on a made-up clip,
 * then open a clip of your own, tap yourself at contact and review it. Plain on
 * purpose: no app screens before the bar passes.
 */
import '../../../src/styles.css'
import './page.css'
import type { Vec2 } from '../../../src/anim/types'
import type { Sample } from '../../../src/review/claudeReader'
import { openFrames } from '../../../src/review/frames'
import { openFile, wake, type Attempt } from '../../../src/review/openVideo'
import { openBar, type BarInput } from './bar'
import { runTiming } from './timing'

interface Limits { images?: { maxCount: number; maxInputBytes: number; mediaTypes: string[] }; modelTiers?: string[] }
interface Doc { set: (value: object) => Promise<unknown>; get: () => Promise<{ exists: boolean; data: () => unknown }> }
interface Db { doc: (path: string) => Doc }
interface Claude { use(name: 'db'): Promise<Db | null>; use(name: 'sample'): Promise<(Omit<Sample, 'limits'> & { limits: () => Promise<Limits> }) | null> }
const claude = (window as unknown as { claude?: Claude }).claude

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
/** The made-up clip beside the page (made-up-clip.mjs): when the ball is hit, and where the body is. */
const MADE_UP = { url: './made-up.mp4', contact: 3, body: [1250, 500] as Vec2 }
const LIMIT_S = 90
let running = false
let closeBar: (() => void) | null = null
const video = el<HTMLVideoElement>('video')
const scrub = el<HTMLInputElement>('scrub')
const start = el<HTMLButtonElement>('start')
// fetched whole and up front: a server may not let a video jump about, and Start has to play it at once
let madeUp: Blob | null = null
void fetch(MADE_UP.url).then(async (r) => {
  if (!r.ok) throw new Error(String(r.status))
  madeUp = await r.blob()
  start.disabled = false
}).catch(() => say("The built-in clip didn't load. Reload the page."))
const reviewButton = el<HTMLButtonElement>('review')
const height = el<HTMLInputElement>('height')
const ring = el('ring')
const status = el('status')
const say = (text: string) => { status.textContent = text }

/** What this run found. Saved after every line, so a page that dies still says how far it got. */
const results: Record<string, string | number> = {}
const opened: Attempt[] = []
let chosen: { type: string; megabytes: number } | null = null
const runId = new Date().toISOString().replace(/[:.]/g, '-')
let db: Db | null = null
let saving: Promise<unknown> = Promise.resolve()
function save(state: string) {
  const doc = { state, device: navigator.userAgent, results: { ...results }, opened: [...opened], chosen }
  saving = saving.then(() => db?.doc(`checks/${runId}`).set(doc)).catch(() => { say(`${status.textContent} (Not saved: send a screenshot.)`) })
}
function report(name: string, value: string | number) {
  results[name] = value
  save('running')
}

let sample: Awaited<ReturnType<typeof readSample>> = null
let maxImages = 0
const readSample = async () => (await claude?.use('sample').catch(() => null)) ?? null
async function limits() {
  sample = await readSample()
  const found = await sample?.limits().catch(() => null)
  maxImages = found?.images?.maxCount ?? 0
  report('Images Claude takes at once', found?.images ? found.images.maxCount : 'none')
  if (found?.images) report('Largest image', `${Math.round(found.images.maxInputBytes / 1e6)} MB, ${found.images.mediaTypes.join(', ')}`)
  if (found?.modelTiers) report('Model tiers', found.modelTiers.join(', '))
}
/** What the page remembers of this phone between visits. */
interface Phone { timing: 'started' | 'done'; seconds?: number }
const rememberPhone = (phone: Phone) => void db?.doc('settings/phone').set(phone).catch(() => {})
const stored = async <T>(path: string) => {
  const found = await db?.doc(path).get().catch(() => null)
  return found?.exists ? (found.data() as T) : null
}
const verdict = (seconds: number) =>
  `This phone needs ${Math.round(seconds)} seconds a swing. ${seconds <= LIMIT_S ? `That's inside the ${LIMIT_S} second limit.` : `The limit is ${LIMIT_S}, so I'll switch to the lighter tracker.`}`
function toClip(words: string) {
  el('speed-result').textContent = words
  el('speed').hidden = true
  el('own').hidden = false
}
void (async () => {
  db = (await claude?.use('db').catch(() => null)) ?? null
  const player = await stored<{ heightCm: number }>('settings/player')
  if (player && !height.value) height.value = String(player.heightCm)
  const phone = await stored<Phone>('settings/phone')
  if (!running && phone?.timing === 'done') toClip(phone.seconds ? verdict(phone.seconds) : '')
  if (!running && phone?.timing === 'started') toClip("The speed check didn't finish last time. That's saved, so carry on here.")
  await limits()
  ready()
})()

let tap: Vec2 | null = null
const untap = () => {
  tap = null
  ring.hidden = true
  ready()
}
const heightCm = () => Number(height.value)
function ready() {
  el('go').hidden = !tap
  reviewButton.disabled = !(tap && maxImages && heightCm() >= 100 && heightCm() <= 230)
}
height.addEventListener('input', ready)

let file: File | null = null
/** The moments marked last, for a new tap at the same time of the same clip. */
let marked: { time: number; marks: BarInput['marked'] } | null = null
/** From a review that lost the player, back to the clip where it was. */
function again() {
  closeBar?.()
  closeBar = null
  el('stage').classList.remove('small')
  el('controls').hidden = false
  const at = marked?.time ?? video.currentTime
  go(at)
  say('Tap yourself again, or slide to another swing.')
}
/** Straight from a tap or a choice, with nothing awaited first, or an iPhone will not play it. */
async function openChosen() {
  if (!file) return
  closeBar?.()
  closeBar = null
  el('tap-to-show').hidden = true
  el('pick').hidden = false
  el('controls').hidden = true
  el('stage').classList.remove('small')
  untap()
  say('Opening your video…')
  const last = await openFile(video, file, (a) => {
    opened.push(a)
    save('opening')
  }).catch(() => null)
  save(last?.ended === 'open' ? 'opened' : 'not opened')
  if (last?.ended === 'needs-tap') {
    say('')
    el('tap-to-show').hidden = false
  } else if (last?.ended === 'open') {
    scrub.max = String(video.duration)
    go(video.duration / 2)
    el('controls').hidden = false
    say('')
  } else {
    el('pick').hidden = true
    say("Your phone wouldn't open that video here. What went wrong is saved, so there's nothing to send.")
  }
}
el<HTMLInputElement>('clip').addEventListener('change', (e) => {
  file = (e.target as HTMLInputElement).files?.[0] ?? null
  if (!file) return
  marked = null
  chosen = { type: file.type, megabytes: Math.round(file.size / 1e5) / 10 }
  void openChosen()
})
el('tap-to-show').addEventListener('click', () => void openChosen())
const go = (t: number) => {
  untap()
  video.currentTime = Math.max(0, Math.min(video.duration, t))
  scrub.value = String(video.currentTime)
}
scrub.addEventListener('input', () => go(Number(scrub.value)))
el('back').addEventListener('click', () => go(video.currentTime - 1 / 30))
el('forward').addEventListener('click', () => go(video.currentTime + 1 / 30))
el('stage').addEventListener('click', (e) => {
  if (running || el('controls').hidden) return
  const box = video.getBoundingClientRect()
  const [x, y] = [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height]
  tap = [x * video.videoWidth, y * video.videoHeight]
  ring.style.left = `${x * 100}%`
  ring.style.top = `${y * 100}%`
  ring.hidden = false
  ready()
})

reviewButton.addEventListener('click', async () => {
  if (!tap || !sample || running) return
  running = true
  const id = new Date().toISOString().replace(/[:.]/g, '-')
  const docs: Record<string, object> = {}
  const keep = (collection: string, fields: object) => {
    docs[collection] = { ...docs[collection], ...fields }
    // undefined is not JSON
    const doc = JSON.parse(JSON.stringify(docs[collection])) as object
    saving = saving.then(() => db?.doc(`${collection}/${id}`).set(doc)).catch(() => say("That didn't save. Take a screenshot before you go on."))
  }
  void db?.doc('settings/player').set({ heightCm: heightCm() }).catch(() => {})
  reviewButton.disabled = true
  const [tapTime, at] = [video.currentTime, tap]
  await wake(video)
  try {
    say('Reading every frame around the shot. This takes about 15 seconds.')
    const src = await openFrames(video, tapTime, new AbortController().signal)
    say('')
    closeBar?.()
    closeBar = openBar(el('bar'), {
      id, url: video.src, src, tapTime, tap: at, heightCm: heightCm(), sample: sample as Sample, maxImages, save: keep,
      marked: marked && Math.abs(marked.time - tapTime) < 0.01 ? marked.marks : undefined,
      onMarked: (marks) => { marked = { time: tapTime, marks } },
      wake: () => wake(video),
      again,
    })
    el('stage').classList.add('small')
    el('controls').hidden = true
  } catch (e) {
    say(e instanceof Error ? e.message : 'Something went wrong.')
  } finally {
    running = false
  }
})
start.addEventListener('click', async () => {
  if (running || !madeUp) return
  running = true
  start.disabled = true
  say('Starting…')
  // the frames are read off the video as it is shown, so it has to be on the page
  el('stage').classList.add('small')
  el('controls').hidden = true
  el('pick').hidden = false
  const first = openFile(video, madeUp, (a) => opened.push(a))
  rememberPhone({ timing: 'started' })
  const awake = await navigator.wakeLock?.request('screen').catch(() => null)
  const began = performance.now()
  try {
    const attempt = await first
    if (attempt.ended !== 'open') throw new Error(`The test clip didn't open (${attempt.ended}).`)
    const seconds = await runTiming(video, MADE_UP.contact, MADE_UP.body, report, say)
    report('This whole check took', `${((performance.now() - began) / 1000).toFixed(0)} s`)
    save('done')
    rememberPhone({ timing: 'done', seconds })
    await saving
    toClip(verdict(seconds))
    say(db ? '' : 'Not saved: send a screenshot of this page.')
  } catch (e) {
    report('Stopped', e instanceof Error ? e.message : String(e))
    save('failed')
    toClip("The speed check stopped early. What went wrong is saved, so there's nothing to send.")
    say('')
  } finally {
    await awake?.release().catch(() => {})
    el('pick').hidden = true
    running = false
    start.disabled = false
  }
})
