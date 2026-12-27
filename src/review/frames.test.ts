import { describe, expect, it } from 'vitest'
import { fillGaps, fpsOf, nearestFrame, seekTime, toLab } from './frames'

describe('frame times', () => {
  it('fills evenly where the browser skipped, and says which', () => {
    const seen = [0, 1, 2, 5, 6].map((n) => 10 + n / 30)
    const { frameTimes, filled } = fillGaps(seen)
    expect(frameTimes.map((t) => Math.round((t - 10) * 30))).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect([...filled]).toEqual([3, 4])
  })
  it('drops repeats and puts late reports in order', () => {
    expect(fillGaps([0.2, 0.1, 0.1, 0.3]).frameTimes).toEqual([0.1, 0.2, 0.3])
  })
  it('seeks inside the frame, and finds it again', () => {
    const times = [0, 1, 2, 3].map((n) => 5 + n / 60)
    expect(fpsOf(times)).toBeCloseTo(60)
    for (let f = 0; f < 4; f++) {
      const t = seekTime(times, f)
      expect(t).toBeGreaterThan(times[f])
      expect(t).toBeLessThan(times[f] + 0.5 / 60)
      expect(nearestFrame(times, t)).toBe(f)
    }
  })
  it('knows black from white', () => {
    expect(toLab(0, 0, 0)[0]).toBeCloseTo(0, 0)
    expect(toLab(255, 255, 255)[0]).toBeCloseTo(100, 0)
  })
})
