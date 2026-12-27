/**
 * The tracker's joints and Claude's, as the two passes the solver already
 * takes. Where they differ, the part is drawn faded; the arm goes to Claude.
 */
import type { Vec2 } from '../anim/types'
import type { CourtMark, Crop, Events, FrameMarks, Joint, Mark, Marks, Plant } from '../swing/types'
import { JOINTS } from '../swing/types'
import { median } from './frames'
import { atFps } from './moments'
import { LM, type Track, type TrackedFrame } from './tracker'

const SEEN_AT = 0.5
/** Swapping the tracker's sides must bring them this much nearer to Claude's. */
const SWAP = 0.7
export const APART_CM = 12
/** A standing ankle stays this near one spot, body heights. The tracker may slip off it for a frame or two. */
const STILL = 0.035
const STILL_FRAMES = 5
const SLIP_FRAMES = 2

const FROM: Partial<Record<Joint, number>> = {
  shoulderL: LM.shoulderL, shoulderR: LM.shoulderR, hipL: LM.hipL, hipR: LM.hipR, kneeL: LM.kneeL, kneeR: LM.kneeR,
  ankleL: LM.ankleL, ankleR: LM.ankleR, toeL: LM.toeL, toeR: LM.toeR, elbowL: LM.elbowL, elbowR: LM.elbowR, handL: LM.wristL, handR: LM.wristR,
}
const LEGS: [Joint, Joint][] = [['hipL', 'hipR'], ['kneeL', 'kneeR'], ['ankleL', 'ankleR'], ['toeL', 'toeR']]
const ARMS: [Joint, Joint][] = [['shoulderL', 'shoulderR'], ['elbowL', 'elbowR'], ['handL', 'handR']]
const HIT_ARM = new Set<Joint>(['elbowR', 'handR'])

const inCrop = ([x, y]: Vec2, c: Crop): Vec2 => [((x - c.x) / c.size) * 1000, ((y - c.y) / c.size) * 1000]
const at = (m: Mark | undefined): Vec2 | null => (m && m.seen !== 'hidden' && m.x !== undefined && m.y !== undefined ? [m.x, m.y] : null)
const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1])

export function trackerMarks(f: TrackedFrame, crop: Crop): FrameMarks {
  const joints = {} as Record<Joint, Mark>
  const mark = (px: Vec2, visibility: number): Mark => {
    const [x, y] = inCrop(px, crop)
    return { x, y, seen: visibility >= SEEN_AT ? 'seen' : 'blurred' }
  }
  for (const j of JOINTS) {
    const n = FROM[j]
    if (n !== undefined) joints[j] = mark(f.px[n], f.visibility[n])
  }
  const [l, r] = [f.px[LM.earL], f.px[LM.earR]]
  joints.head = mark([(l[0] + r[0]) / 2, (l[1] + r[1]) / 2], Math.max(f.visibility[LM.earL], f.visibility[LM.earR]))
  joints.racquetHead = { seen: 'hidden' }
  return { frame: f.frame, joints }
}

function unswap(tracker: Record<Joint, Mark>, claude: Record<Joint, Mark>, pairs: [Joint, Joint][]) {
  let kept = 0
  let swapped = 0
  for (const [l, r] of pairs) {
    const [cl, cr, tl, tr] = [at(claude[l]), at(claude[r]), at(tracker[l]), at(tracker[r])]
    if (!cl || !cr || !tl || !tr) continue
    kept += dist(cl, tl) + dist(cr, tr)
    swapped += dist(cl, tr) + dist(cr, tl)
  }
  if (kept > 0 && swapped <= SWAP * kept) for (const [l, r] of pairs) [tracker[l], tracker[r]] = [tracker[r], tracker[l]]
}

/**
 * Feet that stand, from the tracker's ankles. A foot in the air gets nothing: a
 * floor spot read off a lifted ankle lands far too deep and drags the whole body
 * with it. Contact is the exception, where every foot needs its place.
 */
