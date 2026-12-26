import { describe, expect, it } from 'vitest'
import { retimeMap, retimeStock, STOCK_TIMES } from './stock'
import { KEY_POSITIONS } from './types'

const events = (t: number[]) => Object.fromEntries(KEY_POSITIONS.map((k, i) => [k, { t: t[i] }])) as Record<(typeof KEY_POSITIONS)[number], { t: number }>

describe('retimed stock swing', () => {
  it('puts the five positions on the requested times', () => {
    const want = [-1.1, -0.25, 0, 0.3, 0.7]
    const map = retimeMap(events(want))
    KEY_POSITIONS.forEach((k, i) => expect(map(STOCK_TIMES[k])).toBeCloseTo(want[i], 9))
    expect(map(STOCK_TIMES.ready - 0.1)).toBeCloseTo(want[0] - 0.1, 9)
    expect(map(STOCK_TIMES.recovery + 1)).toBeCloseTo(want[4] + 1, 9)
  })

  it('uses one frame when follow-through and recovery are closer than that, and keeps keys in order', () => {
    const map = retimeMap(events([-1.1, -0.25, 0, 0.3, 0.3]), 1 / 60)
    expect(map(STOCK_TIMES.recovery)).toBeCloseTo(0.3 + 1 / 60, 9)
    const clip = retimeStock(events([-1.1, -0.25, 0, 0.3, 0.3]), 1 / 60)
    for (const track of Object.values(clip.tracks)) {
      for (let i = 1; i < track.length; i++) expect(track[i][0]).toBeGreaterThan(track[i - 1][0])
    }
  })
})
