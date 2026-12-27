import type { Projector } from '../anim/camera'
import type { Vec2, Vec3 } from '../anim/types'
import { V } from '../anim/vec'

/** Where the line of sight through a pixel meets the plane z = height. Null if it does not. */
export function castToPlane(P: Projector, px: Vec2, w: number, h: number, height: number): Vec2 | null {
  // toCam is a rotation about the camera, so its rows are the camera axes
  const o = P.cam.pos
  const axis = [0, 1, 2].map((i) => P.toCam(V.add(o, [i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0])))
  const c: Vec3 = [(px[0] - w / 2) / P.focal, (h / 2 - px[1]) / P.focal, 1]
  const d: Vec3 = [V.dot(axis[0], c), V.dot(axis[1], c), V.dot(axis[2], c)]
  if (Math.abs(d[2]) < 1e-6) return null
  const t = (height - o[2]) / d[2]
  return t > 0 ? [o[0] + d[0] * t, o[1] + d[1] * t] : null
}
