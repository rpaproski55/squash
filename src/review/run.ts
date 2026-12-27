/**
 * One review, from a tap to coaching. Finished steps are kept, so "Try again"
 * picks up where a lost connection or a usage limit stopped it.
 */
import type { PointId } from '../content/swingPoints'
import { calibrate, guessCamera, passesCameraGate, type Standing } from '../swing/calibrate'
import { pickFrames } from '../swing/plan'
import { unsureAt } from '../swing/sure'
import { JOINTS, PARTS, type ClipInfo, type CourtMark, type Events, type FrameMarks, type KeyPosition, type Part, type Swing } from '../swing/types'
import type { Camera, Vec2 } from '../anim/types'
import { combine } from './combine'
import { fpsOf, type FrameSource, nearestFrame } from './frames'
import type { FitRequest } from './fit.worker'
import { courtImages, cropFor, cropImage, momentSheets, sheetFrames } from './images'
import { measure, type Metrics } from './metrics'
import { atFps, codeMoments, settle, toEvents, type CodeMoments, type Moments } from './moments'
import type { CoachCtx, Coaching, Reader } from './reader'
import { enforce } from './rules'
import { BadReplyError } from './validate'
import { follow, LM, needContact, NotFoundError, standIn, TRACK, type Detect, type Track } from './tracker'

/** The replay covers this much around contact. The rest of the track times the way back to the T. */
export const REPLAY = { before: 1.3, after: 1.2 } as const

export type Step = 'following' | 'reading' | 'building'
export interface Progress { step: Step; done?: number; of?: number }

export interface ReviewInput {
  id: string
  src: FrameSource
  detect: Detect
  reader: Reader
  tapTime: number
  tap: Vec2
  heightCm: number
  /** The main point of the last review, to be answered. */
  previous?: PointId
  /** Numbers from the player's earlier swings. */
  history?: Metrics[]
  /** The court from another shot in the same clip. */
  court?: CourtMark[]
  fit?: (request: FitRequest) => Promise<Swing>
}

export interface ReviewResult {
  track: Track
  /** Null when there is no replay; `noReplay` says why. */
  swing: Swing | null
  /** Why there is no replay. `lost`: the player could not be followed. `court` and `joints` are only on older reviews. */
  noReplay?: 'lost' | 'court' | 'joints' | 'fit'
  /** Numbers on how the player was lost, for a look back. */
  lost?: { why: string; seen: object }
  court: CourtMark[]
  /** The camera is a likely one: the court could not be read well enough to measure it. */
  courtGuessed: boolean
  /** What was left out of Claude's court readings, for a look back. */
  courtDropped: string[]
  /** Claude's marks could not be used: the mannequin is from this device's tracker alone. */
  trackerOnly: boolean
  code: CodeMoments
  moments: Moments
  metrics: Metrics
  /** Null when the shot is not a forehand drive. */
  coaching: Coaching | null
  armAgrees: boolean
}

const PART_WORDS: Record<Part, string> = { head: 'head', torso: 'body', legs: 'legs', offArm: 'other arm', hitArm: 'hitting arm', racquet: 'racquet' }

export function fitInWorker(request: FitRequest): Promise<Swing> {
  const worker = new Worker(new URL('./fit.worker.ts', import.meta.url), { type: 'module' })
  return new Promise<Swing>((done, fail) => {
    worker.onmessage = ({ data }: MessageEvent<{ swing: Swing } | { error: string }>) => ('swing' in data ? done(data.swing) : fail(new Error(data.error)))
    worker.onerror = (e) => fail(new Error(e.message || 'The replay could not be built.'))
    worker.postMessage(request)
  }).finally(() => worker.terminate())
}

/** Asks once more when an answer could not be used. A lost connection or a usage limit is not asked again. */
const twice = async <T>(ask: () => Promise<T>): Promise<T> =>
  ask().catch((e: unknown) => {
    if (e instanceof BadReplyError) return ask()
    throw e
  })
/** An answer that could not be used costs the replay, not the review. */
const orElse = <T>(value: T) => (e: unknown): T => {
  if (e instanceof BadReplyError) return value
  throw e
}

function cameraFrom(court: CourtMark[], src: FrameSource): Camera | null {
  try {
    const { camera, errorPx } = calibrate(court, 'behind', src.width, src.height)
    return passesCameraGate(errorPx) ? camera : null
  } catch {
    // too few points, or none far enough back: the same as not reading it
    return null
  }
}

