/**
 * Follows the tapped player from frame to frame, on the device. A short honest
 * track beats a long wrong one: it ends as soon as it could be someone else.
 */
import type { PoseLandmarker } from '@mediapipe/tasks-vision'
import type { Vec2 } from '../anim/types'
import type { FrameSource, Lab, Picture, Square } from './frames'

export interface TrackedFrame { frame: number; px: Vec2[]; visibility: number[] } // 33 landmarks, full-frame pixels
export interface Track {
  frames: TrackedFrame[]
  bodyPx: number
  endedEarly?: { side: 'before' | 'after'; frame: number; why: 'crossed' | 'lost' }
  /** Where it stopped on each side, and by which rule, for a look back. */
  stops?: Partial<Record<'before' | 'after', { frame: number; rule: 'gone' | 'crowd' | 'clothes' | 'legs' }>>
}
/** One person found in a crop: landmarks 0..1 of the crop. */
export interface Found { at: Vec2[]; visibility: number[] }
export type Detect = (picture: Picture) => Found[]

/** Landmark numbers of the pose model. L and R are the player's own. */
export const LM = {
  nose: 0, earL: 7, earR: 8, shoulderL: 11, shoulderR: 12, elbowL: 13, elbowR: 14, wristL: 15, wristR: 16,
  hipL: 23, hipR: 24, kneeL: 25, kneeR: 26, ankleL: 27, ankleR: 28, toeL: 31, toeR: 32,
} as const

export const TRACK = {
  crop: 768,
  /** First crop: half its side, as a share of the frame's height. */
  firstHalf: 0.31,
  /** Tried in turn when nobody shows in the first crop: a big player close up, then a small one far off. */
  otherHalves: [0.45, 0.2],
  /** Later crops: half their side, in body heights. */
  half: 0.8,
  /** The next torso must be this near the expected place, body heights. */
  reach: 0.22,
  bodyPerTorso: 3.4,
  bodyKeep: 0.95,
  velocityNew: 0.6,
  lostFrames: 4,
  /** Another torso this near ends the track, body heights, unless it is someone further away. */
  crowd: 0.35,
  /** A torso smaller than this share of the player's usual one is behind them: it cannot hide them.
   *  Their usual one, because bending over shortens it for a moment. */
  behind: 0.9,
  /** So is someone whose feet are this much higher in the picture, body heights. */
  feetBehind: 0.12,
  /** A torso this much smaller than the player's usual one is somebody else. Bending over takes off less. */
  tooSmall: 0.55,
  /** Two poses this near are the same person found twice, body heights. */
  twin: 0.08,
  colour: 18,
  colourFrames: 3,
  /** Legs seen worse than this, for this many frames running, are being made up: the player is behind someone. */
  legs: 0.35,
  legsFrames: 3,
} as const

const NOT_FOUND = {
  nobody: "I couldn't find you there. Tap the middle of your shirt.",
  short: 'I found you, then lost you too close to the hit. Someone or something may be in the way. Try another swing.',
  moments: "I couldn't make out the backswing, hit and follow-through. Try another swing.",
} as const

/** Asking again gives the same answer: it takes a new tap or another swing. */
export class NotFoundError extends Error {
  /** `nobody`: no one at the tap. `short`: found, then lost too close to the hit. `moments`: the swing's moments make no sense. */
  readonly why: keyof typeof NOT_FOUND
  /** Numbers for a look back, never shown. */
  readonly seen: object
  constructor(why: keyof typeof NOT_FOUND, seen: object) {
    super(NOT_FOUND[why])
    this.why = why
    this.seen = seen
  }
}

const mid = (a: Vec2, b: Vec2): Vec2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1])

interface Person { px: Vec2[]; visibility: number[]; torso: Vec2; torsoPx: number; feetY: number }

function people(found: Found[], sq: Square): Person[] {
  return found.map(({ at, visibility }) => {
    const px = at.map(([x, y]): Vec2 => [sq.x + x * sq.size, sq.y + y * sq.size])
    const shoulders = mid(px[LM.shoulderL], px[LM.shoulderR])
    const hips = mid(px[LM.hipL], px[LM.hipR])
    return { px, visibility, torso: mid(shoulders, hips), torsoPx: dist(shoulders, hips), feetY: Math.max(px[LM.ankleL][1], px[LM.ankleR][1]) }
  })
}

/** The shirt and the shorts. */
function clothes(picture: Picture, p: Person): (Lab | null)[] {
  const shoulders = mid(p.px[LM.shoulderL], p.px[LM.shoulderR])
  const hips = mid(p.px[LM.hipL], p.px[LM.hipR])
  const along = (k: number): Vec2 => [shoulders[0] + (hips[0] - shoulders[0]) * k, shoulders[1] + (hips[1] - shoulders[1]) * k]
  const r = p.torsoPx * 0.12
  return [picture.colour(along(0.4), r), picture.colour(along(1.15), r)]
}

