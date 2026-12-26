import { describe, expect, it } from 'vitest'
import type { Events } from '../swing/types'
import { codeMoments, movePlayer, settle, toEvents, wristPath } from './moments'
import { forehandWrist, trackOf } from './testTrack'

const events = (frames: number[]): Events => {
  const [ready, backswing, contact, follow, recovery] = frames.map((frame) => ({ frame, seen: 'seen' as const }))
  return { ready, backswing, contact, follow, recovery }
}

describe.each([30, 60])('moments from the wrist at %i fps', (fps) => {
  const contact = 1.3 * fps
  const near = Math.round(fps / 30)

  it('finds the backswing and the follow-through', () => {
    const m = codeMoments(trackOf(forehandWrist(fps, contact, 3 * fps)), contact, fps)
    expect(Math.abs(m.backswing! - (contact - 0.13 * fps))).toBeLessThanOrEqual(near)
    expect(Math.abs(m.follow! - (contact + 0.13 * fps))).toBeLessThanOrEqual(near)
  })

  it('a loop that runs into contact is not a backswing', () => {
    // the hand never slows between the loop and the hit, so the swing starts before the loop
    const m = codeMoments(trackOf(forehandWrist(fps, contact, 3 * fps, true)), contact, fps)
    expect(Math.abs(m.backswing! - (contact - 0.33 * fps))).toBeLessThanOrEqual(near)
  })

  it('a hand that hardly moves gives nothing, so nothing is sure', () => {
    const m = codeMoments(trackOf(Array(3 * fps).fill([0.3, 0])), contact, fps)
    expect(m).toEqual({ backswing: null, follow: null })
    const s = settle(events([contact - 20, contact - 4, contact, contact + 4, contact + 20]), m, contact, new Set(), fps)
    expect(s.backswing).toMatchObject({ sure: false, by: 'claude' })
    expect(s.follow.sure).toBe(false)
  })
})

describe('settling', () => {
  const claude = events([20, 36, 40, 45, 60])
  it('is sure within a frame, and uses Claude’s', () => {
    const m = settle(claude, { backswing: 35, follow: 47 }, 40, new Set(), 30)
    expect(m.backswing).toEqual({ frame: 36, sure: true, by: 'agreed' })
    expect(m.follow).toEqual({ frame: 45, sure: false, by: 'claude' })
    expect([m.ready.sure, m.recovery.sure]).toEqual([false, false])
  })
  it('lets Claude move contact by three frames, no more', () => {
    expect(settle(claude, { backswing: null, follow: null }, 43, new Set(), 30).contact).toEqual({ frame: 40, sure: false, by: 'claude' })
    expect(settle(claude, { backswing: null, follow: null }, 44, new Set(), 30).contact).toEqual({ frame: 44, sure: false, by: 'player' })
  })
  it('is never sure of a frame the browser skipped', () => {
    expect(settle(claude, { backswing: 36, follow: 45 }, 40, new Set([36]), 30).backswing.sure).toBe(false)
  })
  it('keeps the player’s own move, and the order the fit needs', () => {
    const m = movePlayer(settle(claude, { backswing: 36, follow: 45 }, 40, new Set(), 30), 'backswing', 18)
    expect(m.backswing).toEqual({ frame: 18, sure: true, by: 'player' })
    expect(toEvents(m, 100)!.ready.frame).toBe(17)
    expect(toEvents(movePlayer(m, 'follow', 39), 100)).toBeNull()
  })
})

it('goes straight across frames where the player was lost', () => {
  const t = trackOf(Array.from({ length: 10 }, (_, i) => [i / 10, 0] as [number, number]))
  t.frames.splice(4, 2)
  const { first, at } = wristPath(t)
  expect(first).toBe(0)
  expect(at).toHaveLength(10)
  expect(at[4][0]).toBeCloseTo(0.4)
})
