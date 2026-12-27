import { describe, expect, it } from 'vitest'
import { makeProjector } from '../anim/camera'
import type { Vec2, Vec3 } from '../anim/types'
import { calibrate, COURT_GATE_PX, guessCamera, median } from './calibrate'
import { castToPlane } from './cast'
import { COURT_POINTS } from './courtPoints'
import { synthetic, TRUE_CAMERAS } from './synthetic'
import type { Angle } from './types'

const POINT: Vec3 = [5, 8, 0.9]

describe.each(['behind', 'behind-right', 'side'] as Angle[])('calibrate, %s', (angle) => {
  it('finds a camera that puts a point in the right place with 4 px of noise', () => {
    const truth = makeProjector(TRUE_CAMERAS[angle], 1920, 1080).project(POINT)
    const errors = [1, 2, 3, 4, 5, 6, 7].map((seed) => {
      const { marks } = synthetic({ angle, seed, courtNoisePx: 4 })
      const q = makeProjector(calibrate(marks.court, angle, 1920, 1080).camera, 1920, 1080).project(POINT)
      return Math.hypot(q.x - truth.x, q.y - truth.y)
    })
    expect(median(errors)).toBeLessThan(12)
  })

  it('passes the gate with good marks and fails it with left and right swapped', () => {
    const { marks } = synthetic({ angle })
    expect(calibrate(marks.court, angle, 1920, 1080).errorPx).toBeLessThan(COURT_GATE_PX)
    const swap = (p: string) =>
      p.replace(/left|right|boxL|boxR/g, (s) => ({ left: 'right', right: 'left', boxL: 'boxR', boxR: 'boxL' })[s]!)
    const swapped = marks.court.map((c) => ({ ...c, point: swap(c.point) }))
    expect(calibrate(swapped, angle, 1920, 1080).errorPx).toBeGreaterThan(COURT_GATE_PX)
  })
})

describe('calibrate', () => {
  it('refuses too few or unknown points', () => {
    const { marks } = synthetic({ angle: 'behind' })
    expect(() => calibrate(marks.court.slice(0, 5), 'behind', 1920, 1080)).toThrow(/at least 6/)
    expect(() => calibrate([...marks.court, { point: 'nick', x: 0, y: 0 }], 'behind', 1920, 1080)).toThrow(/nick/)
  })
})

describe('guessCamera', () => {
  const [w, h] = [1920, 1080]
  // low, on the wide lens, tilted up: how the clips are really filmed
  const real = makeProjector({ pos: [3.7, 11, 0.6], target: [3.3, 6, 1.7], fov: 94 }, w, h)
  const seen = [[3, 7.5], [4.4, 6.5], [4.5, 8.2], [3.8, 5]].map(([x, y]) => {
    const feet = [-0.3, 0.3].map((side) => real.project([x + side, y, 0.09])).map((q): Vec2 => [q.x, q.y])
    return { feet, tall: real.project([x, y, 0.9]).scale * 1.8 }
  })
  const mark = (point: string) => {
    const q = real.project(COURT_POINTS[point])
    return { point, x: q.x, y: q.y }
  }
  /** How tall the player would look from the guess, against how tall they do. */
  const heights = (court: ReturnType<typeof mark>[]) => {
    const camera = guessCamera(court, seen, 1.8, w, h)
    const P = makeProjector(camera, w, h)
    return seen.map(({ feet, tall }) => {
      const [l, r] = feet.map((f) => castToPlane(P, f, w, h, 0.09)!)
      const [x, y] = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]
      expect(x).toBeGreaterThan(0)
      expect(x).toBeLessThan(6.4)
      expect(y).toBeLessThan(9.75)
      return (P.project([x, y, 0.9]).scale * 1.8) / tall
    })
  }
  it.each([['no points', []], ['three points in one corner', ['service-left', 'tin-left', 'front-left-floor'].map(mark)]])('keeps the player on the court and about their own height with %s', (_, court) => {
    for (const ratio of heights(court)) expect(Math.abs(Math.log(ratio))).toBeLessThan(0.2)
  })
  it('is not thrown by one wrong point', () => {
    const wrong = { point: 'T', x: 100, y: 200 }
    for (const ratio of heights([...['service-left', 'tin-left', 'front-left-floor'].map(mark), wrong])) expect(Math.abs(Math.log(ratio))).toBeLessThan(0.25)
  })
  it('still gives a camera when the player was never clearly standing', () => {
    expect(guessCamera([], [], 1.8, w, h).pos.every(Number.isFinite)).toBe(true)
  })
})