function colourGap(a: (Lab | null)[], b: (Lab | null)[]): number {
  const gaps = a.flatMap((c, i) => {
    const d = b[i]
    return c && d ? [Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2])] : []
  })
  return gaps.length ? gaps.reduce((s, g) => s + g, 0) / gaps.length : 0
}

const legsSeen = ({ visibility: v }: Person) => (v[LM.kneeL] + v[LM.kneeR] + v[LM.ankleL] + v[LM.ankleR]) / 4

const square = (c: Vec2, half: number): Square => ({ x: c[0] - half, y: c[1] - half, size: 2 * half })

export async function follow(
  src: FrameSource,
  detect: Detect,
  tapFrame: number,
  tap: Vec2,
  on: (done: number, of: number) => void,
  signal: AbortSignal,
): Promise<Track> {
  const total = src.frameTimes.length
  let done = 0
  const look = async (frame: number, sq: Square) => {
    if (signal.aborted) throw new DOMException('Stopped', 'AbortError')
    const picture = await src.grab(frame, sq, TRACK.crop)
    const found = people(detect(picture), sq)
    on(++done, total)
    return { picture, found }
  }

  let first = await look(tapFrame, square(tap, TRACK.firstHalf * src.height))
  for (const half of TRACK.otherHalves) {
    if (first.found.length) break
    done--
    first = await look(tapFrame, square(tap, half * src.height))
  }
  // a colour near black says the phone gave an empty picture, not a missing player
  if (!first.found.length) throw new NotFoundError('nobody', { tapFrame, tap: tap.map(Math.round), colour: first.picture.colour(tap, 0.1 * src.height) })
  const start = first.found.reduce((a, b) => (dist(b.torso, tap) < dist(a.torso, tap) ? b : a))
  const wearing = clothes(first.picture, start)
  const startBody = TRACK.bodyPerTorso * start.torsoPx
  const kept = (frame: number, p: Person): TrackedFrame => ({ frame, px: p.px, visibility: p.visibility })
  const crowded = (found: Person[], me: Person, body: number) =>
    found.some((p) => {
      const gap = dist(p.torso, me.torso)
      return p !== me && gap < TRACK.crowd * body && gap > TRACK.twin * body && p.torsoPx > (TRACK.behind * body) / TRACK.bodyPerTorso && p.feetY > me.feetY - TRACK.feetBehind * body
    })

  let endedEarly: Track['endedEarly']
  const stops: NonNullable<Track['stops']> = {}
  const run = async (step: 1 | -1): Promise<TrackedFrame[]> => {
    const out: TrackedFrame[] = []
    let at = start.torso
    let velocity: Vec2 = [0, 0]
    let body = startBody
    let lost = 0
    let odd = 0
    let blind = 0
    const end = (frame: number, why: 'crossed' | 'lost', rule: 'gone' | 'crowd' | 'clothes' | 'legs') => {
      stops[step === 1 ? 'after' : 'before'] = { frame, rule }
      // the swing's own start matters more to the player than its tail
      if (!endedEarly || step === -1) endedEarly = { side: step === 1 ? 'after' : 'before', frame, why }
      return out
    }
    for (let frame = tapFrame + step; frame >= 0 && frame < total; frame += step) {
      const expected: Vec2 = [at[0] + velocity[0], at[1] + velocity[1]]
      const { picture, found } = await look(frame, square(expected, TRACK.half * body))
      const me = found.length ? found.reduce((a, b) => (dist(b.torso, expected) < dist(a.torso, expected) ? b : a)) : null
      if (!me || dist(me.torso, expected) > TRACK.reach * body || me.torsoPx < (TRACK.tooSmall * body) / TRACK.bodyPerTorso) {
        at = expected
        if (++lost >= TRACK.lostFrames) return end(frame - step * (lost - 1), 'lost', 'gone')
        continue
      }
      if (crowded(found, me, body)) return end(frame, 'crossed', 'crowd')
      odd = colourGap(clothes(picture, me), wearing) > TRACK.colour ? odd + 1 : 0
      out.push(kept(frame, me))
      if (odd >= TRACK.colourFrames) {
        out.splice(-odd)
        return end(frame - step * (odd - 1), 'crossed', 'clothes')
      }
      blind = legsSeen(me) < TRACK.legs ? blind + 1 : 0
      if (blind >= TRACK.legsFrames) {
        out.splice(-blind)
        return end(frame - step * (blind - 1), 'lost', 'legs')
      }
      // after a lost spell `at` is only a guess, so the speed is left alone
      const seen: Vec2 = lost ? velocity : [me.torso[0] - at[0], me.torso[1] - at[1]]
      velocity = [
        TRACK.velocityNew * seen[0] + (1 - TRACK.velocityNew) * velocity[0],
        TRACK.velocityNew * seen[1] + (1 - TRACK.velocityNew) * velocity[1],
      ]
      body = TRACK.bodyKeep * body + (1 - TRACK.bodyKeep) * TRACK.bodyPerTorso * me.torsoPx
      at = me.torso
      lost = 0
    }
    return out
  }
  const after = await run(1)
  const before = await run(-1)
  return {
    frames: [...before.reverse(), kept(tapFrame, start), ...after],
    bodyPx: startBody,
    ...(endedEarly && { endedEarly, stops }),
  }
}

