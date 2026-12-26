/** Every reply from Claude is checked here before anything uses it. */
import { POINT_IDS, type PointId } from '../content/swingPoints'
import { COURT_POINTS } from '../swing/courtPoints'
import { JOINTS, KEY_POSITIONS, type CourtMark, type Events, type FrameMarks, type Joint, type KeyPosition, type Mark, type Seen } from '../swing/types'
import type { Coaching, CoachCtx, Confidence, CourtCtx, JointCtx, MomentCtx } from './reader'

export class BadReplyError extends Error {
  constructor(what: string) {
    super(`Claude's answer couldn't be used: ${what}.`)
  }
}
const fail = (what: string): never => {
  throw new BadReplyError(what)
}

type Obj = Record<string, unknown>
const obj = (v: unknown, what: string): Obj => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : fail(`${what} is not an object`))
const list = (v: unknown, what: string): unknown[] => (Array.isArray(v) ? v : fail(`${what} is not a list`))
const num = (v: unknown, lo: number, hi: number, what: string): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : fail(`${what} is out of range`)
const oneOf = <T extends string>(v: unknown, options: readonly T[], what: string): T => (options.includes(v as T) ? (v as T) : fail(`${what} is not one of the choices`))
const text = (v: unknown, most: number, what: string): string => (typeof v === 'string' && v.trim() && v.length <= most ? v.trim() : fail(`${what} is empty or too long`))

/** Points are given 0 to 1000 inside one of the images, counted from 1. */
export function checkCourt(reply: unknown, ctx: CourtCtx): CourtMark[] {
  const seen = new Set<string>()
  return list(obj(reply, 'the court').points, 'the court points').map((p) => {
    const o = obj(p, 'a court point')
    const point = oneOf(o.point, Object.keys(COURT_POINTS), 'a court point')
    if (seen.has(point)) fail(`${point} is given twice`)
    seen.add(point)
    const r = ctx.regions[num(o.image, 1, ctx.regions.length, `${point}'s image`) - 1] ?? fail(`${point}'s image`)
    return { point, x: r.x + (num(o.x, 0, 1000, point) / 1000) * r.w, y: r.y + (num(o.y, 0, 1000, point) / 1000) * r.h }
  })
}

export function checkMoments(reply: unknown, ctx: MomentCtx): { shot: 'forehand-drive' | 'other'; events: Events } {
  const o = obj(reply, 'the moments')
  const shot = oneOf(o.shot, ['forehand-drive', 'other'] as const, 'the shot')
  const given = obj(o.moments, 'the moments')
  const shown = new Set(ctx.frames)
  const events = {} as Events
  let before = -1
  for (const k of KEY_POSITIONS) {
    const e = obj(given[k], k)
    if (!shown.has(e.frame as number)) fail(`${k} is on a frame that was not shown`)
    const frame = e.frame as number
    if (frame <= before) fail(`${k} is not after the moment before it`)
    before = frame
    events[k] = { frame, seen: oneOf(e.seen, ['seen', 'blurred'] as const, k) }
  }
  return { shot, events }
}

export function checkJoints(reply: unknown, ctx: JointCtx): FrameMarks[] {
  const out = list(obj(reply, 'the joints').frames, 'the marked frames').map((f) => {
    const o = obj(f, 'a marked frame')
    if (!ctx.frames.includes(o.frame as number)) fail('a frame was marked that was not shown')
    const frame = o.frame as number
    const given = obj(o.joints, `frame ${frame}`)
    const joints = {} as Record<Joint, Mark>
    for (const j of JOINTS) {
      const what = `${j} on frame ${frame}`
      const m = list(given[j], what)
      const seen = oneOf<Seen>(m[2], ['seen', 'blurred', 'hidden'], what)
      joints[j] = seen === 'hidden' ? { seen } : { x: num(m[0], -200, 1200, what), y: num(m[1], -200, 1200, what), seen }
    }
    return { frame, joints }
  })
  const frames = new Set(out.map((f) => f.frame))
  if (frames.size !== out.length) fail('a frame was marked twice')
  if (frames.size !== ctx.frames.length) fail('some frames were not marked')
  return out.sort((a, b) => a.frame - b.frame)
}

const CONFIDENCE: readonly Confidence[] = ['high', 'medium', 'low']

export function checkCoaching(reply: unknown, ctx: CoachCtx): Coaching {
  const o = obj(reply, 'the coaching')
  const shown = (v: unknown, what: string): number => (ctx.frames.some((f) => f.frame === v) ? (v as number) : fail(`${what} cites a frame that was not shown`))
  const ids = (v: unknown, what: string): PointId[] => [...new Set(list(v, what).map((id) => oneOf(id, POINT_IDS, what)))]
  const points = list(o.points, 'the points').map((p) => {
    const c = obj(p, 'a point')
    const id = oneOf(c.id, POINT_IDS, 'a point')
    return {
      id,
      title: text(c.title, 80, `${id}'s title`),
      reason: text(c.reason, 400, `${id}'s reason`),
      moment: oneOf<KeyPosition>(c.moment, KEY_POSITIONS, `${id}'s moment`),
      frame: shown(c.frame, id),
      confidence: oneOf(c.confidence, CONFIDENCE, `${id}'s confidence`),
    }
  })
  if (points.length > 3) fail('there are more than three points')
  if (new Set(points.map((p) => p.id)).size < points.length) fail('a point is made twice')
  const out: Coaching = { points, notSeen: ids(o.notSeen, 'not seen'), cannotTell: ids(o.cannotTell, "can't tell") }
  if (ctx.previous) {
    const p = obj(o.previous, 'the last point')
    if (p.id !== ctx.previous) fail('it answered about another point')
    out.previous = { id: ctx.previous, verdict: oneOf(p.verdict, ['better', 'same', 'cannot-tell'] as const, 'the last point'), frame: shown(p.frame, 'the last point') }
  }
  return out
}