/** The player's feet and height where both ankles show, for a camera that has to be guessed. */
const STANDINGS = 12
const ANKLE_SEEN = 0.5
function standings(track: Track): Standing[] {
  const mid = (a: Vec2, b: Vec2): Vec2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const clear = track.frames.filter((f) => Math.min(f.visibility[LM.ankleL], f.visibility[LM.ankleR]) >= ANKLE_SEEN)
  const step = Math.max(1, clear.length / STANDINGS)
  return Array.from({ length: Math.min(STANDINGS, clear.length) }, (_, i) => clear[Math.floor(i * step)]).map(({ px }) => {
    const [s, h] = [mid(px[LM.shoulderL], px[LM.shoulderR]), mid(px[LM.hipL], px[LM.hipR])]
    return { feet: [px[LM.ankleL], px[LM.ankleR]], tall: TRACK.bodyPerTorso * Math.hypot(s[0] - h[0], s[1] - h[1]) }
  })
}

/** Claude saw nothing here: the tracker's joints stand alone. */
const unmarked = (frame: number): FrameMarks => ({ frame, joints: Object.fromEntries(JOINTS.map((j) => [j, { seen: 'hidden' }])) as FrameMarks['joints'] })

/** Both readings together, the first one's where they share a point. */
const together = (a: CourtMark[], b: CourtMark[]) => [...a, ...b.filter((m) => !a.some((k) => k.point === m.point))]

export function createReview(input: ReviewInput) {
  const { id, src, detect, reader, heightCm, fit = fitInWorker } = input
  const { frameTimes } = src
  const fps = fpsOf(frameTimes)
  const tapped = nearestFrame(frameTimes, input.tapTime)
  const kept = new Map<string, unknown>()
  const courtDropped: string[] = []
  const once = async <T>(key: string, make: () => Promise<T>): Promise<T> => {
    if (!kept.has(key)) kept.set(key, await make())
    return kept.get(key) as T
  }

  /** Runs, or carries on after a failure. */
  async function run(signal: AbortSignal, on: (p: Progress) => void): Promise<ReviewResult> {
    const live = () => {
      if (signal.aborted) throw new DOMException('Stopped', 'AbortError')
    }
    on({ step: 'following' })
    // asked first, so Claude reads the court while this device follows the player
    const view = input.court ? null : await once('view', () => courtImages(src, tapped))
    live()
    const readCourt = (v: NonNullable<typeof view>) =>
      reader.court(v.images, { regions: v.regions, width: src.width, height: src.height, dropped: courtDropped }).catch((e: unknown) => {
        if (e instanceof BadReplyError) courtDropped.push(e.message)
        return orElse<CourtMark[]>([])(e)
      })
    const courtRead = once('court', async () => {
      if (input.court) return input.court
      const one = await once('court-1', () => readCourt(view!))
      if (cameraFrom(one, src)) return one
      // once more on another frame: the phone is still, and the players have moved off what they hid
      const two = await once('court-2', async () => readCourt(await courtImages(src, tapped > frameTimes.length / 2 ? 0 : frameTimes.length - 1)))
      return [two, together(one, two)].find((marks) => cameraFrom(marks, src)) ?? together(one, two)
    })
    // its failure is dealt with below, with the other reading's
    courtRead.catch(() => {})

    // losing the player costs the replay, not the review: the stills still show the swing
    let lost: ReviewResult['lost']
    const reaches = (t: Track, contact: number) => {
      try {
        needContact(t, frameTimes, contact)
      } catch (e) {
        if (!(e instanceof NotFoundError)) throw e
        lost ??= { why: e.why, seen: e.seen }
      }
    }
    const track = await once('track', () =>
      follow(src, detect, tapped, input.tap, (done, of) => on({ step: 'following', done, of }), signal).catch((e: unknown) => {
        if (!(e instanceof NotFoundError)) throw e
        lost = { why: e.why, seen: e.seen }
        return standIn(input.tap, tapped, src.height)
      }))
    reaches(track, tapped)
    live()

    on({ step: 'reading' })
    const shown = sheetFrames(tapped, frameTimes, fps)
    const sheets = await once('sheets', () => momentSheets(src, track, shown, reader.maxImages))
    live()
    const reads = await Promise.allSettled([
      courtRead,
      once('moments', () => twice(() => reader.moments(sheets, { frames: shown, tapped, fps }))),
    ])
    live()
    for (const r of reads) if (r.status === 'rejected') throw r.reason
    const court = kept.get('court') as CourtMark[]
    const read = kept.get('moments') as { shot: 'forehand-drive' | 'other'; events: Events }

    const code = codeMoments(track, tapped, fps)
    const moments = settle(read.events, code, tapped, src.filled, fps)
    const camera = cameraFrom(court, src)
    const contact = moments.contact.frame
    const events = toEvents(moments, frameTimes.length)
    reaches(track, contact)
    if (!events) lost ??= { why: 'moments', seen: { backswing: moments.backswing.frame, contact, follow: moments.follow.frame } }

    let claude: FrameMarks[] = []
    let swing: Swing | null = null
    let noReplay: ReviewResult['noReplay'] = lost ? 'lost' : undefined
    // nothing contradicts the arm when it was not followed; without a replay every point is a guess anyway
    let armAgrees = true
    let trackerOnly = false
    on({ step: 'building' })
    if (events && !lost) {
      // Claude marks only what the replay will show, and never past where the player was lost
      const t = frameTimes[contact]
      const planned = pickFrames(events, frameTimes, {
        before: Math.min(REPLAY.before, t - frameTimes[track.frames[0].frame]),
        after: Math.min(REPLAY.after, frameTimes[track.frames[track.frames.length - 1].frame] - t),
      })
      const crops = planned.map((f) => cropFor(track, f))
      claude = await once('joints', async () => {
        const images: Blob[] = []
        for (const c of crops) images.push(await cropImage(src, c, true))
        return reader.joints(images, { frames: crops.map((c) => c.frame) }).catch(orElse<FrameMarks[]>([]))
      })
      live()
      trackerOnly = !claude.length
      const made = combine({ id, court, events, track, claude: trackerOnly ? crops.map((c) => unmarked(c.frame)) : claude, crops, fps, heightCm })
      // nothing checked the arm
      armAgrees = made.armAgrees && !trackerOnly
      const guessed = camera ? undefined : guessCamera(court, standings(track), heightCm / 100, src.width, src.height)
      swing = await once('swing', () => fit({ info: clipInfo(id, src, fps), marks: made.marks, height: heightCm / 100, guessed })).catch((e: unknown) => {
        console.warn('No replay:', e)
        noReplay = 'fit'
        return null
      })
      live()
    }
    const metrics = measure({
      track, frameTimes, fps, heightCm, contact, backswing: moments.backswing.frame,
      claude: claude.find((c) => c.frame === contact),
      court: camera && { camera, width: src.width, height: src.height },
    })

    let coaching: Coaching | null = null
    if (read.shot === 'forehand-drive') {
      const ctx = coachCtx(moments, metrics, swing, frameTimes, armAgrees, input.previous)
      const raw = await once('coach', async () => {
        const images: Blob[] = []
        for (const f of ctx.frames) images.push(await cropImage(src, cropFor(track, f.frame), false))
        return twice(() => reader.coach(images, ctx))
      })
      coaching = enforce(raw, { sureAt: swing && ((k) => sureParts(swing, k)), armAgrees, metrics, history: input.history ?? [] })
    }
    live()
    return { track, swing, ...(noReplay && { noReplay }), ...(lost && { lost }), court, courtGuessed: !camera, courtDropped, trackerOnly, code, moments, metrics, coaching, armAgrees }
  }
  return { run }
}

