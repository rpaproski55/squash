/**
 * The tracker's joints and Claude's, as the two passes the solver already
 * takes. Where they differ, the part is drawn faded; the arm goes to Claude.
 */
import type { Vec2 } from '../anim/types'
import type { CourtMark, Crop, Events, FrameMarks, Joint, Mark, Marks, Plant } from '../swing/types'
import { JOINTS } from '../swing/types'
import { atFps } from './moments'
import { LM, type Track, type TrackedFrame } from './tracker'

const SEEN_AT = 0.5
/** Swapping the tracker's sides must bring them this much nearer to Claude's. */
const SWAP = 0.7
export const APART_CM = 12
/** An ankle slower than this stands still, body heights a frame at 30 fps. */
const STILL = 0.012
const STILL_FRAMES = 4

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

/** Feet that stand, from the tracker's ankles; every other marked frame of a foot gets a plant of its own. */
export function plantsFrom(track: Track, planned: number[], fps: number): Plant[] {
  const out: Plant[] = []
  const slow = ((STILL * 30) / fps) * track.bodyPx
  const least = atFps(STILL_FRAMES, fps)
  for (const foot of ['L', 'R'] as const) {
    const n = foot === 'L' ? LM.ankleL : LM.ankleR
    const f = track.frames
    let from = 0
    for (let i = 1; i <= f.length; i++) {
      const still = i < f.length && f[i].frame === f[i - 1].frame + 1 && dist(f[i].px[n], f[i - 1].px[n]) < slow
      if (still) continue
      const plant = { foot, from: f[from].frame, to: f[i - 1].frame }
      // a plant is read off marked frames, so it needs one
      if (i - 1 - from >= least && planned.some((p) => p >= plant.from && p <= plant.to)) out.push(plant)
      from = i
    }
    for (const p of planned) if (!out.some((q) => q.foot === foot && p >= q.from && p <= q.to)) out.push({ foot, from: p, to: p })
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
    marks: { clip: id, round: 'first', court, events, plants: plantsFrom(track, planned, fps), crops, passes: [first, second], singleSource: ['racquetHead'] },
    armAgrees,
  }
}
