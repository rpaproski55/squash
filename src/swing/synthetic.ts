/**
 * Made-up swings for tests and the end-to-end check: a known swing, seen
 * through a known camera, marked with seeded error. Nothing here is real data.
 */
import { makeProjector } from '../anim/camera'
import { FOREHAND_DRIVE } from '../anim/figure/clips/forehandDrive'
import type { Camera, FigureClip, FigureTracks, Track, Vec2, Vec3 } from '../anim/types'
import { cameraFrom } from './calibrate'
import { COURT_POINTS } from './courtPoints'
import { jointOf, MANNEQUIN_HEIGHT, placeSwing } from './fit'
import { pickFrames } from './plan'
import { STOCK_TIMES } from './stock'
import { JOINTS, KEY_POSITIONS, type Angle, type ClipInfo, type CourtMark, type Crop, type Events, type FrameMarks, type Joint, type Mark, type Marks, type Plant } from './types'

export const TRUE_CAMERAS: Record<Angle, Camera> = {
  behind: cameraFrom([3.3, 12.4, 1.45, -1, -6, 1, 56]),
  'behind-right': cameraFrom([5.6, 12.2, 1.7, -9, -8, -1, 58]),
  side: cameraFrom([0.15, 7.0, 0.75, 91, -3, 0.5, 72]),
}

export function random(seed: number) {
  // spread small seeds over the whole state: xorshift starts badly from a small number
  let s = Math.imul((seed >>> 0) + 0x9e3779b9, 0x85ebca6b) >>> 0 || 1
  const next = () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
  const gauss = () => Math.sqrt(-2 * Math.log(next() + 1e-12)) * Math.cos(2 * Math.PI * next())
  return { next, gauss }
}

export interface Alter { chestYaw?: number; hipYaw?: number; lean?: number; pelvisHeight?: number; hand?: Vec3; feet?: Vec2; amount?: number }

/** The stock forehand with constant changes to some channels, random unless given. */
export function alteredStock(seed: number, alter: Alter = {}): FigureClip {
  const r = random(seed)
  const amount = alter.amount ?? 1
  const pick = (given: number | undefined, spread: number) => given ?? r.gauss() * spread * amount
  const d = {
    chestYaw: pick(alter.chestYaw, 12), hipYaw: pick(alter.hipYaw, 10), lean: pick(alter.lean, 6), pelvisHeight: pick(alter.pelvisHeight, 0.04),
    hand: alter.hand ?? ([pick(undefined, 0.07), pick(undefined, 0.07), pick(undefined, 0.07)] as Vec3),
    feet: alter.feet ?? ([pick(undefined, 0.1), pick(undefined, 0.1)] as Vec2),
  }
  const T = FOREHAND_DRIVE.tracks
  const add = (t: Track<number>, v: number): Track<number> => t.map(([k, x]) => [k, x + v])
  const addv = <V extends number[]>(t: Track<V>, v: number[]): Track<V> => t.map(([k, x]) => [k, x.map((n, i) => n + v[i]) as V])
  const tracks: FigureTracks = {
    ...T,
    chestYaw: add(T.chestYaw, d.chestYaw),
    hipYaw: add(T.hipYaw, d.hipYaw),
    lean: add(T.lean, d.lean),
    pelvisHeight: add(T.pelvisHeight, d.pelvisHeight),
    handR: addv(T.handR, d.hand),
    footL: addv(T.footL, d.feet),
  }
  return { ...FOREHAND_DRIVE, id: 'synthetic', tracks }
}

export interface Synthetic {
  info: ClipInfo
  marks: Marks
  truth: { figure: FigureClip; anchor: { x: number; y: number }; scale: number }
  camera: Camera
}

export interface SyntheticOptions {
  angle: Angle
  seed?: number
  figure?: FigureClip
  height?: number
  noiseCm?: number
  hidden?: number
  courtNoisePx?: number
  fps?: number
}