const clipInfo = (id: string, src: FrameSource, fps: number): ClipInfo => ({
  id, angle: 'behind', width: src.width, height: src.height, fps, frameTimes: src.frameTimes,
  duration: src.frameTimes[src.frameTimes.length - 1],
})

export function sureParts(swing: Swing, key: KeyPosition): Record<Part, boolean> {
  const unsure = unsureAt(swing.sure, swing.events[key].t)
  return Object.fromEntries(PARTS.map((p) => [p, !unsure.has(p)])) as Record<Part, boolean>
}

function coachCtx(m: Moments, metrics: Metrics, swing: Swing | null, frameTimes: number[], armAgrees: boolean, previous?: PointId): CoachCtx {
  const near = atFps(2, fpsOf(frameTimes))
  const c = m.contact.frame
  const last = frameTimes.length - 1
  // two either side of contact as well, so a point can be checked on a second still
  const all = new Map<number, string>([
    [m.backswing.frame, 'backswing'], [c, 'contact'], [m.follow.frame, 'follow-through'],
  ])
  for (const [f, label] of [[c - near, 'just before contact'], [c + near, 'just after contact']] as const) if (!all.has(f) && f >= 0 && f <= last) all.set(f, label)
  const unsure = (['backswing', 'contact', 'follow'] as const).flatMap((k) => {
    if (!swing) return k === 'contact' && !armAgrees ? ['Hitting arm at contact.'] : []
    const sure = sureParts(swing, k)
    const parts = PARTS.filter((p) => !sure[p]).map((p) => PART_WORDS[p])
    return parts.length ? [`At ${k === 'follow' ? 'the follow-through' : k}: ${parts.join(', ')}.`] : []
  })
  return { frames: [...all].map(([frame, label]) => ({ frame, label })), metrics, unsure, previous }
}
