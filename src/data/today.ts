import { getSwingPoint } from '../content/swingPoints'
import type { CoachPoint } from '../review/reader'
import type { DrillResult, SwingReview } from './db'
import { FOCUS_RULES, type FocusItem } from './focus'

/** The one thing Today asks for: a point from the last swing review, or a drill. */
export type TodayPick =
  | { from: 'swing'; review: SwingReview; point: CoachPoint }
  | { from: 'drill'; item: FocusItem }

/** The review's main point, unless the player said it was wrong. */
export const mainPoint = (review: SwingReview) => review.coaching?.points.find((p) => review.ratings[p.id] !== 'wrong')

/**
 * What the last swing review said comes first, until its drill has been
 * practised since or the review is too old. Then the drill focus list decides.
 */
export function todayPick({ swings, items, results, now }: { swings: SwingReview[]; items: FocusItem[]; results: DrillResult[]; now: number }): TodayPick {
  const review = swings.reduce<SwingReview | undefined>((a, b) => (a && a.at >= b.at ? a : b), undefined)
  const point = review && mainPoint(review)
  if (review && point && now - review.at <= FOCUS_RULES.staleDays * 24 * 60 * 60 * 1000) {
    const { drillId } = getSwingPoint(point.id)
    if (!results.some((r) => r.drillId === drillId && r.at > review.at)) return { from: 'swing', review, point }
  }
  return { from: 'drill', item: items[0] }
}
