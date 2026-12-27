import { describe, expect, it } from 'vitest'
import { sampleTrack } from '../anim/tracks'
import { calibrate, passesCameraGate } from './calibrate'
import { COURT_POINTS } from './courtPoints'
import { fitSwing } from './fit'
import { synthetic, TRUE_CAMERAS } from './synthetic'
import type { Marks, Plant } from './types'
import { makeProjector } from '../anim/camera'

const base = synthetic({ angle: 'behind', seed: 1 })
const broken = (change: (m: Marks) => void) => {
  const m = structuredClone(base.marks)
  change(m)
  return () => fitSwing(base.info, m, 1.75)
}

describe('bad input is refused', () => {
  it.each<[string, (m: Marks) => void]>([
    ['a court point with no x', (m) => delete (m.court[0] as { x?: number }).x],
    ['a NaN court point', (m) => (m.court[0].y = NaN)],
    ['a court point off the frame', (m) => (m.court[0].x = 5000)],
    ['an event past the clip', (m) => (m.events.follow.frame = 100_000)],
    ['ready after contact', (m) => (m.events.ready.frame = m.events.contact.frame + 1)],
    ['a plant that ends before it starts', (m) => (m.plants[0] = { foot: 'L', from: 50, to: 10 })],
    ['a joint with no position', (m) => (m.passes[0][0].joints.head = { seen: 'seen' })],
  ])('%s', (_, change) => expect(broken(change)).toThrow(/Bad marks/))

  it('a camera error that is not a number', () => {
    for (const e of [NaN, null, undefined, 9]) expect(passesCameraGate(e)).toBe(false)
    expect(passesCameraGate(2)).toBe(true)
  })
})

describe('calibrate', () => {
  const front = base.marks.court.filter((c) => COURT_POINTS[c.point][1] === 0)

  it('refuses points on the front wall only, or nearly', () => {
    expect(front.length).toBeGreaterThanOrEqual(6)
    expect(() => calibrate(front, 'behind', 1920, 1080)).toThrow(/back from the front wall/)
    const one = base.marks.court.find((c) => COURT_POINTS[c.point][1] > 4)!
    expect(() => calibrate([...front, one], 'behind', 1920, 1080)).toThrow(/back from the front wall/)
  })

  it('refuses a point marked twice', () => {
    expect(() => calibrate(Array(6).fill(base.marks.court[0]), 'behind', 1920, 1080)).toThrow(/twice/)
  })

  it('works on a portrait clip', () => {
    const P = makeProjector(TRUE_CAMERAS.behind, 1080, 1920)
    const court = Object.entries(COURT_POINTS).flatMap(([point, p]) => {
      const q = P.project(p)
      return q.depth > 0.5 && q.x >= 0 && q.x <= 1080 && q.y >= 0 && q.y <= 1920 ? [{ point, x: q.x, y: q.y }] : []
    })
    expect(calibrate(court, 'behind', 1080, 1920).errorPx).toBeLessThan(1)
  })
})

describe('what is not measured says so', { timeout: 30_000 }, () => {
  it('has no pass difference for an empty or copied second pass, and nothing sure', () => {
    for (const second of [[], structuredClone(base.marks.passes[0])]) {
      const swing = fitSwing(base.info, { ...base.marks, passes: [base.marks.passes[0], second] }, 1.75)
      expect(swing.quality.passDiffCm).toBeNull()
      expect(swing.sure.some((k) => Object.values(k.sure).some(Boolean))).toBe(false)
    }
  })

  it('draws the legs unsure while a foot is in the air', () => {
    const s = synthetic({ angle: 'behind', seed: 1, noiseCm: 0.5, hidden: 0 })
    const swing = fitSwing(s.info, s.marks, 1.75)
    const air = swing.sure.filter((k) => !(k.planted!.L && k.planted!.R))
    expect(air.length).toBeGreaterThan(0)
    expect(air.every((k) => !k.sure.legs)).toBe(true)
    expect(swing.sure.some((k) => k.sure.legs)).toBe(true)
  })
})

describe('a foot marked out of reach', () => {
  const s = synthetic({ angle: 'side', seed: 1, noiseCm: 0.5, hidden: 0 })
  const contact = s.marks.events.contact.frame
  const marks = structuredClone(s.marks)
  // the front foot is said to stand a stride further on than any leg could go
  for (const pass of marks.passes) for (const f of pass) if (f.frame > contact) for (const j of ['ankleL', 'toeL'] as const) if (f.joints[j].x !== undefined) f.joints[j].x! += 450

  it('is refused when someone can correct it', () => expect(() => fitSwing(s.info, marks, 1.75)).toThrow(/out of the leg's reach/))
  it('is brought in, with the legs faded, when nobody can', () => {
    const swing = fitSwing(s.info, marks, 1.75, { pullFeet: true })
    expect(swing.sure.filter((k) => k.t > 0.1).some((k) => k.sure.legs)).toBe(false)
  })
})

describe('feet placed as the marking guide says', { timeout: 60_000 }, () => {
  it.each([1, 2, 3, 4])('never sinks the pelvis: side-on, seed %i', (seed) => {
    const s = synthetic({ angle: 'side', seed, noiseCm: 6, hidden: 0 })
    const frames = s.marks.passes[0].map((m) => m.frame)
    const extra: Plant[] = (['L', 'R'] as const).flatMap((foot) =>
      frames
        .filter((f, i) => i % 2 === 0 && !s.marks.plants.some((p) => p.foot === foot && f >= p.from && f <= p.to))
        .map((f) => ({ foot, from: f, to: f })),
    )
    let swing
    try {
      swing = fitSwing(s.info, { ...s.marks, plants: [...s.marks.plants, ...extra] }, 1.75)
    } catch (e) {
      // refusing is fine; a silently buried mannequin is not
      expect(String(e)).toMatch(/out of the leg's reach/)
      return
    }
    for (let t = swing.figure.start; t <= swing.figure.end; t += 1 / 60) {
      expect(sampleTrack(swing.figure.tracks.pelvisHeight, t)).toBeGreaterThan(0.39)
    }
  })
})