/** Where to look when nobody could be followed: one body, about club-player size in the frame, at the tap. */
export function standIn(tap: Vec2, tapFrame: number, height: number): Track {
  return { frames: [{ frame: tapFrame, px: Array.from({ length: 33 }, (): Vec2 => [tap[0], tap[1]]), visibility: Array(33).fill(0) }], bodyPx: 0.45 * height }
}

/** The track must reach this far either side of contact, or there is nothing to review. */
export const REACH_S = 0.35
/** Less will do after it: a cut-off finish still shows the backswing and the hit. */
export const REACH_AFTER_S = 0.1
export function reachesContact(track: Track, frameTimes: number[], contact: number): boolean {
  const first = frameTimes[track.frames[0].frame]
  const last = frameTimes[track.frames[track.frames.length - 1].frame]
  const t = frameTimes[contact]
  return t - first >= REACH_S - 1e-3 && last - t >= REACH_AFTER_S - 1e-3
}

/** Throws, saying how far the track got, unless it reaches far enough either side of contact. */
export function needContact(track: Track, frameTimes: number[], contact: number) {
  if (reachesContact(track, frameTimes, contact)) return
  const { frames } = track
  // gone at once in both directions: a mark on the wall taken for a person
  throw new NotFoundError(frames.length < 3 ? 'nobody' : 'short', { contact, from: frames[0].frame, to: frames[frames.length - 1].frame, stops: track.stops })
}

/**
 * MediaPipe posts usage figures to Google by default and has no switch for it.
 * Nothing about a swing leaves the device, so that one address is refused.
 */
const USAGE_HOST = 'https://odml.pa.googleapis.com/'
let quiet = false
function refuseUsageReports() {
  if (quiet) return
  quiet = true
  const send = globalThis.fetch
  globalThis.fetch = (input, init) => {
    const url = input instanceof Request ? input.url : String(input)
    return url.startsWith(USAGE_HOST) ? Promise.reject(new TypeError('Usage reports are off')) : send(input, init)
  }
}

export type Model = 'heavy' | 'full'
export type Delegate = 'GPU' | 'CPU'

/** Load the tracker from files beside the page. Only the swing routes import this. */
export async function loadDetector(
  base: string,
  options: { model?: Model; delegate?: Delegate; on?: (bytes: number, of: number) => void; signal?: AbortSignal } = {},
): Promise<{ detect: Detect; close: () => void }> {
  const { model = 'heavy', delegate = 'GPU', on, signal } = options
  refuseUsageReports()
  const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision')
  // named .wasm because the host of the Claude page may refuse to serve a file type it does not know
  const res = await fetch(`${base}/pose_landmarker_${model}.wasm`, { signal })
  if (!res.ok || !res.body) throw new Error(`The body tracker didn't load (${res.status}).`)
  const of = Number(res.headers.get('content-length')) || 0
  const chunks: Uint8Array[] = []
  let bytes = 0
  const reader = res.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    bytes += value.length
    on?.(bytes, of)
  }
  const modelAssetBuffer = new Uint8Array(bytes)
  let offset = 0
  for (const c of chunks) {
    modelAssetBuffer.set(c, offset)
    offset += c.length
  }
  const files = await FilesetResolver.forVisionTasks(base)
  const landmarker: PoseLandmarker = await PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer, delegate },
    runningMode: 'IMAGE',
    numPoses: 2,
    minPoseDetectionConfidence: 0.3,
  })
  return {
    detect: ({ canvas }) =>
      landmarker.detect(canvas).landmarks.map((person) => ({
        at: person.map((l): Vec2 => [l.x, l.y]),
        visibility: person.map((l) => l.visibility ?? 0),
      })),
    close: () => landmarker.close(),
  }
}
