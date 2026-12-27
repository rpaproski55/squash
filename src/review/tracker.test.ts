import { describe, expect, it } from 'vitest'
import type { Vec2 } from '../anim/types'
import type { FrameSource, Lab, Square } from './frames'
import { person } from './testTrack'
import { follow, needContact, reachesContact, type Detect } from './tracker'

const TORSO = 100
const BLACK: Lab = [15, 0, 0]
const WHITE: Lab = [90, 0, 0]

/** A court of people, each somewhere (or nowhere) on every frame, and what they wear. */
function scene(count: number, who: { at: (frame: number) => Vec2 | null; torso?: number; wears?: (frame: number) => Lab }[]) {
  let now = 0
  let square: Square = { x: 0, y: 0, size: 1 }
  const src: FrameSource = {
    width: 1920, height: 1080, filled: new Set(), frameTimes: Array.from({ length: count }, (_, i) => i / 30),
    async grab(frame, sq) {
      now = frame
      square = sq
      return {
        canvas: null as unknown as HTMLCanvasElement,
        colour: (p) => who.filter((w) => w.at(frame)).sort((a, b) => far(a.at(frame)!, p) - far(b.at(frame)!, p))[0]?.wears?.(frame) ?? BLACK,
      }
    },
  }
  const far = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const detect: Detect = () =>
    who.flatMap((w) => {
      const at = w.at(now)
      if (!at || Math.abs(at[0] - square.x - square.size / 2) > square.size / 2) return []
      return [{ at: person(at, w.torso ?? TORSO).map(([x, y]): Vec2 => [(x - square.x) / square.size, (y - square.y) / square.size]), visibility: Array(33).fill(1) }]
    })
  return { src, detect }
}
const run = (s: ReturnType<typeof scene>, tapFrame: number, tap: Vec2) => follow(s.src, s.detect, tapFrame, tap, () => {}, new AbortController().signal)
const walk = (frame: number): Vec2 => [600 + 8 * frame, 500]

describe('following the tapped player', () => {
  it('follows both ways from the tap', async () => {
    const track = await run(scene(40, [{ at: walk }]), 20, walk(20))
    expect(track.frames.map((f) => f.frame)).toEqual(Array.from({ length: 40 }, (_, i) => i))
    expect(track.endedEarly).toBeUndefined()
    expect(track.bodyPx).toBeCloseTo(340)
  })

  it('picks the person who was tapped', async () => {
    const track = await run(scene(10, [{ at: () => [300, 500] }, { at: () => [700, 500] }]), 5, [690, 480])
    expect((track.frames[5].px[11][0] + track.frames[5].px[12][0]) / 2).toBeCloseTo(700)
  })

  it('gets through a gap of three frames, and stops at four', async () => {
    const gap = (n: number) => scene(40, [{ at: (f) => (f > 25 && f <= 25 + n ? null : walk(f)) }])
    const three = await run(gap(3), 20, walk(20))
    expect(three.frames.map((f) => f.frame)).not.toContain(26)
    expect(three.frames.at(-1)!.frame).toBe(39)
    const four = await run(gap(4), 20, walk(20))
    expect(four.frames.at(-1)!.frame).toBe(25)
    expect(four.endedEarly).toEqual({ side: 'after', frame: 26, why: 'lost' })
  })

  it('stops when someone else comes near, and returns nothing past it', async () => {
    const track = await run(scene(40, [{ at: walk }, { at: (f) => [1000 - 8 * f, 500] }]), 10, walk(10))
    // 400 px apart at the start, closing 16 a frame; "near" is 0.35 of 340 px
    expect(track.endedEarly).toEqual({ side: 'after', frame: 18, why: 'crossed' })
    expect(track.frames.at(-1)!.frame).toBe(17)
  })

  it('stops where the legs are hidden for three frames, and keeps none of them', async () => {
    const s = scene(40, [{ at: walk }])
    let looks = 0
    const hidden: Detect = (picture) => s.detect(picture).map((f) => ({ ...f, visibility: f.visibility.map((v, i) => (looks > 10 && i >= 25 ? 0.1 : v)) }))
    // the tap first, then on from it: look 11 is frame 20
    const track = await follow(s.src, (p) => (looks++, hidden(p)), 10, walk(10), () => {}, new AbortController().signal)
    expect(track.endedEarly).toEqual({ side: 'before', frame: 9, why: 'lost' })
    expect(track.frames.at(-1)!.frame).toBe(19)
  })

  it('carries on past someone smaller, who is further away', async () => {
    const track = await run(scene(40, [{ at: walk }, { at: (f) => [1000 - 8 * f, 470], torso: 70 }]), 10, walk(10))
    expect(track.endedEarly).toBeUndefined()
    // and never swaps to them
    for (const f of track.frames) expect((f.px[11][0] + f.px[12][0]) / 2).toBeCloseTo(walk(f.frame)[0])
  })

  it('carries on past someone as big whose feet are further up the court', async () => {
    const track = await run(scene(40, [{ at: walk }, { at: (f) => [1000 - 8 * f, 430] }]), 10, walk(10))
    expect(track.endedEarly).toBeUndefined()
    for (const f of track.frames) expect((f.px[11][0] + f.px[12][0]) / 2).toBeCloseTo(walk(f.frame)[0])
  })
  it('does not take the same person found twice for a crowd', async () => {
    const track = await run(scene(20, [{ at: walk }, { at: (f) => [walk(f)[0] + 6, 503] }]), 10, walk(10))
    expect(track.endedEarly).toBeUndefined()
  })

  it('stops when the clothes change, and drops the frames that showed it', async () => {
    const track = await run(scene(40, [{ at: walk, wears: (f) => (f < 12 ? WHITE : BLACK) }]), 20, walk(20))
    expect(track.endedEarly).toEqual({ side: 'before', frame: 11, why: 'crossed' })
    expect(track.frames[0].frame).toBe(12)
  })

  it('says so when nobody is at the tap', async () => {
    await expect(run(scene(10, [{ at: () => null }]), 5, [500, 500])).rejects.toMatchObject({ why: 'nobody', seen: { tapFrame: 5, tap: [500, 500] } })
  })

  it('looks wider when nobody shows in the first square', async () => {
    const s = scene(20, [{ at: walk }])
    // a big player close up: found only once the square is wide enough
    let square = 0
    const src: FrameSource = { ...s.src, grab: (f, sq, out) => { square = sq.size; return s.src.grab(f, sq, out) } }
    const track = await follow(src, (p) => (square > 0.3 * 1080 * 2 && square < 0.4 * 1080 * 2 ? [] : s.detect(p)), 10, walk(10), () => {}, new AbortController().signal)
    expect(track.frames.some((f) => f.frame === 10)).toBe(true)
  })

  it('stops when asked', async () => {
    const stop = new AbortController()
    const s = scene(40, [{ at: walk }])
    await expect(follow(s.src, s.detect, 20, walk(20), (done) => done === 5 && stop.abort(), stop.signal)).rejects.toThrow('Stopped')
  })

  it('needs 0.35 s either side of contact', async () => {
    const s = scene(40, [{ at: (f) => (f < 12 ? null : walk(f)) }])
    const track = await run(s, 20, walk(20))
    expect(reachesContact(track, s.src.frameTimes, 20)).toBe(false)
    expect(() => needContact(track, s.src.frameTimes, 20)).toThrow('lost you')
    expect(reachesContact(track, s.src.frameTimes, 23)).toBe(true)
  })
})
