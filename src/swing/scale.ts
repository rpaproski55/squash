import { BODY } from '../anim/figure/body'
import type { Arm, FigurePose, Leg, Vec3 } from '../anim/types'
import { V } from '../anim/vec'

/** Scale a placed figure about its anchor on the floor. The racquet keeps its real length. */
export function scalePose(f: FigurePose, anchor: { x: number; y: number }, s: number): FigurePose {
  const p = (q: Vec3): Vec3 => [anchor.x + (q[0] - anchor.x) * s, anchor.y + (q[1] - anchor.y) * s, q[2] * s]
  const leg = (l: Leg): Leg => ({ hip: p(l.hip), knee: p(l.knee), ankle: p(l.ankle), heel: p(l.heel), toe: p(l.toe), stretch: l.stretch })
  const arm = (a: Arm): Arm => ({ shoulder: p(a.shoulder), elbow: p(a.elbow), hand: p(a.hand), stretch: a.stretch })
  const r = f.racquet
  const hand = p(r.hand)
  return {
    pelvis: p(f.pelvis), chest: p(f.chest), head: p(f.head),
    shoulderL: p(f.shoulderL), shoulderR: p(f.shoulderR), hipL: p(f.hipL), hipR: p(f.hipR),
    legL: leg(f.legL), legR: leg(f.legR), armL: arm(f.armL), armR: arm(f.armR),
    racquet: {
      hand, dir: r.dir, face: r.face,
      head: V.add(hand, V.mul(r.dir, BODY.racquetReach)),
      butt: V.sub(hand, V.mul(r.dir, 0.07)),
    },
  }
}
