import { describe, expect, it } from 'vitest'
import { makeProjector } from '../anim/camera'
import { solveFigure } from '../anim/figure/solve'
import { sampleTrack } from '../anim/tracks'
import { V } from '../anim/vec'
import { median } from './calibrate'
import { fitSwing, jointOf, placeSwing } from './fit'
import { alteredStock, synthetic, type Synthetic } from './synthetic'
import { JOINTS, type Angle, type Swing } from './types'

function errors(s: Synthetic, swing: Swing) {
  const P = makeProjector(s.camera, s.info.width, s.info.height)
  const view: number[] = []
  const space: number[] = []
  const chest: number[] = []
  for (const { t } of swing.sure) {
    const a = placeSwing(s.truth, t)
    const b = placeSwing(swing, t)
    for (const j of JOINTS) {
      const p = P.project(jointOf(a, j))
      const q = P.project(jointOf(b, j))
      view.push((Math.hypot(p.x - q.x, p.y - q.y) / p.scale) * 100)
      space.push(V.len(V.sub(jointOf(a, j), jointOf(b, j))) * 100)
    }
    chest.push(Math.abs(sampleTrack(swing.figure.tracks.chestYaw, t) - sampleTrack(s.truth.figure.tracks.chestYaw, t)))
  }
  return { view: median(view), space: median(space), chest: median(chest) }
}

describe.each(['behind', 'behind-right', 'side'] as Angle[])('fitSwing, %s', { timeout: 30_000 }, (angle) => {
  const cases = [1, 2, 3, 4, 5].map((seed) => {
    const s = synthetic({ angle, seed })
    return { s, swing: fitSwing(s.info, s.marks, 1.75) }
  })
  const { s, swing } = cases[2] // the hardest of the five for depth

  it('lands close to the true swing from noisy marks, typically', () => {
    const all = cases.map((c) => errors(c.s, c.swing))
    expect(median(all.map((e) => e.view))).toBeLessThanOrEqual(6)
    expect(median(all.map((e) => e.space))).toBeLessThanOrEqual(12)
    expect(median(all.map((e) => e.chest))).toBeLessThanOrEqual(10)
  })

  it('keeps planted feet still, puts contact at 0 and never over-stretches a limb', () => {
    expect(swing.events.contact.t).toBe(0)
    expect(swing.figure.tracks.racquetDir.filter((k) => k[2] === 'peak').map((k) => k[0])).toEqual([0])
    const at = (f: number) => s.info.frameTimes[f] - s.info.frameTimes[s.marks.events.contact.frame]
    for (const p of s.marks.plants) {
      const keys = swing.figure.tracks[p.foot === 'L' ? 'footL' : 'footR']
      const from = Math.max(at(p.from), swing.figure.start)
      const to = Math.min(at(p.to), swing.figure.end)
      if (to <= from) continue
      const spot = sampleTrack(keys, from)
      for (let i = 1; i <= 10; i++) sampleTrack(keys, from + ((to - from) * i) / 10).forEach((v, c) => expect(v).toBeCloseTo(spot[c], 9))
    }
    for (const c of cases) {
      for (let t = c.swing.figure.start; t <= c.swing.figure.end; t += 1 / 60) {
        const f = solveFigure(c.swing.figure, t)
        for (const limb of [f.legL, f.legR, f.armL, f.armR]) expect(limb.stretch).toBeLessThanOrEqual(1.04)
      }
    }
  })

  it('puts the clip origin under the contact point', () => {
    const head = placeSwing(swing, 0).racquet.head
    expect(head[0]).toBeCloseTo(swing.anchor.x, 2)
    expect(head[1]).toBeCloseTo(swing.anchor.y, 2)
    expect(swing.figure.contactHeight).toBeCloseTo(head[2], 2)
  })
})

describe('fitSwing', { timeout: 30_000 }, () => {
  it('does not pull an open chest back to the textbook', () => {
    const figure = alteredStock(5, { amount: 0, chestYaw: -30 }) // smaller yaw is nearer the front wall: more open
    const s = synthetic({ angle: 'behind', seed: 5, figure })
    const swing = fitSwing(s.info, s.marks, 1.75)
    const opened = [-0.34, -0.2, -0.1, 0, 0.1, 0.2].map(
      (t) => sampleTrack(alteredStock(5, { amount: 0 }).tracks.chestYaw, t) - sampleTrack(swing.figure.tracks.chestYaw, t),
    )
    expect(median(opened)).toBeGreaterThanOrEqual(20)
  })

  it('recovers the same joint angles whatever the player height', () => {
    const fits = [1.6, 1.95].map((height) => {
      const s = synthetic({ angle: 'side', seed: 4, height, noiseCm: 3, hidden: 0 })
      return fitSwing(s.info, s.marks, height)
    })
    for (const channel of ['chestYaw', 'hipYaw', 'lean'] as const) {
      const d = fits[0].sure.map(({ t }) => Math.abs(sampleTrack(fits[0].figure.tracks[channel], t) - sampleTrack(fits[1].figure.tracks[channel], t)))
      expect(median(d)).toBeLessThan(5)
    }
  })
})
