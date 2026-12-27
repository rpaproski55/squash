/** What the pipeline asks of Claude. The installed app would need only another one of these. */
import type { PointId } from '../content/swingPoints'
import type { CourtMark, Events, FrameMarks, KeyPosition } from '../swing/types'
import type { Region } from './images'
import type { Metrics } from './metrics'

export type Confidence = 'high' | 'medium' | 'low'
export interface CoachPoint { id: PointId; title: string; reason: string; moment: KeyPosition; frame: number; confidence: Confidence }
export interface Coaching {
  /** 0 to 3, most important first. */
  points: CoachPoint[]
  previous?: { id: PointId; verdict: 'better' | 'same' | 'cannot-tell'; frame: number }
  /** Looked for, clearly not present. */
  notSeen: PointId[]
  cannotTell: PointId[]
}

export interface CourtCtx { regions: Region[]; width: number; height: number; /** Points that were left out, and why, are added here. */ dropped?: string[] }
export interface MomentCtx { frames: number[]; tapped: number; fps: number }
export interface JointCtx { frames: number[] }
export interface CoachCtx {
  frames: { frame: number; label: string }[]
  metrics: Metrics
  /** Parts that could not be made out at each moment, in words. */
  unsure: string[]
  previous?: PointId
}

export interface Reader {
  /** Most images one call may carry. */
  maxImages: number
  court(images: Blob[], ctx: CourtCtx): Promise<CourtMark[]>
  moments(sheets: Blob[], ctx: MomentCtx): Promise<{ shot: 'forehand-drive' | 'other'; events: Events }>
  joints(crops: Blob[], ctx: JointCtx): Promise<FrameMarks[]>
  coach(crops: Blob[], ctx: CoachCtx): Promise<Coaching>
}
