/**
 * Where the phone was, from court points marked on one frame. Solved through
 * makeProjector, so the replay camera and the solver cannot disagree.
 */
import { makeProjector } from '../anim/camera'
import type { Camera, Vec3 } from '../anim/types'
import { RAD, V } from '../anim/vec'
import { COURT_POINTS } from './courtPoints'
import { solve } from './lsq'
import type { Angle, CourtMark } from './types'

/** The camera gate: median error, scaled to a frame 1920 px wide. */
export const COURT_GATE_PX = 8
export const MIN_COURT_POINTS = 6
/** Points on the front wall alone fit a camera that is metres out, so some must be this far back, metres. */
export const DEEP_Y = 4
export const MIN_DEEP_POINTS = 2

/** A missing or non-numeric error fails too (JSON turns NaN into null, and null <= 8). */
export const passesCameraGate = (errorPx: unknown) => typeof errorPx === 'number' && errorPx <= COURT_GATE_PX

const START: Record<Angle, { pos: Vec3; yaw: number }> = {
  behind: { pos: [3.2, 12, 1.6], yaw: 0 },
  'behind-right': { pos: [5.8, 12, 1.6], yaw: 0 },
  side: { pos: [0.2, 7, 0.6], yaw: 90 },
}

/** Yaw 0 faces the front wall, 90 the right wall. Pitch up is positive. Degrees. */
export function cameraFrom(p: number[]): Camera {
  const [x, y, z, yaw, pitch, roll, fov] = p
  const cp = Math.cos(pitch * RAD)
  const f: Vec3 = [Math.sin(yaw * RAD) * cp, -Math.cos(yaw * RAD) * cp, Math.sin(pitch * RAD)]
  const level = V.norm(V.sub([0, 0, 1], V.mul(f, f[2])))
  const side = V.norm(V.cross(level, f))
  const up = V.add(V.mul(level, Math.cos(roll * RAD)), V.mul(side, Math.sin(roll * RAD)))
  const pos: Vec3 = [x, y, z]
  return { pos, target: V.add(pos, V.mul(f, 5)), fov, up }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const over = (v: number, lo: number, hi: number) => Math.max(0, lo - v) + Math.max(0, v - hi)

export const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y)
  const m = s.length >> 1
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0
}

export function calibrate(court: CourtMark[], angle: Angle, w: number, h: number): { camera: Camera; errorPx: number } {
  const unknown = court.filter((c) => !COURT_POINTS[c.point]).map((c) => c.point)
  if (unknown.length) throw new Error(`Unknown court points: ${unknown.join(', ')}`)
  if (court.length < MIN_COURT_POINTS) throw new Error(`Mark at least ${MIN_COURT_POINTS} court points (got ${court.length}).`)
  const names = court.map((c) => c.point)
  if (new Set(names).size < names.length) throw new Error('A court point is marked twice.')
  if (names.filter((n) => COURT_POINTS[n][1] >= DEEP_Y).length < MIN_DEEP_POINTS) {
    throw new Error(`Mark at least ${MIN_DEEP_POINTS} court points back from the front wall (short line, service boxes or back wall).`)
  }
  const unit = (4 * w) / 1920
  const bounded = (p: number[]) => [p[0], p[1], clamp(p[2], 0, 5), p[3], p[4], p[5], clamp(p[6], 25, 110)]
  const residuals = (p: number[]) => {
    const P = makeProjector(cameraFrom(bounded(p)), w, h)
    const out: number[] = []
    for (const c of court) {
      const q = P.project(COURT_POINTS[c.point])
      out.push((q.x - c.x) / unit, (q.y - c.y) / unit)
    }
    out.push(over(p[2], 0, 5) * 100, over(p[6], 25, 110) * 10)
    return out
  }
  const s = START[angle]
  const { p } = solve(residuals, [...s.pos, s.yaw, 0, 0, 60], 100)
  const camera = cameraFrom(bounded(p))
  const P = makeProjector(camera, w, h)
  const errors = court.map((c) => {
    const q = P.project(COURT_POINTS[c.point])
    // a point behind the camera is no fit at all
    return q.depth <= 0.05 ? 1e6 : (Math.hypot(q.x - c.x, q.y - c.y) * 1920) / w
  })
  return { camera, errorPx: median(errors) }
}
