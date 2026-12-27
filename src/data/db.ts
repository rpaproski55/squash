import Dexie, { type Table } from 'dexie'
import type { PointId } from '../content/swingPoints'
import type { LevelId, Side } from '../content/types'
import type { Metrics } from '../review/metrics'
import type { Moments } from '../review/moments'
import type { Coaching } from '../review/reader'
import type { ReviewResult } from '../review/run'
import type { MineAnswer, Swing } from '../swing/types'
import { send } from './cloud'

export interface DrillResult {
  id?: number
  drillId: string
  side: Side
  score: number
  /** Epoch milliseconds. */
  at: number
}

export type MatchResult = 'win' | 'loss'
export type OpponentStrength = 'weaker' | 'similar' | 'stronger'

/** One match. Only the result is required (docs/PRODUCT_BRIEF.md, section 10). */
export interface Match {
  id?: number
  /** Epoch milliseconds. */
  at: number
  result: MatchResult
  /** Games won and lost, e.g. [3, 1]. */
  games?: [number, number]
  opponent?: OpponentStrength
  /** Fixed loss reason ids (content/focus.ts). */
  reasons: string[]
  /** Free text for "Other". Counts toward the three reasons; never used for focus. */
  other?: string
}

export interface Setting {
  key: string
  value: unknown
}

export type PointRating = 'right' | 'partly' | 'wrong'

/** One reviewed swing. The video itself is never kept. */
export interface SwingReview {
  id: string
  /** Epoch milliseconds. */
  at: number
  /** Changes with every rating, so the newer copy wins. */
  updatedAt: number
  side: Side
  tapTime: number
  promptVersion: string
  /** The clip's length in seconds and width / height, to know it again. */
  clip: { duration: number; aspect: number }
  /** Video time of every frame reviewed. */
  frameTimes: number[]
  swing: Swing | null
  noReplay?: ReviewResult['noReplay']
  moments: Moments
  metrics: Metrics
  /** Null when it was not a forehand drive. */
  coaching: Coaching | null
  ratings: Partial<Record<PointId, PointRating>>
  isMine?: MineAnswer
}

class SquashDB extends Dexie {
  drillResults!: Table<DrillResult, number>
  settings!: Table<Setting, string>
  matches!: Table<Match, number>
  swings!: Table<SwingReview, string>

  constructor() {
    super('squash')
    this.version(1).stores({
      drillResults: '++id, drillId, [drillId+side], at',
      settings: 'key',
    })
    this.version(2).stores({ matches: '++id, at' })
    this.version(3).stores({ swings: 'id, at' })
  }
}

export const db = new SquashDB()

/** The same score has the same key on every device. */
export const scoreKey = (r: DrillResult) => `${r.at}-${r.drillId}-${r.side}`

export async function logDrillScores(drillId: string, scores: Partial<Record<Side, number>>, at = Date.now()) {
  const rows: DrillResult[] = Object.entries(scores)
    .filter(([, v]) => typeof v === 'number')
    .map(([side, score]) => ({ drillId, side: side as Side, score: score as number, at }))
  const keys = await db.drillResults.bulkAdd(rows, { allKeys: true })
  for (const row of rows) send('drillResults', scoreKey(row), row)
  return keys
}

export async function logMatch(match: Omit<Match, 'id'>) {
  return db.matches.add(match)
}

export async function deleteMatch(id: number) {
  await db.matches.delete(id)
}

export async function deleteResults(ids: number[]) {
  const rows = await db.drillResults.bulkGet(ids)
  await db.drillResults.bulkDelete(ids)
  for (const row of rows) if (row) send('drillResults', scoreKey(row), null)
}

export async function getPlayerLevel(): Promise<LevelId | null> {
  const row = await db.settings.get('level')
  return (row?.value as LevelId | undefined) ?? null
}

export async function setPlayerLevel(level: LevelId | null) {
  await saveSetting('level', level)
}

export async function saveSetting(key: string, value: unknown) {
  await db.settings.put({ key, value })
  send('settings', key, { key, value })
}

export async function saveSwing(review: SwingReview) {
  await db.swings.put(review)
  send('swings', review.id, review)
}

export async function rateSwing(id: string, change: { rating?: [PointId, PointRating]; isMine?: MineAnswer }) {
  const review = await db.swings.get(id)
  if (!review) return
  await saveSwing({
    ...review,
    updatedAt: Date.now(),
    ...(change.rating && { ratings: { ...review.ratings, [change.rating[0]]: change.rating[1] } }),
    ...(change.isMine && { isMine: change.isMine }),
  })
}
