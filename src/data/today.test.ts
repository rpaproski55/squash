import { describe, expect, it } from 'vitest'
import type { DrillResult, SwingReview } from './db'
import { focusList } from './focus'
import { todayPick } from './today'

const DAY = 24 * 60 * 60 * 1000
const now = 100 * DAY
const point = (id: string) => ({ id, title: id, reason: '', confidence: 'high', frame: 0 })
const swing = (daysAgo: number, over: object = {}) =>
  ({ id: `s${daysAgo}`, at: now - daysAgo * DAY, ratings: {}, coaching: { points: [point('prep-late'), point('base-high')], cannotTell: [] }, ...over }) as unknown as SwingReview
const score = (daysAgo: number): DrillResult => ({ drillId: 'drive-streak', side: 'forehand', score: 5, at: now - daysAgo * DAY })
const pick = (swings: SwingReview[], results: DrillResult[] = []) =>
  todayPick({ swings, results, now, items: focusList({ matches: [], results, level: null, now }) })

describe('todayPick', () => {
  it('is a drill when no swing has been reviewed', () => {
    expect(pick([])).toMatchObject({ from: 'drill', item: { area: { id: 'straight-drive' } } })
  })
  it("is the newest review's main point, whatever the order", () => {
    expect(pick([swing(5), swing(1), swing(3)])).toMatchObject({ from: 'swing', review: { id: 's1' }, point: { id: 'prep-late' } })
  })
  it('skips a point the player called wrong', () => {
    expect(pick([swing(1, { ratings: { 'prep-late': 'wrong' } })])).toMatchObject({ point: { id: 'base-high' } })
    expect(pick([swing(1, { ratings: { 'prep-late': 'wrong', 'base-high': 'wrong' } })]).from).toBe('drill')
  })
  it('goes back to the drill once it was practised after the review', () => {
    expect(pick([swing(2)], [score(3)]).from).toBe('swing')
    expect(pick([swing(2)], [score(1)]).from).toBe('drill')
  })
  it('lets an old review go', () => {
    expect(pick([swing(14)]).from).toBe('swing')
    expect(pick([swing(15)]).from).toBe('drill')
  })
  it('is a drill when the review had no points', () => {
    expect(pick([swing(1, { coaching: null })]).from).toBe('drill')
  })
})
