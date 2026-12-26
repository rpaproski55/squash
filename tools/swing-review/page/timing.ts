/** Build step 0: how long the tracker takes on this device, and whether its answers hold up on the graphics chip. */
import type { Vec2 } from '../../../src/anim/types'
import { median, nearestFrame, openFrames, type FrameSource } from '../../../src/review/frames'
import { follow, LM, loadDetector, type Delegate, type Detect, type Model, type Track } from '../../../src/review/tracker'

export type Report = (name: string, value: string | number) => void

/** Stop timing a tracker that would need longer than this for the window, seconds. */
const TOO_SLOW = 240
const SAMPLE = 60
const now = () => performance.now() / 1000

interface Run { track: Track | null; perFrame: number; seek: number; detect: number; frames: number; loadS: number; warmS: number }

async function time(src: FrameSource, model: Model, delegate: Delegate, tapFrame: number, tap: Vec2, limit: number, say: (s: string) => void): Promise<Run> {
  const t0 = now()
  const { detect, close } = await loadDetector('./pose', {
    model, delegate, on: (bytes) => say(`Loading the ${model} model, ${(bytes / 1e6).toFixed(0)} MB`),
  })
  const loadS = now() - t0
  const seeks: number[] = []
  const looks: number[] = []
  let warmS = 0
  const timedSrc: FrameSource = {
    ...src,
    async grab(...args) {
      const t = now()
      const picture = await src.grab(...args)
      seeks.push(now() - t)
      return picture
    },
  }
  const timedDetect: Detect = (picture) => {
    const t = now()
    const found = detect(picture)
    // the first one also sets the model up
    if (!warmS) warmS = now() - t
    else looks.push(now() - t)
    return found
  }
  const enough = new AbortController()
  const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length)
  const each = () => mean(seeks) + mean(looks)
  let track: Track | null = null
  try {
    track = await follow(timedSrc, timedDetect, tapFrame, tap, (done, of) => {
      say(`Following you with the ${model} model (${delegate}): frame ${done} of ${of}`)
      if (done >= limit || (done >= SAMPLE && each() * of > TOO_SLOW)) enough.abort()
    }, enough.signal)
  } catch (e) {
    if (!enough.signal.aborted) throw e
  } finally {
    close()
  }
  return { track, perFrame: each(), seek: median(seeks), detect: median(looks), frames: seeks.length, loadS, warmS }
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200)
const ms = (s: number) => `${Math.round(s * 1000)} ms`

/** How far apart two trackers put the same joints, share of body height. */
async function compare(src: FrameSource, a: Detect, b: Detect, track: Track): Promise<number> {
  const gaps: number[] = []
  const step = Math.max(1, Math.floor(track.frames.length / 10))
  for (let i = 0; i < track.frames.length; i += step) {
    const f = track.frames[i]
    const hips: Vec2 = [(f.px[LM.hipL][0] + f.px[LM.hipR][0]) / 2, (f.px[LM.hipL][1] + f.px[LM.hipR][1]) / 2]
    const size = 1.6 * track.bodyPx
    const picture = await src.grab(f.frame, { x: hips[0] - size / 2, y: hips[1] - size / 2, size }, 768)
    const [p, q] = [a(picture)[0], b(picture)[0]]
    if (!p || !q) gaps.push(1)
    else for (const j of Object.values(LM)) gaps.push(Math.hypot(p.at[j][0] - q.at[j][0], p.at[j][1] - q.at[j][1]) * 1.6)
  }
  return median(gaps)
}

export async function runTiming(video: HTMLVideoElement, tapTime: number, tap: Vec2, report: Report, say: (s: string) => void) {
  const signal = new AbortController().signal
  say('Reading every frame around the shot')
  let t = now()
  const src = await openFrames(video, tapTime, signal)
  const readS = now() - t
  const count = src.frameTimes.length
  report('Video', `${src.width} × ${src.height}`)
  report('Frames in the window', `${count} (${src.filled.size} skipped by the browser)`)
  report('Reading the frame times', `${readS.toFixed(1)} s`)
  const tapFrame = nearestFrame(src.frameTimes, tapTime)

  let heavy: Run | null = null
  let used: Delegate = 'GPU'
  for (const delegate of ['GPU', 'CPU'] as const) {
    try {
      heavy = await time(src, 'heavy', delegate, tapFrame, tap, Infinity, say)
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
  if (heavy.track) {
    const { frames, endedEarly } = heavy.track
    report('Followed', `${frames.length} frames${endedEarly ? `, stopped ${endedEarly.side} the hit: ${endedEarly.why}` : ''}`)
  }

  try {
    const light = await time(src, 'full', used, tapFrame, tap, 30, say)
    report('Whole window, lighter model', `about ${(readS + light.loadS + light.warmS + light.perFrame * count).toFixed(0)} s`)
  } catch (e) {
    report('Lighter model', `failed: ${message(e)}`)
  }

  // some graphics chips give wrong answers quietly
  if (used === 'GPU' && heavy.track) {
    say('Checking the graphics chip gives the same answers')
    try {
      const gpu = await loadDetector('./pose', { delegate: 'GPU' })
      const cpu = await loadDetector('./pose', { delegate: 'CPU' })
      t = now()
      const gap = await compare(src, gpu.detect, cpu.detect, heavy.track)
      gpu.close()
      cpu.close()
      report('Graphics chip against processor', `${(gap * 100).toFixed(1)}% of body height apart`)
    } catch (e) {
      report('Graphics chip against processor', `failed: ${message(e)}`)
    }
  }
}
