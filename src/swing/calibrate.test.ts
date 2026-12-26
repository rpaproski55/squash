import { describe, expect, it } from 'vitest'
import { makeProjector } from '../anim/camera'
import type { Vec3 } from '../anim/types'
import { calibrate, COURT_GATE_PX, median } from './calibrate'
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
