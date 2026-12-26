/** Build step 0. Gives the seconds the whole window takes: how long the tracker takes on this device, and whether its answers hold up on the graphics chip. */
import type { Vec2 } from '../../../src/anim/types'
import { median, openFrames, type FrameSource, type Square } from '../../../src/review/frames'
import { LM, loadDetector, TRACK, type Delegate, type Detect, type Model } from '../../../src/review/tracker'

export type Report = (name: string, value: string | number) => void

/** Stop timing a tracker that would need longer than this for the window, seconds. */
const TOO_SLOW = 240
const SAMPLE = 60
const now = () => performance.now() / 1000

interface Run { perFrame: number; seek: number; detect: number; frames: number; found: number; loadS: number; warmS: number }

/** The square the player stays in, near enough. */
const around = (src: FrameSource, body: Vec2): Square => {
  const half = TRACK.firstHalf * src.height
  return { x: body[0] - half, y: body[1] - half, size: 2 * half }
}

async function time(src: FrameSource, model: Model, delegate: Delegate, square: Square, limit: number, say: (s: string) => void): Promise<Run> {
  const t0 = now()
  const { detect, close } = await loadDetector('./pose', {
    model, delegate, on: (bytes) => say(`Loading the tracker, ${(bytes / 1e6).toFixed(0)} MB`),
  })
  const loadS = now() - t0
  const seeks: number[] = []
  // with nobody found the tracker does half the work; on a real swing somebody nearly always is
  const looks: number[] = []
  const empty: number[] = []
  let warmS = 0
  let found = 0
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length)
  const each = () => mean(seeks) + mean(looks.length ? looks : empty)
  const of = src.frameTimes.length
  try {
    for (let frame = 0; frame < of; frame++) {
      const t = now()
      const picture = await src.grab(frame, square, TRACK.crop)
      const t1 = now()
      const people = detect(picture)
      seeks.push(t1 - t)
      // the first look also sets the model up
      if (!frame) warmS = now() - t1
      else (people.length ? looks : empty).push(now() - t1)
      if (people.length) found++
      say(`Testing: frame ${frame + 1} of ${Math.min(of, limit)}`)
      if (frame + 1 >= limit || (frame + 1 >= SAMPLE && each() * of > TOO_SLOW)) break
    }
  } finally {
    close()
  }
  return { perFrame: each(), seek: median(seeks), detect: median(looks.length ? looks : empty), frames: seeks.length, found, loadS, warmS }
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200)
const ms = (s: number) => `${Math.round(s * 1000)} ms`

/** How far apart two trackers put the same joints, share of body height. Null when neither had anyone to compare. */
async function compare(src: FrameSource, a: Detect, b: Detect, square: Square): Promise<number | null> {
  const gaps: number[] = []
  const step = Math.max(1, Math.floor(src.frameTimes.length / 10))
  for (let frame = 0; frame < src.frameTimes.length; frame += step) {
    const picture = await src.grab(frame, square, TRACK.crop)
    const [p, q] = [a(picture)[0], b(picture)[0]]
    if (!p || !q) continue
    const middle = (l: number, r: number): Vec2 => [(p.at[l][0] + p.at[r][0]) / 2, (p.at[l][1] + p.at[r][1]) / 2]
    const [s, h] = [middle(LM.shoulderL, LM.shoulderR), middle(LM.hipL, LM.hipR)]
    const body = TRACK.bodyPerTorso * Math.hypot(s[0] - h[0], s[1] - h[1])
    for (const j of Object.values(LM)) gaps.push(Math.hypot(p.at[j][0] - q.at[j][0], p.at[j][1] - q.at[j][1]) / body)
  }
  return gaps.length ? median(gaps) : null
}

export async function runTiming(video: HTMLVideoElement, contact: number, body: Vec2, report: Report, say: (s: string) => void): Promise<number> {
  const signal = new AbortController().signal
  say('Getting ready')
  let t = now()
  const src = await openFrames(video, contact, signal)
  const readS = now() - t
  const count = src.frameTimes.length
  report('Video', `${src.width} × ${src.height}`)
  report('Frames in the window', `${count} (${src.filled.size} skipped by the browser)`)
  report('Reading the frame times', `${readS.toFixed(1)} s`)
  const square = around(src, body)

  let heavy: Run | null = null
  let used: Delegate = 'GPU'
  for (const delegate of ['GPU', 'CPU'] as const) {
    try {
      heavy = await time(src, 'heavy', delegate, square, Infinity, say)
      used = delegate
      break
    } catch (e) {
      report(`Heavy model, ${delegate}`, `failed: ${message(e)}`)
    }
  }
  if (!heavy) throw new Error('The heavy model would not run on this device.')
  const full = readS + heavy.loadS + heavy.warmS + heavy.perFrame * count
  report('Heavy model runs on', used)
  report('Loading it', `${heavy.loadS.toFixed(1)} s, first look ${heavy.warmS.toFixed(1)} s`)
  report('Per frame', `${ms(heavy.perFrame)} (moving the video ${ms(heavy.seek)}, tracking ${ms(heavy.detect)})`)
  report('Frames timed', heavy.frames)
  report('Whole window, heavy model', `${full.toFixed(0)} s (limit 90 s)`)
  report('Frames with someone found', heavy.found)

  try {
    const light = await time(src, 'full', used, square, 30, say)
    report('Whole window, lighter model', `about ${(readS + light.loadS + light.warmS + light.perFrame * count).toFixed(0)} s`)
  } catch (e) {
    report('Lighter model', `failed: ${message(e)}`)
  }

  // some graphics chips give wrong answers quietly
  if (used === 'GPU') {
    say('Checking the graphics chip gives the same answers')
    try {
      const gpu = await loadDetector('./pose', { delegate: 'GPU' })
      const cpu = await loadDetector('./pose', { delegate: 'CPU' })
      t = now()
      const gap = await compare(src, gpu.detect, cpu.detect, square)
      gpu.close()
      cpu.close()
      report('Graphics chip against processor', gap === null ? 'nobody to compare' : `${(gap * 100).toFixed(1)}% of body height apart`)
    } catch (e) {
      report('Graphics chip against processor', `failed: ${message(e)}`)
    }
  }
  return full
}
