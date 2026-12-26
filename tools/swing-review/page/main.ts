/** The private check page: pick a clip, tap yourself at contact, run. Plain on purpose: no app screens before the bar passes. */
import '../../../src/styles.css'
import './page.css'
import type { Vec2 } from '../../../src/anim/types'
import type { Sample } from '../../../src/review/claudeReader'
import { openFrames } from '../../../src/review/frames'
import { openBar } from './bar'
import { runTiming } from './timing'

interface Limits { images?: { maxCount: number; maxInputBytes: number; mediaTypes: string[] }; modelTiers?: string[] }
interface Doc { set: (value: object) => Promise<unknown>; get: () => Promise<{ exists: boolean; data: () => unknown }> }
interface Db { doc: (path: string) => Doc }
interface Claude { use(name: 'db'): Promise<Db | null>; use(name: 'sample'): Promise<(Omit<Sample, 'limits'> & { limits: () => Promise<Limits> }) | null> }
const claude = (window as unknown as { claude?: Claude }).claude

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const video = el<HTMLVideoElement>('video')
const scrub = el<HTMLInputElement>('scrub')
const start = el<HTMLButtonElement>('start')
const reviewButton = el<HTMLButtonElement>('review')
const height = el<HTMLInputElement>('height')
const ring = el('ring')
const status = el('status')
const say = (text: string) => { status.textContent = text }

/** What this run found. Saved after every line, so a page that dies still says how far it got. */
const results: Record<string, string | number> = {}
const runId = new Date().toISOString().replace(/[:.]/g, '-')
let db: Db | null = null
let saving: Promise<unknown> = Promise.resolve()
function save(state: string) {
  const doc = { state, device: navigator.userAgent, results: { ...results } }
  saving = saving.then(() => db?.doc(`checks/${runId}`).set(doc)).catch(() => { say(`${status.textContent} (Not saved: send a screenshot.)`) })
}
function report(name: string, value: string | number) {
  results[name] = value
  const row = document.createElement('tr')
  for (const text of [name, String(value)]) row.insertCell().textContent = text
  el('results').querySelector('tbody')!.append(row)
  el('results').hidden = false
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
void (async () => {
  db = (await claude?.use('db').catch(() => null)) ?? null
  const player = await db?.doc('settings/player').get().catch(() => null)
  if (player?.exists && !height.value) height.value = String((player.data() as { heightCm: number }).heightCm)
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
  start.disabled = !tap
  reviewButton.disabled = !(tap && maxImages && heightCm() >= 100 && heightCm() <= 230)
}
height.addEventListener('input', ready)

el<HTMLInputElement>('clip').addEventListener('change', (e) => {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (video.src) URL.revokeObjectURL(video.src)
  untap()
  closeBar?.()
  closeBar = null
  el('stage').hidden = false
  say('')
  video.src = URL.createObjectURL(file)
  el('pick').hidden = false
})
video.addEventListener('error', () => say("This phone can't play that file here. Try another clip."))
video.addEventListener('loadedmetadata', () => {
  scrub.max = String(video.duration)
  scrub.value = '0'
  video.currentTime = 0.001
})
const go = (t: number) => {
  untap()
  video.currentTime = Math.max(0, Math.min(video.duration, t))
  scrub.value = String(video.currentTime)
}
scrub.addEventListener('input', () => go(Number(scrub.value)))
el('back').addEventListener('click', () => go(video.currentTime - 1 / 30))
el('forward').addEventListener('click', () => go(video.currentTime + 1 / 30))
el('stage').addEventListener('click', (e) => {
  if (running) return
  const box = video.getBoundingClientRect()
  const [x, y] = [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height]
  tap = [x * video.videoWidth, y * video.videoHeight]
  ring.style.left = `${x * 100}%`
  ring.style.top = `${y * 100}%`
  ring.hidden = false
  ready()
})

let running = false
let closeBar: (() => void) | null = null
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
  start.disabled = reviewButton.disabled = true
  const [tapTime, at] = [video.currentTime, tap]
  try {
    say('Reading every frame around the shot. This takes about 15 seconds.')
    const src = await openFrames(video, tapTime, new AbortController().signal)
    say('')
    closeBar?.()
    closeBar = openBar(el('bar'), { id, url: video.src, src, tapTime, tap: at, heightCm: heightCm(), sample: sample as Sample, maxImages, save: keep })
    el('stage').classList.add('small')
  } catch (e) {
    say(e instanceof Error ? e.message : 'Something went wrong.')
  } finally {
    running = false
  }
})
start.addEventListener('click', async () => {
  if (!tap || running) return
  running = true
  const controls = [start, scrub, el<HTMLButtonElement>('back'), el<HTMLButtonElement>('forward'), el<HTMLInputElement>('clip')]
  for (const c of controls) c.disabled = true
  ring.hidden = true
  const awake = await navigator.wakeLock?.request('screen').catch(() => null)
  const began = performance.now()
  try {
    await runTiming(video, video.currentTime, tap, report, say)
    report('This whole check took', `${((performance.now() - began) / 1000).toFixed(0)} s`)
    save('done')
    await saving
    say(db ? 'Done. The timings are saved, so there is nothing to send.' : 'Done. Send a screenshot of the list below.')
  } catch (e) {
    report('Stopped', e instanceof Error ? e.message : String(e))
    save('failed')
    say(e instanceof Error ? e.message : 'Something went wrong.')
  } finally {
    await awake?.release().catch(() => {})
    running = false
    for (const c of controls) c.disabled = false
  }
})
