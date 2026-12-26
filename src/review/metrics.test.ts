import { describe, expect, it } from 'vitest'
import { makeProjector } from '../anim/camera'
import type { Vec2 } from '../anim/types'
import { synthetic, TRUE_CAMERAS } from '../swing/synthetic'
import { kneeAngle, kneeBand, measure } from './metrics'
import { frameOf, person, trackFromSynthetic, trackOf } from './testTrack'
import { LM } from './tracker'

const times = Array.from({ length: 90 }, (_, i) => i / 30)
const court = { camera: TRUE_CAMERAS.behind, width: 1920, height: 1080 }
const P = makeProjector(court.camera, 1920, 1080)
const base = { frameTimes: times, fps: 30, heightCm: 170, contact: 30, backswing: 26, claude: undefined, court: null }

/** Someone whose ankles stand on a spot of the court. */
const standing = (spots: Vec2[]) => ({
  bodyPx: 340,
  frames: spots.map(([x, y], i) => {
    const px = person([900, 500], 100)
    for (const [n, dx] of [[LM.ankleL, -0.1], [LM.ankleR, 0.1]]) {
      const q = P.project([x + dx, y, 0.08])
      px[n] = [q.x, q.y]
    }
    return frameOf(i, px)
  }),
})

describe('metrics', () => {
  it('times the forward swing, with the frame it is good to', () => {
    const m = measure({ ...base, track: trackOf(Array(60).fill([0.3, 0])) })
    expect(m.forwardMs).toBeCloseTo(133.3, 0)
    expect(m.frameMs).toBeCloseTo(33.3, 0)
  })

  it('measures a head that moves 10 cm, and one that is still', () => {
    const track = trackOf(Array(60).fill([0.3, 0]))
    expect(measure({ ...base, track }).headCm).toBeCloseTo(0)
    // 340 px is 170 cm, so 20 px is 10 cm
    for (const n of [LM.earL, LM.earR]) track.frames[33].px[n][0] += 20
    expect(measure({ ...base, track }).headCm).toBeCloseTo(10)
    // four frames out is not "through contact"
    for (const n of [LM.earL, LM.earR]) track.frames[34].px[n][0] += 200
    expect(measure({ ...base, track }).headCm).toBeCloseTo(10)
  })

  it('has no head number when a frame is missing or the ears are hidden', () => {
    const gap = trackOf(Array(60).fill([0.3, 0]))
    gap.frames.splice(31, 1)
    expect(measure({ ...base, track: gap }).headCm).toBeNull()
    const hidden = trackOf(Array(60).fill([0.3, 0]))
    hidden.frames[29].visibility[LM.earL] = hidden.frames[29].visibility[LM.earR] = 0.1
    expect(measure({ ...base, track: hidden }).headCm).toBeNull()
  })

  it('times the way back to the T', () => {
    // from the back corner to the T, 0.1 m a frame, from the hit on frame 30
    const spots = Array.from({ length: 80 }, (_, i): Vec2 => [3.2, i < 30 ? 8.44 : Math.max(5.44, 8.44 - 0.1 * (i - 30))])
    expect(measure({ ...base, track: standing(spots), court }).backToTs).toBeCloseTo(0.6, 1)
    expect(measure({ ...base, track: standing(spots.slice(0, 45)), court }).backToTs).toBeNull()
    expect(measure({ ...base, track: standing(spots) }).backToTs).toBeNull()
  })

  it('has nothing to time when the shot was hit from the T', () => {
    expect(measure({ ...base, track: standing(Array(60).fill([3.2, 5.9])), court }).backToTs).toBeNull()
  })

  it('bands the knee', () => {
    expect(kneeAngle([0, 0], [0, 1], [0, 2])).toBeCloseTo(180)
    expect(kneeAngle([0, 0], [0, 1], [1, 1])).toBeCloseTo(90)
    expect([100, 130, 160].map(kneeBand)).toEqual(['deep', 'medium', 'tall'])
  })

  it('gives a knee band only when both readings agree', () => {
    const s = synthetic({ angle: 'behind', seed: 2, noiseCm: 0.5, hidden: 0, fps: 30 })
    const c = s.marks.events.contact.frame
    const claude = structuredClone(s.marks.passes[1].find((f) => f.frame === c)!)
    const input = { ...base, frameTimes: s.info.frameTimes, contact: c, backswing: c - 5, track: trackFromSynthetic(s), court: { ...court, camera: s.camera }, claude }
    expect(measure(input).knee).not.toBeNull()
    for (const side of ['L', 'R'] as const) {
      const [h, a] = [claude.joints[`hip${side}`], claude.joints[`ankle${side}`]]
      // folded right up, which the tracker does not see
      claude.joints[`knee${side}`] = { x: (h.x! + a.x!) / 2 + 900, y: (h.y! + a.y!) / 2, seen: 'seen' }
    }
    expect(measure(input).knee).toBeNull()
  })
})
