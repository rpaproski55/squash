/**
 * Where the phone was, from court points marked on one frame. Solved through
 * makeProjector, so the replay camera and the solver cannot disagree.
 */
import { makeProjector } from '../anim/camera'
import type { Camera, Vec2, Vec3 } from '../anim/types'
import { RAD, V } from '../anim/vec'
import { BODY } from '../anim/figure/body'
import { castToPlane } from './cast'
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

/** The player in one frame: both ankles, and how tall they look, pixels. */
export interface Standing { feet: Vec2[]; tall: number }

/**
 * Where a phone usually is: low, just behind the back wall, tilted up a little,
 * on the wide lens (the clips so far read 95 degrees). [usual, give or take],
 * in cameraFrom's order. Yaw is on top of turning towards the middle.
 */
const USUAL: [number, number][] = [[3.2, 2], [10.8, 0.8], [0.9, 0.5], [0, 10], [5, 7], [0, 2], [88, 12]]
const YAW = 3
const FOV = 6
/** A phone this far to the side is turned this much back towards the middle, degrees a metre. */
const TURN = 11
/** Tried from the middle and from both corners, on the wide lens and the usual one. */
const STARTS = [3.2, 0.6, 5.8].flatMap((x) => [[x, 92], [x, 62]])
/** Court points are read about this well, pixels in a frame 1920 wide. */
const POINT_PX = 12
/** Feet are seldom further apart than this, metres. */
const STRIDE = 1.1
/** How tall the player looks is known to about this share. */
const TALL = 0.15
/** Past this many times its usual error a point counts for little: one bad reading cannot steer the camera. */
const turned = (x: number) => (USUAL[0][0] - x) * TURN
const damped = (r: number) => Math.sign(r) * Math.sqrt(Math.log1p(r * r))

/**
 * A likely camera when the court could not be read well enough for a measured
 * one. It stands where phones usually do, then moves to suit whatever points
 * there are and to make the player their own height, on the court. Good enough
 * to show the body from the clip's angle, never to measure on the floor.
 */
export function guessCamera(court: CourtMark[], seen: Standing[], heightM: number, w: number, h: number): Camera {
  const unit = (POINT_PX * w) / 1920
  const inside = (p: number[]) => [clamp(p[0], -1, 7.4), clamp(p[1], 9.9, 16), clamp(p[2], 0.3, 4), clamp(p[3], -50, 50), clamp(p[4], -40, 20), p[5], clamp(p[6], 40, 110)]
  const residuals = (p: number[]) => {
    const P = makeProjector(cameraFrom(inside(p)), w, h)
    const out = p.map((v, i) => (v - USUAL[i][0] - (i === YAW ? turned(p[0]) : 0)) / USUAL[i][1])
    for (const c of court) {
      const q = P.project(COURT_POINTS[c.point])
      out.push(damped((q.x - c.x) / unit), damped((q.y - c.y) / unit))
    }
    const share = 2 / Math.sqrt(seen.length)
    for (const { feet, tall } of seen) {
      const [l, r] = feet.map((foot) => castToPlane(P, foot, w, h, BODY.ankle))
      // above the horizon: nowhere on the floor
      if (!l || !r) {
        out.push(20 * share, 0, 0, 0)
        continue
      }
      const [x, y] = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]
      const looks = P.project([x, y, heightM / 2]).scale * heightM
      out.push(
        (clamp(Math.log(looks / tall), -3, 3) / TALL) * share,
        (over(x, 0.2, 6.2) / 0.3) * share,
        (over(y, 0.5, 9.6) / 0.3) * share,
        (over(Math.hypot(l[0] - r[0], l[1] - r[1]), 0, STRIDE) / 0.15) * share,
      )
    }
    return out
  }
  const best = STARTS.map(([x, fov]) => solve(residuals, USUAL.map(([v], i) => (i === 0 ? x : i === YAW ? turned(x) : i === FOV ? fov : v)), 100)).reduce((a, b) => (b.cost < a.cost ? b : a))
  return cameraFrom(inside(best.p))
}
