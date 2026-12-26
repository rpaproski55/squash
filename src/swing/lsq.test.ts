import { describe, expect, it } from 'vitest'
import { solve } from './lsq'

describe('solve', () => {
  const xs = [0, 0.5, 1, 1.5, 2, 2.5, 3]
  const ys = xs.map((x) => 2 * Math.exp(-0.7 * x) + 0.5)
  const curve = (p: number[]) => xs.map((x, i) => p[0] * Math.exp(-p[1] * x) + p[2] - ys[i])

  it('recovers a known curve', () => {
    const { p, cost } = solve(curve, [1, 0.2, 0])
    expect(p[0]).toBeCloseTo(2, 3)
    expect(p[1]).toBeCloseTo(0.7, 3)
    expect(p[2]).toBeCloseTo(0.5, 3)
    expect(cost).toBeLessThan(1e-8)
  })

  it('stops cleanly when a parameter has no effect', () => {
    const { p, cost } = solve((q) => curve(q.slice(0, 3)), [1, 0.2, 0, 42])
    expect(p[3]).toBeCloseTo(42, 6)
    expect(cost).toBeLessThan(1e-8)
    expect(p.every(Number.isFinite)).toBe(true)
  })
})
