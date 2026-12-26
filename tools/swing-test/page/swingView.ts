/** Cameras and poses for the page. */
import type { Camera, FigurePose, Vec3 } from '../../../src/anim/types'
import { placeSwing } from '../../../src/swing/fit'
import { retimeStock } from '../../../src/swing/stock'
import type { SwingDoc } from '../../../src/swing/types'

export const VIEWS = ['Clip angle', 'Side', 'Behind', 'Front'] as const
export type View = (typeof VIEWS)[number]

export function cameraFor(swing: SwingDoc, view: View): Camera {
  if (view === 'Clip angle') return swing.camera
  const [x, y] = placeSwing(swing, 0).pelvis
  const pos: Vec3 = view === 'Side' ? [x - 6, y, 1.5] : view === 'Behind' ? [x, y + 6, 1.5] : [x, y - 6, 1.5]
  return { pos, target: [x, y, 0.95], fov: 30 }
}

/** The retimed stock swing, the same size, with its pelvis where the owner's is at contact. */
export function stockPose(swing: SwingDoc): (t: number) => FigurePose {
  const fps = (swing.frameTimes.length - 1) / swing.frameTimes[swing.frameTimes.length - 1]
  const figure = retimeStock(swing.events, 1 / fps)
  const zero = placeSwing({ figure, anchor: { x: 0, y: 0 }, scale: swing.scale }, 0).pelvis
  const own = placeSwing(swing, 0).pelvis
  const anchor = { x: own[0] - zero[0], y: own[1] - zero[1] }
  return (t) => placeSwing({ figure, anchor, scale: swing.scale }, t)
}
