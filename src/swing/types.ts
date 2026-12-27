/**
 * Data for the standalone swing test (handoffs/swing-review/design.md).
 * Times are real seconds from contact (contact = 0), unlike the slowed scene
 * time of the stock clips. L and R are the player's own left and right.
 */
import type { Camera, FigureClip, Vec2 } from '../anim/types'

export type { Camera, FigureClip, Vec2 }

export type Angle = 'behind' | 'behind-right' | 'side'
/** The swing test used c1 to c3; the app gives every review its own. */
export type ClipId = string
export type Round = 'first' | 'fix'
export const KEY_POSITIONS = ['ready', 'backswing', 'contact', 'follow', 'recovery'] as const
export type KeyPosition = (typeof KEY_POSITIONS)[number]
export const JOINTS = [
  'head', 'shoulderL', 'shoulderR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR',
  'toeL', 'toeR', 'elbowL', 'handL', 'elbowR', 'handR', 'racquetHead',
] as const
export type Joint = (typeof JOINTS)[number]
export type Seen = 'seen' | 'blurred' | 'hidden'

/** One joint, 0..1000 in the crop. Hidden joints have no position. */
export interface Mark { x?: number; y?: number; seen: Seen }
export interface FrameMarks { frame: number; joints: Record<Joint, Mark> }
export interface Crop { frame: number; x: number; y: number; size: number } // full-frame pixels, square

export interface ClipInfo {
  id: ClipId
  angle: Angle
  width: number
  height: number
  fps: number
  /** Presentation time of every frame, seconds, first frame = 0. */
  frameTimes: number[]
  duration: number
  /** Browser time minus ffmpeg time, from the tapped frame. */
  offset?: number
}
export interface CourtMark { point: string; x: number; y: number } // full-frame pixels
/** A foot stays on one spot between two frames, inclusive. */
export interface Plant { foot: 'L' | 'R'; from: number; to: number }

export type Events = Record<KeyPosition, { frame: number; seen: Seen }>

export interface Marks {
  clip: string
  round: Round
  court: CourtMark[]
  events: Events
  plants: Plant[]
  crops: Crop[]
  passes: [FrameMarks[], FrameMarks[]]
  /** Joints only one pass can see. They may be sure without a second look. */
  singleSource?: Joint[]
}

export const PARTS = ['head', 'torso', 'legs', 'offArm', 'hitArm', 'racquet'] as const
export type Part = (typeof PARTS)[number]
export interface SureKey {
  t: number
  sure: Record<Part, boolean>
  /** Whether each foot stays on one spot here. A moving foot's depth is not measured. Absent on older swings. */
  planted?: { L: boolean; R: boolean }
}

export interface Swing {
  clip: string
  round: Round
  angle: Angle
  figure: FigureClip
  anchor: { x: number; y: number }
  /** Player height / mannequin height. */
  scale: number
  camera: Camera
  /** Video time of contact, seconds. */
  contactTime: number
  events: Record<KeyPosition, { frame: number; t: number; sure: boolean }>
  sure: SureKey[]
  quality: { /** Null: the court could not be read, and the camera is a guess. */ courtErrorPx: number | null; /** Null: the passes gave nothing to compare. */
    passDiffCm: number | null; fitErrorCm: number }
  frameTimes: number[]
  duration: number
  model: string
  frozenAt: string
}

/** The swing as the page reads it: plus the browser/ffmpeg time offset and the frame's width / height. */
export type SwingDoc = Swing & { offset: number; aspect: number; hash?: string }

export type MineAnswer = 'yes' | 'partly' | 'no'
/** Which of the two mannequins the owner picked as theirs. */
export type PickAnswer = 'own' | 'stock' | 'unsure'

export interface Judgement {
  clip: string
  round: Round
  /** The owner's frame for each position. First round only. */
  positions?: Partial<Record<KeyPosition, number>>
  pick?: PickAnswer
  isMine?: MineAnswer
  note?: string
  /** Parts tapped as clearly wrong, per position. A position present means it was checked. */
  wrong?: Partial<Record<KeyPosition, Part[]>>
}
