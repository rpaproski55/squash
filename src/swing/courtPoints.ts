/**
 * Named points on the court for camera calibration. Always the centre of a
 * painted line, which is what COURT measures to in the renderer.
 */
import { COURT } from '../anim/court'
import type { Vec3 } from '../anim/types'

const W = COURT.width
const L = COURT.length
const S = COURT.shortLine
const B = COURT.boxSize

export const COURT_POINTS: Record<string, Vec3> = {
  'front-left-floor': [0, 0, 0],
  'front-right-floor': [W, 0, 0],
  'tin-left': [0, 0, COURT.tin],
  'tin-right': [W, 0, COURT.tin],
  'service-left': [0, 0, COURT.serviceLine],
  'service-right': [W, 0, COURT.serviceLine],
  'short-left': [0, S, 0],
  'short-right': [W, S, 0],
  T: [W / 2, S, 0],
  'boxL-front': [B, S, 0],
  'boxL-back': [B, S + B, 0],
  'boxL-back-wall': [0, S + B, 0],
  'boxR-front': [W - B, S, 0],
  'boxR-back': [W - B, S + B, 0],
  'boxR-back-wall': [W, S + B, 0],
  'back-left-floor': [0, L, 0],
  'back-right-floor': [W, L, 0],
  'back-left-out': [0, L, COURT.backOut],
  'back-right-out': [W, L, COURT.backOut],
}
