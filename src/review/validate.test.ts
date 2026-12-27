import { describe, expect, it } from 'vitest'
import { JOINTS } from '../swing/types'
import type { CoachCtx, CourtCtx, MomentCtx } from './reader'
import { checkCoaching, checkCourt, checkJoints, checkMoments } from './validate'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
const edit = (good: object, change: (g: Any) => void) => {
  const g = structuredClone(good)
  change(g)
  return g
}

describe('court', () => {
  const ctx: CourtCtx = { width: 1920, height: 1080, regions: [{ x: 0, y: 0, w: 1920, h: 1080 }, { x: 960, y: 540, w: 960, h: 540 }] }
  const good = { points: [{ point: 'T', image: 2, x: 500, y: 100 }, { point: 'tin-left', image: 1, x: 100, y: 500 }] }
  it('turns a point on an enlarged part into frame pixels', () => {
    expect(checkCourt(good, ctx)).toEqual([{ point: 'T', x: 1440, y: 594 }, { point: 'tin-left', x: 192, y: 540 }])
    expect(checkCourt({ points: [] }, ctx)).toEqual([])
  })
  it.each<[string, (g: Any) => void]>([
    ['an unknown point', (g) => (g.points[1].point = 'net')],
    ['a point twice', (g) => (g.points[1].point = 'T')],
    ['an image that was not sent', (g) => (g.points[1].image = 3)],
    ['half an image', (g) => (g.points[1].image = 1.5)],
    ['a number as words', (g) => (g.points[1].x = '500')],
    ['a place off the image', (g) => (g.points[1].y = 1200)],
  ])('leaves out %s and keeps the rest', (_, change) => {
    const dropped: string[] = []
    expect(checkCourt(edit(good, change), { ...ctx, dropped })).toEqual([{ point: 'T', x: 1440, y: 594 }])
    expect(dropped).toHaveLength(1)
  })
  it('refuses no list', () => expect(() => checkCourt({}, ctx)).toThrow(/couldn't be used/))
})

describe('moments', () => {
  const ctx: MomentCtx = { frames: [5, 10, 20, 21, 22, 23, 24, 25, 40], tapped: 22, fps: 30 }
  const good = {
    shot: 'forehand-drive',
    moments: { ready: { frame: 5, seen: 'blurred' }, backswing: { frame: 20, seen: 'seen' }, contact: { frame: 22, seen: 'seen' }, follow: { frame: 25, seen: 'seen' }, recovery: { frame: 40, seen: 'blurred' } },
  }
  it('takes a good one', () => expect(checkMoments(good, ctx).events.follow).toEqual({ frame: 25, seen: 'seen' }))
  it('moves a frame that was skipped to the nearest one shown, less sure', () =>
    expect(checkMoments(edit(good, (g) => (g.moments.backswing.frame = 18)), ctx).events.backswing).toEqual({ frame: 20, seen: 'blurred' }))
  it.each<[string, (g: Any) => void]>([
    ['a frame outside the ones shown', (g) => (g.moments.recovery.frame = 41)],
    ['moments out of order', (g) => (g.moments.follow.frame = 21)],
    ['a missing moment', (g) => delete g.moments.recovery],
    ['a hidden moment', (g) => (g.moments.contact.seen = 'hidden')],
    ['another word for the shot', (g) => (g.shot = 'smash')],
  ])('refuses %s', (_, change) => expect(() => checkMoments(edit(good, change), ctx)).toThrow(/couldn't be used/))
  it('refuses something that is not an object', () => expect(() => checkMoments('yes', ctx)).toThrow())
})

describe('joints', () => {
  const ctx = { frames: [7, 9] }
  const joints = Object.fromEntries(JOINTS.map((j) => [j, [500, 400, 'seen']]))
  const good = { frames: [{ frame: 9, joints }, { frame: 7, joints: { ...joints, hipL: [null, null, 'hidden'] } }] }
  it('takes a good one, in time order, with no place for a hidden joint', () => {
    const out = checkJoints(good, ctx)
    expect(out.map((f) => f.frame)).toEqual([7, 9])
    expect(out[0].joints.hipL).toEqual({ seen: 'hidden' })
    expect(out[1].joints.head).toEqual({ x: 500, y: 400, seen: 'seen' })
  })
  it.each<[string, (g: Any) => void]>([
    ['a missing joint', (g) => delete g.frames[0].joints.toeL],
    ['a seen joint with no place', (g) => (g.frames[0].joints.head = [null, null, 'seen'])],
    ['a joint far off the crop', (g) => (g.frames[0].joints.head = [5000, 1, 'seen'])],
    ['a frame that was not shown', (g) => (g.frames[0].frame = 8)],
    ['a frame marked twice', (g) => (g.frames[0].frame = 7)],
    ['a frame left out', (g) => g.frames.pop()],
  ])('refuses %s', (_, change) => expect(() => checkJoints(edit(good, change), ctx)).toThrow(/couldn't be used/))
})

describe('coaching', () => {
  const metrics = { forwardMs: 130, frameMs: 33, headCm: null, backToTs: null, knee: null }
  const ctx: CoachCtx = { frames: [{ frame: 20, label: 'backswing' }, { frame: 24, label: 'contact' }], metrics, unsure: [] }
  const point = { id: 'prep-late', title: 'Racquet back late', reason: 'It is still low.', moment: 'backswing', frame: 20, confidence: 'medium' }
  const good = { points: [point], notSeen: ['base-high'], cannotTell: [] }
  const four = ['prep-late', 'contact-behind', 'base-high', 'finish-wrap'].map((id) => ({ ...point, id }))
  it('takes a good one, and an empty list', () => {
    expect(checkCoaching(good, ctx).points[0].id).toBe('prep-late')
    expect(checkCoaching({ ...good, points: [] }, ctx).points).toEqual([])
  })
  it.each<[string, (g: Any) => void]>([
    ['a point it made up', (g) => (g.points[0].id = 'grip')],
    ['a still it was not shown', (g) => (g.points[0].frame = 22)],
    ['more than three points', (g) => (g.points = four)],
    ['the same point twice', (g) => (g.points = [point, point])],
    ['no reason', (g) => (g.points[0].reason = ' ')],
    ['an essay', (g) => (g.points[0].reason = 'a'.repeat(500))],
    ['a made-up word in "not seen"', (g) => (g.notSeen = ['grip'])],
  ])('refuses %s', (_, change) => expect(() => checkCoaching(edit(good, change), ctx)).toThrow(/couldn't be used/))
  it('has to answer about the last point when asked', () => {
    const asked = { ...ctx, previous: 'finish-wrap' as const }
    expect(() => checkCoaching(good, asked)).toThrow()
    const previous = { id: 'finish-wrap', verdict: 'better', frame: 24 }
    expect(checkCoaching({ ...good, previous }, asked).previous).toEqual(previous)
    expect(() => checkCoaching({ ...good, previous: { ...previous, id: 'prep-late' } }, asked)).toThrow()
  })
})
