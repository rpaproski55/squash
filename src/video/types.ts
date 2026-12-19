import type { LevelId } from '../content/types'

export type Confidence = 'high' | 'medium' | 'low'
export type Rating = 'right' | 'partly' | 'wrong'
export type MomentsCheck = 'yes' | 'partly' | 'no'

/** A moment in the clip, in seconds from the start. */
export interface Moment { t: number; note: string }

export interface Finding {
  /** f1, f2, f3, in priority order. */
  id: string
  /** A FOCUS_AREAS id (src/content/focus.ts), or 'other' with the area named in the title. */
  areaId: string
  /** Short and plain, e.g. "Drives landing short". */
  title: string
  /** What was seen and why it matters, citing moments ("at 0:14 your drive landed in front of the service box"). */
  reason: string
  /** One to four moments that show it. */
  moments: Moment[]
  confidence: Confidence
}

export interface Analysis {
  schema: 1
  clipId: string
  clipSeconds: number
  view: 'behind' | 'side' | 'above' | 'other'
  kind: 'drill' | 'rally' | 'game' | 'unknown'
  /** How the player was identified, e.g. "player in the yellow shirt". */
  player: string
  level: LevelId | null
  /** findings: 1–3 findings. nothing-clear: 0 findings, nothing worth changing was visible. unusable: the clip cannot be judged (cannotSee says why). */
  verdict: 'findings' | 'nothing-clear' | 'unusable'
  findings: Finding[]
  /** What this camera angle or clip could not show (e.g. "racquet face at contact"). */
  cannotSee: string[]
  /** The owner's own guess, asked before the analysis (optional; guards against being anchored by the result). */
  ownerExpectation?: string
  model: string
  /** First 8 hex characters of sha256(coach-prompt.md + coach-notes.md). */
  promptVersion: string
  framesSeen: { sheets: number; zoom: number }
  minutesTaken: number
  createdAt: string
}

export interface FindingRating {
  findingId: string
  rating: Rating
  /** Do the cited moments show what the finding says? */
  momentsCheck: MomentsCheck
  note?: string
}

export interface RatedClip {
  analysis: Analysis
  ratings: FindingRating[]
  /** For nothing-clear and unusable verdicts: does the owner agree? */
  verdictAgree?: boolean
  /** The most important thing the owner thinks the analysis missed, if any. */
  missed?: string
  ratedAt: string
}
