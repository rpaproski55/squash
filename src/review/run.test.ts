import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Vec2 } from '../anim/types'
import { fitSwing, jointOf, placeSwing } from '../swing/fit'
import { synthetic } from '../swing/synthetic'
import { JOINTS, type FrameMarks, type Joint, type Mark } from '../swing/types'
import { makeProjector } from '../anim/camera'

import type { FrameSource, Square } from './frames'
import type { Reader } from './reader'
import { createReview, type ReviewInput } from './run'
import { trackFromSynthetic } from './testTrack'
import { BadReplyError } from './validate'

// no canvas here: the pictures are blank, and the reader below never looks at them
vi.mock('./images', async (original) => ({
  ...(await original<typeof import('./images')>()),
  courtImages: async () => ({ images: [new Blob()], regions: [{ x: 0, y: 0, w: 1920, h: 1080 }] }),
  momentSheets: async () => [new Blob()],
  cropImage: async () => new Blob(),
}))

const s = synthetic({ angle: 'behind', seed: 2, noiseCm: 1, hidden: 0, courtNoisePx: 0.5, fps: 30 })
const { frameTimes, width, height } = s.info
const contact = s.marks.events.contact.frame
const whole = trackFromSynthetic(s)
// the window the page would read: 1.3 s before the hit to 2.5 s after
const from = contact - 39
const to = contact + 75
const P = makeProjector(s.camera, width, height)

function world() {
  let now = 0
  let square: Square = { x: 0, y: 0, size: 1 }
  const src: FrameSource = {
    width, height, filled: new Set(), frameTimes: frameTimes.slice(from, to + 1),
    async grab(frame, sq) {
      now = frame
      square = sq
      return { canvas: null as unknown as HTMLCanvasElement, colour: () => [20, 0, 0] }
    },
  }
  const detect = vi.fn(() => {
    const f = whole.frames[now + from]
    return [{ at: f.px.map(([x, y]): Vec2 => [(x - square.x) / square.size, (y - square.y) / square.size]), visibility: f.visibility }]
  })
  return { src, detect }
}

const shift = (n: number) => n - from
const events = Object.fromEntries(Object.entries(s.marks.events).map(([k, e]) => [k, { ...e, frame: Math.max(k === 'ready' ? 0 : 1, shift(e.frame)) }])) as typeof s.marks.events

let crops: { frame: number; x: number; y: number; size: number }[] = []
function reader(over: Partial<Reader> = {}): Reader {
  return {
    maxImages: 20,
    court: vi.fn(async () => s.marks.court),
    moments: vi.fn(async () => ({ shot: 'forehand-drive' as const, events })),
    joints: vi.fn(async (_: Blob[], { frames }: { frames: number[] }) =>
      frames.map((frame): FrameMarks => {
        const pose = placeSwing(s.truth, frameTimes[frame + from] - frameTimes[contact])
        const crop = crops.find((c) => c.frame === frame)!
        const joints = Object.fromEntries(JOINTS.map((j): [Joint, Mark] => {
          const q = P.project(jointOf(pose, j))
          return [j, { x: ((q.x - crop.x) / crop.size) * 1000, y: ((q.y - crop.y) / crop.size) * 1000, seen: 'seen' }]
        })) as Record<Joint, Mark>
        return { frame, joints }
      })),
    coach: vi.fn(async (_, ctx) => ({
      points: [{ id: 'finish-wrap' as const, title: 'Finish wraps round', reason: 'r', moment: 'follow' as const, frame: ctx.frames[0].frame, confidence: 'high' as const }],
      notSeen: [], cannotTell: [],
    })),
    ...over,
  }
}
const input = (r: Reader, w = world()): ReviewInput => ({
  id: 'r1', ...w, reader: r, tapTime: frameTimes[contact], tap: [0, 0].map((_, i) => (whole.frames[contact].px[11][i] + whole.frames[contact].px[24][i]) / 2) as Vec2,
  heightCm: 175, fit: async ({ info, marks, height: h, guessed }) => fitSwing(info, marks, h, { pullFeet: true, guessed }),
})
const go = (review: ReturnType<typeof createReview>, signal = new AbortController().signal) => review.run(signal, () => {})

beforeEach(async () => {
  const { cropFor } = await vi.importActual<typeof import('./images')>('./images')
  const track = { ...whole, frames: whole.frames.slice(from, to + 1).map((f) => ({ ...f, frame: f.frame - from })) }
  // the crop's size follows the body size the tracker reads at the tap
  const { follow } = await import('./tracker')
  const i = input(reader())
  const real = await follow(i.src, i.detect, contact - from, i.tap, () => {}, new AbortController().signal)
  crops = real.frames.map((f) => cropFor({ ...track, frames: real.frames, bodyPx: real.bodyPx }, f.frame))
})

