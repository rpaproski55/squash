/** What is drawn solid and what is drawn faded. The racquet face is never sure. */
import { PARTS, type Joint, type Part, type SureKey } from './types'

export const PASS_AGREE_CM = 6
export const FIT_AGREE_CM = 8

export const PART_JOINTS: Record<Part, Joint[]> = {
  head: ['head'],
  torso: ['shoulderL', 'shoulderR', 'hipL', 'hipR'],
  legs: ['kneeL', 'kneeR', 'ankleL', 'ankleR'],
  offArm: ['elbowL', 'handL'],
  hitArm: ['elbowR', 'handR'],
  racquet: ['handR', 'racquetHead'],
}

/** Everything known about one joint on one marked frame, as seen from the clip's camera. */
export interface JointCheck {
  /** Both passes say 'seen', or the only one that can. */
  seen: boolean
  passCm: number
  fitCm: number
  /** Only one pass can see this joint, so there is no second look to agree with. */
  singleSource?: boolean
}

export function partsSure(joint: (j: Joint) => JointCheck): Record<Part, boolean> {
  const ok = (j: Joint) => {
    const c = joint(j)
    return c.seen && (c.singleSource || c.passCm <= PASS_AGREE_CM) && c.fitCm <= FIT_AGREE_CM
  }
  return Object.fromEntries(PARTS.map((p) => [p, PART_JOINTS[p].every(ok)])) as Record<Part, boolean>
}

/** Parts not sure at time t: between marked frames a part is sure only if both sides are. */
export function unsureAt(keys: SureKey[], t: number): Set<Part> {
  if (!keys.length) return new Set(PARTS)
  let a = keys[0]
  let b = keys[keys.length - 1]
  for (const k of keys) if (k.t <= t + 1e-6) a = k
  for (let i = keys.length - 1; i >= 0; i--) if (keys[i].t >= t - 1e-6) b = keys[i]
  if (t < keys[0].t) b = keys[0]
  if (t > keys[keys.length - 1].t) a = keys[keys.length - 1]
  return new Set(PARTS.filter((p) => !(a.sure[p] && b.sure[p])))
}
