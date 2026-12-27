import { describe, expect, it } from 'vitest'
import type { Vec2 } from '../anim/types'
import { fitSwing } from '../swing/fit'
import { synthetic } from '../swing/synthetic'
import type { FrameMarks, Joint } from '../swing/types'
import { combine, plantsFrom, trackerMarks } from './combine'
import { trackFromSynthetic, trackOf } from './testTrack'
import { LM } from './tracker'

const s = synthetic({ angle: 'behind', seed: 2, noiseCm: 1, hidden: 0, courtNoisePx: 0.5, fps: 30 })
const track = trackFromSynthetic(s)
const contact = s.marks.events.contact.frame
const claude = s.marks.passes[1]
const input = { id: 'r1', court: s.marks.court, events: s.marks.events, track, claude, crops: s.marks.crops, fps: 30, heightCm: 175 }
const crop = s.marks.crops.find((c) => c.frame === contact)!
const at = (list: FrameMarks[], j: Joint) => list.find((f) => f.frame === contact)!.joints[j]
const gap = (a: { x?: number; y?: number }, b: { x?: number; y?: number }) => Math.hypot(a.x! - b.x!, a.y! - b.y!)
/** Change what the tracker says on the contact frame. */
const altered = (change: (px: Vec2[]) => void) => {
  const t = structuredClone(track)
  change(t.frames.find((f) => f.frame === contact)!.px)
  return t
}

describe('combining the two readings', () => {
  it('runs through the fit, and most of the body is solid at contact', { timeout: 30_000 }, () => {
    const { marks, armAgrees } = combine(input)
    expect(armAgrees).toBe(true)
    const swing = fitSwing(s.info, marks, 1.75)
    const sure = swing.sure.find((k) => k.t === 0)!.sure
    expect(sure).toMatchObject({ head: true, torso: true, hitArm: true })
    // only Claude sees the racquet, and that is enough when it is a racquet's length from a sure hand
    expect(sure.racquet).toBe(true)
  })

  it('a racquet head marked too far from the hand is faded', { timeout: 30_000 }, () => {
    const { marks } = combine(input)
    for (const f of marks.passes[1]) f.joints.racquetHead.x! += 350
    expect(fitSwing(s.info, marks, 1.75).sure.some((k) => k.sure.racquet)).toBe(false)
  })

  it('puts swapped legs right', () => {
    const swapped = altered((px) => {
      for (const [l, r] of [[LM.hipL, LM.hipR], [LM.kneeL, LM.kneeR], [LM.ankleL, LM.ankleR], [LM.toeL, LM.toeR]]) [px[l], px[r]] = [px[r], px[l]]
    })
    const { marks } = combine({ ...input, track: swapped })
    expect(gap(at(marks.passes[0], 'ankleL'), at(claude, 'ankleL'))).toBeLessThan(30)
    expect(at(marks.passes[1], 'ankleL').seen).toBe('seen')
  })

  it('an arm hugging the body loses to Claude’s, and is not sure', { timeout: 30_000 }, () => {
    const hugging = altered((px) => {
      px[LM.elbowR] = [px[LM.shoulderR][0], px[LM.shoulderR][1] + 60]
      px[LM.wristR] = [px[LM.hipR][0], px[LM.hipR][1]]
    })
    const { marks, armAgrees } = combine({ ...input, track: hugging })
    expect(armAgrees).toBe(false)
    expect(at(marks.passes[0], 'handR')).toEqual({ seen: 'hidden' })
    expect(at(marks.passes[1], 'handR')).toMatchObject({ x: at(claude, 'handR').x, seen: 'blurred' })
    expect(fitSwing(s.info, marks, 1.75).sure.find((k) => k.t === 0)!.sure).toMatchObject({ hitArm: false, racquet: false })
  })

  it('any other joint far apart is kept twice, and blurred', () => {
    const { marks } = combine({ ...input, track: altered((px) => (px[LM.elbowL] = [px[LM.elbowL][0] - 200, px[LM.elbowL][1]])) })
    for (const pass of marks.passes) {
      expect(at(pass, 'elbowL').seen).toBe('blurred')
      expect(at(pass, 'elbowL').x).toBeDefined()
    }
  })

  it('a joint the tracker hardly sees is blurred, and it never has a racquet', () => {
    const f = structuredClone(track.frames[contact])
    f.visibility[LM.kneeL] = 0.4
    const marks = trackerMarks(f, crop)
    expect(marks.joints.kneeL.seen).toBe('blurred')
    expect(marks.joints.racquetHead.seen).toBe('hidden')
  })

  it('does not change what Claude gave', () => {
    const before = structuredClone(claude)
    combine({ ...input, track: altered((px) => (px[LM.wristR] = [0, 0])) })
    expect(claude).toEqual(before)
  })
})

describe('a tracker that is guessing', () => {
  it('gives way where Claude saw the joint elsewhere', () => {
    const t = structuredClone(track)
    const f = t.frames.find((x) => x.frame === contact)!
    f.px[LM.ankleL] = [f.px[LM.ankleL][0] + 200, f.px[LM.ankleL][1]]
    f.visibility[LM.ankleL] = 0.2
    const { marks } = combine({ ...input, track: t })
    expect(at(marks.passes[0], 'ankleL').seen).toBe('hidden')
    expect(at(marks.passes[1], 'ankleL').seen).toBe('blurred')
  })
})

describe('feet that stand', () => {
  const still = () => trackOf(Array(30).fill([0.3, 0]))
  it('makes one plant of a still ankle, and none while it moves', () => {
    const t = still()
    for (const f of t.frames) if (f.frame > 12) f.px[LM.ankleL] = [f.px[LM.ankleL][0] + 60 * (f.frame - 12), f.px[LM.ankleL][1]]
    expect(plantsFrom(t, [2, 10, 16, 22], 10, 30).filter((p) => p.foot === 'L')).toEqual([{ foot: 'L', from: 0, to: 12 }])
  })
  it('sees past two frames where the tracker slips off the ankle', () => {
    const t = still()
    for (const n of [14, 15]) t.frames[n].px[LM.ankleL] = [900, 300]
    expect(plantsFrom(t, [10], 10, 30).filter((p) => p.foot === 'L')).toEqual([{ foot: 'L', from: 0, to: 29 }])
  })
  it('three still frames are not a stance, but contact always gets a spot', () => {
    const t = trackOf(Array(12).fill([0.3, 0]))
    for (const f of t.frames) f.px[LM.ankleR] = [500 + 60 * Math.floor(f.frame / 3), 700]
    expect(plantsFrom(t, [2, 5, 9], 5, 30).filter((p) => p.foot === 'R')).toEqual([{ foot: 'R', from: 5, to: 5 }])
  })
})