describe('a review', { timeout: 60_000 }, () => {
  it('goes from a tap to a replay and coaching with nothing else', async () => {
    const r = reader()
    const out = await go(createReview(input(r)))
    expect(out.noReplay).toBeUndefined()
    expect(out.moments.contact).toEqual({ frame: contact - from, sure: true, by: 'agreed' })
    expect(out.swing!.quality.fitErrorCm).toBeLessThan(6)
    expect(out.swing!.events.contact.t).toBe(0)
    expect(out.metrics.forwardMs).toBeGreaterThan(0)
    expect(out.coaching!.points.map((p) => p.id)).toEqual(['finish-wrap'])
    for (const call of [r.court, r.moments, r.joints, r.coach]) expect(call).toHaveBeenCalledTimes(1)
  })

  it('carries on after a lost connection without asking twice', async () => {
    const coach = vi.fn(reader().coach).mockRejectedValueOnce(new Error('offline'))
    const w = world()
    const r = reader({ coach })
    const review = createReview(input(r, w))
    await expect(go(review)).rejects.toThrow('offline')
    const looks = w.detect.mock.calls.length
    expect((await go(review)).coaching).not.toBeNull()
    expect(w.detect).toHaveBeenCalledTimes(looks)
    for (const call of [r.court, r.moments, r.joints]) expect(call).toHaveBeenCalledTimes(1)
    expect(coach).toHaveBeenCalledTimes(2)
  })

  it('keeps the reading that worked when the other one failed', async () => {
    const court = vi.fn(reader().court).mockRejectedValueOnce(new Error('offline'))
    const r = reader({ court })
    const review = createReview(input(r))
    await expect(go(review)).rejects.toThrow('offline')
    await go(review)
    expect(r.moments).toHaveBeenCalledTimes(1)
    expect(court).toHaveBeenCalledTimes(2)
  })

  it('stops when asked, and asks Claude nothing more', async () => {
    const stop = new AbortController()
    const r = reader({ moments: vi.fn(async () => { stop.abort(); return { shot: 'forehand-drive' as const, events } }) })
    await expect(go(createReview(input(r)), stop.signal)).rejects.toThrow('Stopped')
    expect(r.joints).not.toHaveBeenCalled()
  })

  it.each([0, 3])('still gives a replay from a likely camera with %i court points, but no numbers from the floor', async (n) => {
    const court = vi.fn(async () => s.marks.court.slice(0, n))
    const out = await go(createReview(input(reader({ court }))))
    expect(court).toHaveBeenCalledTimes(2)
    expect(out.noReplay).toBeUndefined()
    expect(out.courtGuessed).toBe(true)
    expect(out.swing!.quality.courtErrorPx).toBeNull()
    expect(out.swing!.quality.fitErrorCm).toBeLessThan(15)
    expect(out.metrics).toMatchObject({ backToTs: null, knee: null })
    expect(out.coaching).not.toBeNull()
  })

  it('puts two half readings of the court together', async () => {
    const court = vi.fn(async () => court.mock.calls.length === 1 ? s.marks.court.slice(0, 5) : s.marks.court.slice(5, 10))
    const out = await go(createReview(input(reader({ court }))))
    expect(court).toHaveBeenCalledTimes(2)
    expect(out.courtGuessed).toBe(false)
    expect(out.court).toHaveLength(10)
  })

  it('still gives a replay when the player is lost soon after the hit', async () => {
    const w = world()
    const { grab } = w.src
    let now = 0
    w.src.grab = (f, sq, out) => { now = f; return grab(f, sq, out) }
    const whoever = w.detect
    const out = await go(createReview({ ...input(reader(), w), detect: () => (now > contact - from + 5 ? [] : whoever()) }))
    expect(out.noReplay).toBeUndefined()
    expect(out.swing).not.toBeNull()
  })

  it('still gives findings, as guesses, when nobody is found at the tap', async () => {
    const r = reader()
    const out = await go(createReview({ ...input(r), detect: () => [] }))
    expect(out).toMatchObject({ swing: null, noReplay: 'lost', lost: { why: 'nobody' }, metrics: { headCm: null, backToTs: null, knee: null } })
    expect(out.coaching!.points[0]).toMatchObject({ id: 'finish-wrap', confidence: 'low' })
    expect(r.joints).not.toHaveBeenCalled()
  })

  it('still gives findings when the player is lost right after the hit', async () => {
    const w = world()
    const { grab } = w.src
    let now = 0
    w.src.grab = (f, sq, out) => { now = f; return grab(f, sq, out) }
    const whoever = w.detect
    const out = await go(createReview({ ...input(reader(), w), detect: () => (now > contact - from + 1 ? [] : whoever()) }))
    expect(out).toMatchObject({ swing: null, noReplay: 'lost', lost: { why: 'short' } })
    expect(out.coaching!.points).toHaveLength(1)
  })

  it('builds the replay from the tracker alone when the marks cannot be used', async () => {
    const out = await go(createReview(input(reader({ joints: vi.fn(async () => { throw new BadReplyError('x') }) }))))
    expect(out).toMatchObject({ trackerOnly: true, armAgrees: false })
    expect(out.noReplay).toBeUndefined()
    expect(out.swing).not.toBeNull()
    expect(out.coaching!.points).toHaveLength(1)
  })

  it('asks once more for an answer it could not use, and no more than that', async () => {
    const coach = vi.fn(reader().coach).mockRejectedValueOnce(new BadReplyError('x'))
    expect((await go(createReview(input(reader({ coach }))))).coaching).not.toBeNull()
    const never = vi.fn(async () => { throw new BadReplyError('x') })
    await expect(go(createReview(input(reader({ coach: never }))))).rejects.toThrow(BadReplyError)
    expect(never).toHaveBeenCalledTimes(2)
  })

  it('gives no findings for another shot', async () => {
    const r = reader({ moments: vi.fn(async () => ({ shot: 'other' as const, events })) })
    const out = await go(createReview(input(r)))
    expect(out.coaching).toBeNull()
    expect(out.swing).not.toBeNull()
    expect(r.coach).not.toHaveBeenCalled()
  })

  it('does not read the court again for a second shot from the same clip', async () => {
    const r = reader()
    await go(createReview({ ...input(r), court: s.marks.court }))
    expect(r.court).not.toHaveBeenCalled()
  })
})
