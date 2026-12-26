/** The private check page: pick a clip, tap yourself at contact, run. Plain on purpose: no app screens before the bar passes. */
import '../../../src/styles.css'
import './page.css'
import type { Vec2 } from '../../../src/anim/types'
import { runTiming } from './timing'

interface Limits { images?: { maxCount: number; maxInputBytes: number; mediaTypes: string[] }; modelTiers?: string[] }
interface Db { doc: (path: string) => { set: (value: object) => Promise<unknown> } }
interface Claude { use(name: 'db'): Promise<Db | null>; use(name: 'sample'): Promise<{ limits: () => Promise<Limits> } | null> }
const claude = (window as unknown as { claude?: Claude }).claude

const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const video = el<HTMLVideoElement>('video')
const scrub = el<HTMLInputElement>('scrub')
const start = el<HTMLButtonElement>('start')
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

async function limits() {
  const sample = await claude?.use('sample').catch(() => null)
  const found = await sample?.limits().catch(() => null)
  report('Images Claude takes at once', found?.images ? found.images.maxCount : 'none')
  if (found?.images) report('Largest image', `${Math.round(found.images.maxInputBytes / 1e6)} MB, ${found.images.mediaTypes.join(', ')}`)
  if (found?.modelTiers) report('Model tiers', found.modelTiers.join(', '))
}
void (async () => {
  db = (await claude?.use('db').catch(() => null)) ?? null
  await limits()
})()

let tap: Vec2 | null = null
const untap = () => {
  tap = null
  ring.hidden = true
  start.disabled = true
}

el<HTMLInputElement>('clip').addEventListener('change', (e) => {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (video.src) URL.revokeObjectURL(video.src)
  untap()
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
  start.disabled = false
})

let running = false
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
