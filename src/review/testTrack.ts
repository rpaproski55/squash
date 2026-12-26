/** Made-up tracks and detections for the tests. Nothing here is real data. */
import { makeProjector } from '../anim/camera'
import type { Vec2 } from '../anim/types'
import { jointOf, placeSwing } from '../swing/fit'
import type { Synthetic } from '../swing/synthetic'
import type { Joint } from '../swing/types'
import { TRACK, type Track, type TrackedFrame } from './tracker'

/** Someone upright whose shoulder-to-hip length is `torso`, centred on the middle of it. */
export function person(centre: Vec2, torso: number, wrist: Vec2 = [0.3, 0]): Vec2[] {
  const px = Array.from({ length: 33 }, (): Vec2 => [centre[0], centre[1]])
  const put = (n: number, x: number, y: number) => (px[n] = [centre[0] + x * torso, centre[1] + y * torso])
  for (const [l, x, y] of [[7, 0.1, -1], [11, 0.3, -0.5], [13, 0.4, 0], [15, 0.4, 0.4], [23, 0.2, 0.5], [25, 0.2, 1.3], [27, 0.2, 2.1], [31, 0.25, 2.2]]) {
    put(l, -x, y)
    put(l + 1, x, y)
  }
  const body = TRACK.bodyPerTorso * torso
  px[16] = [centre[0] + wrist[0] * body, centre[1] + 0.5 * torso + wrist[1] * body]
  return px
}

export const frameOf = (frame: number, px: Vec2[], visibility = 1): TrackedFrame => ({ frame, px, visibility: px.map(() => visibility) })

/** A still body whose hitting wrist follows `wrist`, body heights from the hips. */
export function trackOf(wrist: Vec2[], torso = 100, first = 0): Track {
  return { frames: wrist.map((w, i) => frameOf(first + i, person([500, 500], torso, w))), bodyPx: TRACK.bodyPerTorso * torso }
}

/**
 * A forehand at any frame rate: back, a pause, forward through contact, and a
 * slow finish. With a loop, the hand drops fast in place of the pause.
 */
export function forehandWrist(fps: number, contact: number, frames: number, loop = false): Vec2[] {
  const velocity = (t: number): Vec2 => {
    if (t < -0.33) return [0.3, 0] // taking the racquet back
    if (t < -0.13) return loop ? [0, 3] : [0.05, 0]
    if (t < 0) return [3.5, 0]
    if (t < 0.13) return [2.8, 0]
    return [0.4, 0]
  }
  let p: Vec2 = [0, 0]
  return Array.from({ length: frames }, (_, i): Vec2 => {
    const at = p
    const [x, y] = velocity((i - contact) / fps + 1e-6)
    p = [p[0] + x / fps, p[1] + y / fps]
    return at
  })
}

const FROM: [number, Joint][] = [
  [11, 'shoulderL'], [12, 'shoulderR'], [13, 'elbowL'], [14, 'elbowR'], [15, 'handL'], [16, 'handR'], [23, 'hipL'], [24, 'hipR'],
  [25, 'kneeL'], [26, 'kneeR'], [27, 'ankleL'], [28, 'ankleR'], [31, 'toeL'], [32, 'toeR'], [7, 'head'], [8, 'head'],
]

/** What a perfect tracker would give for a made-up swing, on every frame. */
export function trackFromSynthetic(s: Synthetic, from = 0, to = s.info.frameTimes.length - 1): Track {
  const P = makeProjector(s.camera, s.info.width, s.info.height)
  const contact = s.marks.events.contact.frame
  const frames: TrackedFrame[] = []
  for (let f = from; f <= to; f++) {
    const pose = placeSwing(s.truth, s.info.frameTimes[f] - s.info.frameTimes[contact])
    const px = Array.from({ length: 33 }, (): Vec2 => [0, 0])
    for (const [n, j] of FROM) {
      const q = P.project(jointOf(pose, j))
      px[n] = [q.x, q.y]
    }
    frames.push(frameOf(f, px))
  }
  const c = P.project(placeSwing(s.truth, 0).pelvis)
  return { frames, bodyPx: 1.75 * c.scale }
}