/** The frame contact falls on. The clip is 6 s long with contact at 3 s. */
export const contactFrame = (fps: number) => Math.round(3 * fps)

export function synthetic(o: SyntheticOptions): Synthetic {
  const { angle, seed = 1, height = 1.75, noiseCm = 6, hidden = 0.12, courtNoisePx = 2, fps = 60 } = o
  const r = random(seed * 7919 + 1)
  const w = 1920
  const h = 1080
  const camera = TRUE_CAMERAS[angle]
  const P = makeProjector(camera, w, h)
  const figure = o.figure ?? alteredStock(seed)
  const truth = { figure, anchor: { x: 5.1, y: 6.3 }, scale: height / MANNEQUIN_HEIGHT }
  const count = 6 * fps + 1
  const frameTimes = Array.from({ length: count }, (_, i) => i / fps)
  const contact = contactFrame(fps)
  const frameAt = (t: number) => Math.max(0, Math.min(count - 1, contact + Math.round(t * fps)))
  const events = Object.fromEntries(KEY_POSITIONS.map((k) => [k, { frame: frameAt(STOCK_TIMES[k]), seen: 'seen' }])) as Events
  // the stock follow-through and recovery are closer than a frame at low rates
  if (events.recovery.frame <= events.follow.frame) events.recovery.frame = events.follow.frame + 1
  const court: CourtMark[] = Object.entries(COURT_POINTS).flatMap(([point, p]) => {
    const q = P.project(p)
    if (q.depth < 0.5 || q.x < 0 || q.x > w || q.y < 0 || q.y > h) return []
    return [{ point, x: q.x + r.gauss() * courtNoisePx, y: q.y + r.gauss() * courtNoisePx }]
  })
  const plants: Plant[] = (['L', 'R'] as const).flatMap((foot) => {
    const track = foot === 'L' ? figure.tracks.footL : figure.tracks.footR
    return track.slice(1).flatMap((key, i) => {
      const [t0, a] = track[i]
      const [t1, b] = key
      return a[0] === b[0] && a[1] === b[1] && t1 > -2.5 && t0 < 2 ? [{ foot, from: frameAt(t0), to: frameAt(t1) }] : []
    })
  })
  const frames = pickFrames(events, frameTimes)
  // a plant is only ever read off marked frames
  const marked = plants.filter((p) => frames.some((f) => f >= p.from && f <= p.to))
  const size = 900
  const crops: Crop[] = []
  const hiddenOn = new Map<string, boolean>()
  const passes: [FrameMarks[], FrameMarks[]] = [[], []]
  for (const frame of frames) {
    const f = placeSwing(truth, frameTimes[frame] - frameTimes[contact])
    const c = P.project(f.pelvis)
    const crop = { frame, x: Math.round(c.x - size / 2), y: Math.round(c.y - size / 2), size }
    crops.push(crop)
    for (const pass of passes) {
      const joints = {} as Record<Joint, Mark>
      for (const j of JOINTS) {
        const key = `${frame}:${j}`
        if (!hiddenOn.has(key)) hiddenOn.set(key, r.next() < hidden)
        if (hiddenOn.get(key)) {
          joints[j] = { seen: 'hidden' }
          continue
        }
        const q = P.project(jointOf(f, j))
        const sigma = ((noiseCm / 100) * q.scale) / Math.SQRT2 // noiseCm is the typical distance off
        joints[j] = {
          x: ((q.x + r.gauss() * sigma - crop.x) / size) * 1000,
          y: ((q.y + r.gauss() * sigma - crop.y) / size) * 1000,
          seen: 'seen',
        }
      }
      pass.push({ frame, joints })
    }
  }
  const info: ClipInfo = { id: angle === 'behind' ? 'c1' : angle === 'behind-right' ? 'c2' : 'c3', angle, width: w, height: h, fps, frameTimes, duration: 6 }
  return { info, camera, truth, marks: { clip: info.id, round: 'first', court, events, plants: marked, crops, passes } }
}
