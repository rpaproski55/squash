/** The numbers a clip from behind can support. Null means it could not be measured. */
import { T_POINT } from '../anim/court'
import { BODY } from '../anim/figure/body'
import { makeProjector } from '../anim/camera'
import type { Camera, Vec2 } from '../anim/types'
import { castToPlane } from '../swing/cast'
import type { FrameMarks } from '../swing/types'
import { atFps } from './moments'
import { LM, TRACK, type Track, type TrackedFrame } from './tracker'

export type Knee = 'deep' | 'medium' | 'tall'
export interface Metrics { forwardMs: number; frameMs: number; headCm: number | null; backToTs: number | null; knee: Knee | null }

/** First drafts, like the drill targets. */
const KNEE = { deep: 115, tall: 145 }
const T_RADIUS = 1.2
const HEAD_FRAMES = 3
const SEEN_AT = 0.5

const mid = (a: Vec2, b: Vec2): Vec2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** The bend as the camera sees it, degrees. 180 is straight. */
export function kneeAngle(hip: Vec2, knee: Vec2, ankle: Vec2): number {
  const a: Vec2 = [hip[0] - knee[0], hip[1] - knee[1]]
  const b: Vec2 = [ankle[0] - knee[0], ankle[1] - knee[1]]
  const cos = (a[0] * b[0] + a[1] * b[1]) / (Math.hypot(...a) * Math.hypot(...b))
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI
}
export const kneeBand = (degrees: number): Knee => (degrees < KNEE.deep ? 'deep' : degrees > KNEE.tall ? 'tall' : 'medium')

function headCm(track: Track, contact: number, fps: number, heightCm: number): number | null {
  const n = atFps(HEAD_FRAMES, fps)
  const near = track.frames.filter((f) => Math.abs(f.frame - contact) <= n)
  if (near.length < 2 * n + 1) return null
  const at = near.find((f) => f.frame === contact)!
  // either ear will do, but the same ones throughout, or a turning head reads as a moving one
  if (near.some((f) => Math.max(f.visibility[LM.earL], f.visibility[LM.earR]) < SEEN_AT)) return null
  const ears = (f: TrackedFrame) => mid(f.px[LM.earL], f.px[LM.earR])
  const torso = (f: TrackedFrame) => dist(mid(f.px[LM.shoulderL], f.px[LM.shoulderR]), mid(f.px[LM.hipL], f.px[LM.hipR]))
  const lengths = near.map(torso).sort((a, b) => a - b)
  const cmPerPx = heightCm / (TRACK.bodyPerTorso * lengths[n])
  return Math.max(...near.map((f) => dist(ears(f), ears(at)))) * cmPerPx
}

/** `court` is absent when the court could not be read: then nothing on the floor is measured. */
export function measure(input: {
  track: Track
  frameTimes: number[]
  fps: number
  heightCm: number
  contact: number
  backswing: number
  claude: FrameMarks | undefined
  court: { camera: Camera; width: number; height: number } | null
}): Metrics {
  const { track, frameTimes, fps, heightCm, contact, backswing, claude, court } = input
  let backToTs: number | null = null
  let knee: Knee | null = null
  const f = track.frames.find((t) => t.frame === contact)
  if (court) {
    const P = makeProjector(court.camera, court.width, court.height)
    // the ankles, not the hips: a phone at hip height sees the hip plane edge-on
    const floor = (px: Vec2) => castToPlane(P, px, court.width, court.height, BODY.ankle)
    const fromT = (t: TrackedFrame) => {
      const spot = floor(mid(t.px[LM.ankleL], t.px[LM.ankleR]))
      return spot ? dist(spot, [T_POINT.x, T_POINT.y]) : Infinity
    }
    // hitting from the T, there is no way back to time
    if (f && fromT(f) > T_RADIUS) {
      const back = track.frames.find((t) => t.frame > contact && fromT(t) <= T_RADIUS)
      if (back) backToTs = frameTimes[back.frame] - frameTimes[contact]
    }
    const [l, r] = f ? [floor(f.px[LM.ankleL]), floor(f.px[LM.ankleR])] : [null, null]
    if (f && l && r && claude) {
      const side = l[1] <= r[1] ? 'L' : 'R'
      const [hip, bend, ankle] = [f.px[LM[`hip${side}`]], f.px[LM[`knee${side}`]], f.px[LM[`ankle${side}`]]]
      const marks = [claude.joints[`hip${side}`], claude.joints[`knee${side}`], claude.joints[`ankle${side}`]]
      if (marks.every((m) => m.seen !== 'hidden' && m.x !== undefined && m.y !== undefined)) {
        const [a, b, c] = marks.map((m): Vec2 => [m.x!, m.y!])
        const [mine, theirs] = [kneeBand(kneeAngle(hip, bend, ankle)), kneeBand(kneeAngle(a, b, c))]
        if (mine === theirs) knee = mine
      }
    }
  }
  return {
    forwardMs: (frameTimes[contact] - frameTimes[backswing]) * 1000,
    frameMs: 1000 / fps,
    headCm: headCm(track, contact, fps, heightCm),
    backToTs,
    knee,
  }
}