export function plantsFrom(track: Track, planned: number[], contact: number, fps: number): Plant[] {
  const out: Plant[] = []
  const near = STILL * track.bodyPx
  const least = atFps(STILL_FRAMES, fps)
  const slips = atFps(SLIP_FRAMES, fps)
  const f = track.frames
  for (const foot of ['L', 'R'] as const) {
    const n = foot === 'L' ? LM.ankleL : LM.ankleR
    for (let from = 0; from < f.length; ) {
      const inside = [from]
      const spot = (): Vec2 => [median(inside.map((i) => f[i].px[n][0])), median(inside.map((i) => f[i].px[n][1]))]
      for (let i = from + 1; i < f.length && f[i].frame - f[inside[inside.length - 1]].frame <= slips + 1; i++) if (dist(f[i].px[n], spot()) <= near) inside.push(i)
      const to = inside[inside.length - 1]
      const plant = { foot, from: f[from].frame, to: f[to].frame }
      // a plant is read off marked frames, so it needs one
      const stands = inside.length >= least && planned.some((p) => p >= plant.from && p <= plant.to)
      if (stands) out.push(plant)
      from = stands ? to + 1 : from + 1
    }
    if (!out.some((q) => q.foot === foot && contact >= q.from && contact <= q.to)) out.push({ foot, from: contact, to: contact })
  }
  return out.sort((a, b) => a.from - b.from)
}

export interface CombineInput {
  id: string
  court: CourtMark[]
  events: Events
  track: Track
  claude: FrameMarks[]
  crops: Crop[]
  fps: number
  heightCm: number
}

/** `armAgrees` says whether tracker and Claude put the hitting arm in the same place on the contact frame. */
export function combine({ id, court, events, track, claude, crops, fps, heightCm }: CombineInput): { marks: Marks; armAgrees: boolean } {
  const tracked = new Map(track.frames.map((f) => [f.frame, f]))
  const cropOf = new Map(crops.map((c) => [c.frame, c]))
  const first: FrameMarks[] = []
  const second: FrameMarks[] = []
  let armAgrees = true
  for (const c of claude) {
    const crop = cropOf.get(c.frame)
    if (!crop) throw new Error(`No crop for frame ${c.frame}`)
    const mine = structuredClone(c)
    second.push(mine)
    const f = tracked.get(c.frame)
    if (!f) {
      if (c.frame === events.contact.frame) armAgrees = false
      continue
    }
    const theirs = trackerMarks(f, crop)
    first.push(theirs)
    unswap(theirs.joints, mine.joints, LEGS)
    unswap(theirs.joints, mine.joints, ARMS)
    const cm = (heightCm / track.bodyPx) * (crop.size / 1000)
    for (const j of JOINTS) {
      const [a, b] = [at(theirs.joints[j]), at(mine.joints[j])]
      if (!a || !b || dist(a, b) * cm <= APART_CM) continue
      // where the tracker itself says it is guessing, Claude's sighting stands alone
      if (theirs.joints[j].seen === 'blurred' && mine.joints[j].seen === 'seen') {
        theirs.joints[j] = { seen: 'hidden' }
        mine.joints[j].seen = 'blurred'
        if (HIT_ARM.has(j) && c.frame === events.contact.frame) armAgrees = false
        continue
      }
      mine.joints[j].seen = 'blurred'
      if (HIT_ARM.has(j)) {
        // the tracker is sure of itself here even when it is wrong
        theirs.joints[j] = { seen: 'hidden' }
        if (c.frame === events.contact.frame) armAgrees = false
      } else theirs.joints[j].seen = 'blurred'
    }
  }
  const planned = claude.map((c) => c.frame)
  return {
    marks: { clip: id, round: 'first', court, events, plants: plantsFrom(track, planned, events.contact.frame, fps), crops, passes: [first, second], singleSource: ['racquetHead'] },
    armAgrees,
  }
}
