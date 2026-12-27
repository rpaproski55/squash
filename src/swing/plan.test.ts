import { describe, expect, it } from 'vitest'
import { MAX_FRAMES, pickFrames, shuffled, windowFrames } from './plan'
import { KEY_POSITIONS, type Events } from './types'

function clip(fps: number, offsets: number[], seconds = 8) {
  const frameTimes = Array.from({ length: Math.round(seconds * fps) }, (_, i) => i / fps)
  const contact = Math.round(4 * fps)
  const events = Object.fromEntries(KEY_POSITIONS.map((k, i) => [k, { frame: contact + Math.round(offsets[i] * fps), seen: 'seen' }])) as Events
  return { frameTimes, contact, events }
}

describe.each([24, 30, 60, 120])('frames to mark at %i fps', (fps) => {
  const { frameTimes, contact, events } = clip(fps, [-1.2, -0.35, 0, 0.4, 0.7])
  const frames = pickFrames(events, frameTimes)

  it('has the five positions and every frame within 2 of contact, at most 26 frames', () => {
    for (const k of KEY_POSITIONS) expect(frames).toContain(events[k].frame)
    for (let d = -2; d <= 2; d++) expect(frames).toContain(contact + d)
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES)
    expect(frames).toEqual([...new Set(frames)].sort((a, b) => a - b))
  })

  it('keeps the swing at most 0.1 s apart and covers the window', () => {
    const [a, b] = windowFrames(contact, frameTimes)
    expect(frames[0]).toBe(a)
    expect(frames[frames.length - 1]).toBe(b)
    for (let i = 1; i < frames.length; i++) {
      const gap = frameTimes[frames[i]] - frameTimes[frames[i - 1]]
      const inSwing = frames[i - 1] >= events.backswing.frame && frames[i] <= events.follow.frame
      // the rest is 0.25 s, widened only as far as the cap needs
      expect(gap).toBeLessThanOrEqual(inSwing ? 0.1 + 1e-6 : 0.4)
    }
  })
})

describe('plan', () => {
  it('uses 0.25 s spacing when the window is short enough', () => {
    const { frameTimes, events } = clip(30, [-0.8, -0.3, 0, 0.35, 0.5], 4.75)
    const frames = pickFrames(events, frameTimes)
    for (let i = 1; i < frames.length; i++) expect(frameTimes[frames[i]] - frameTimes[frames[i - 1]]).toBeLessThanOrEqual(0.25 + 1e-6)
  })

  it('keeps to a shorter window, without the positions outside it', () => {
    const { frameTimes, events } = clip(30, [-0.8, -0.3, 0, 0.35, 0.9], 4.75)
    const window = { before: 0.6, after: 0.5 }
    const frames = pickFrames(events, frameTimes, window)
    const [a, b] = windowFrames(events.contact.frame, frameTimes, window)
    expect([frames[0], frames[frames.length - 1]]).toEqual([a, b])
    expect(frames).not.toContain(events.ready.frame)
    expect(frames).toContain(events.follow.frame)
  })

  it('shuffles the second pass without losing a frame', () => {
    const items = Array.from({ length: 20 }, (_, i) => i)
    const out = shuffled(items, 7)
    expect(out).not.toEqual(items)
    expect([...out].sort((a, b) => a - b)).toEqual(items)
  })
})
