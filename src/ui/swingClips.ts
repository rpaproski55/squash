/** The clips chosen since the page was opened. A video is never saved, so a reload forgets them. */
import type { CourtMark } from '../swing/types'

export interface Clip {
  file: File
  /** Read once for every swing of the clip: the phone does not move. */
  court?: CourtMark[]
}

const byReview = new Map<string, Clip>()
let last: Clip | null = null

export const lastClip = () => last
export const clipOf = (reviewId: string) => byReview.get(reviewId)
export function chose(file: File): Clip {
  last = { file }
  return last
}
export const link = (reviewId: string, clip: Clip) => void byReview.set(reviewId, clip)
