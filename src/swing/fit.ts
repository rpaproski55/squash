/**
 * Marks to Swing: find the pose that lands on Claude's marks from the clip's
 * camera, and write it as an ordinary FigureClip. The swing is not corrected
 * to look better: a late or cramped swing stays late or cramped.
 */
import { makeProjector, type Projector } from '../anim/camera'
import { BODY } from '../anim/figure/body'
import { footAt, placeFigure, solveChannels, solveFigure, type Channels } from '../anim/figure/solve'
import { sampleArc, sampleTrack } from '../anim/tracks'
import type { FigureClip, FigurePose, FigureTracks, Track, Vec2, Vec3 } from '../anim/types'
import { V } from '../anim/vec'
import { calibrate, median } from './calibrate'
import { solve } from './lsq'
import { scalePose } from './scale'
import { retimeStock } from './stock'
import { partsSure } from './sure'
import { validate } from './validate'
import { JOINTS, KEY_POSITIONS, type ClipInfo, type Joint, type KeyPosition, type Marks, type Swing } from './types'

/** The mannequin's standing height, from BODY. */
export const MANNEQUIN_HEIGHT = 1.745
const SWEEPS = 4
const MAX_STEPS = 12
/** A joint mark is trusted to about this far, metres. */
const MARK_SIGMA = 0.06
/** Limits on lowering the pelvis so a foot can reach (mannequin metres), and the leg stretch that is an error. */
const MAX_DROP = 0.3
const PULL = 0.15
const MAX_PULLS = 300
const MIN_PELVIS = 0.4
const MAX_STRETCH = 1.15
/** How far the middle of the strings can look from the hand, cm. Nearer only when the racquet points at the camera. */
const RACQUET_CM = [45, 75] as const

/** Solved channels and the width of the prior on each. */
const SCALARS = ['pelvisHeight', 'hipYaw', 'chestYaw', 'lean', 'toeL', 'toeR'] as const
const VECTORS = ['handR', 'handL', 'racquetDir', 'racquetFace', 'elbowR'] as const
const WIDTHS: number[] = [
  0.15, 0.15, // pelvisOffset
  0.12, 35, 35, 15, 40, 40,
  ...[0.2, 0.2, 0.7, 0.7, 0.6].flatMap((w) => [w, w, w]),
]

type FreeChannels = Omit<Channels, 'footL' | 'footR'>
const pack = (c: FreeChannels): number[] => [...c.pelvisOffset, ...SCALARS.map((k) => c[k]), ...VECTORS.flatMap((k) => c[k])]
const unpack = (p: number[], footL: Vec3, footR: Vec3): Channels => ({
  footL,
  footR,
  pelvisOffset: [p[0], p[1]],
  pelvisHeight: p[2], hipYaw: p[3], chestYaw: p[4], lean: p[5], toeL: p[6], toeR: p[7],
  handR: [p[8], p[9], p[10]], handL: [p[11], p[12], p[13]],
  racquetDir: [p[14], p[15], p[16]], racquetFace: [p[17], p[18], p[19]], elbowR: [p[20], p[21], p[22]],
})

export function jointOf(f: FigurePose, j: Joint): Vec3 {
  switch (j) {
    case 'head': return f.head
    case 'shoulderL': return f.shoulderL
    case 'shoulderR': return f.shoulderR
    case 'hipL': return f.hipL
    case 'hipR': return f.hipR
    case 'kneeL': return f.legL.knee
    case 'kneeR': return f.legR.knee
    case 'ankleL': return f.legL.ankle
    case 'ankleR': return f.legR.ankle
    case 'toeL': return f.legL.toe
    case 'toeR': return f.legR.toe
    case 'elbowL': return f.armL.elbow
    case 'handL': return f.armL.hand
    case 'elbowR': return f.armR.elbow
    case 'handR': return f.armR.hand
    case 'racquetHead': return f.racquet.head
  }
}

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

interface Averaged { px: Vec2; weight: number; seen: boolean; passes?: [Vec2, Vec2] }

/** Step 1: average the two passes, in full-frame pixels. */
export function averageMarks(marks: Marks): Map<number, Partial<Record<Joint, Averaged>>> {
  const crops = new Map(marks.crops.map((c) => [c.frame, c]))
  const single = new Set(marks.singleSource)
  const out = new Map<number, Partial<Record<Joint, Averaged>>>()
  const byFrame = marks.passes.map((pass) => new Map(pass.map((m) => [m.frame, m])))
  const frames = [...new Set(marks.passes.flatMap((p) => p.map((m) => m.frame)))].sort((a, b) => a - b)
  for (const frame of frames) {
    const crop = crops.get(frame)
    if (!crop) throw new Error(`No crop recorded for frame ${frame}`)
    const joints: Partial<Record<Joint, Averaged>> = {}
    for (const j of JOINTS) {
      const both = byFrame.map((m) => m.get(frame)?.joints[j])
      const at = both.flatMap((m): { px: Vec2; seen: string }[] =>
        m && m.seen !== 'hidden' && m.x !== undefined && m.y !== undefined
          ? [{ px: [crop.x + (m.x / 1000) * crop.size, crop.y + (m.y / 1000) * crop.size], seen: m.seen }]
          : [])
      if (!at.length) continue
      const seen = (at.length === 2 || single.has(j)) && at.every((a) => a.seen === 'seen')
      joints[j] = {
        px: [at.reduce((s, a) => s + a.px[0], 0) / at.length, at.reduce((s, a) => s + a.px[1], 0) / at.length],
        weight: seen ? 1 : 0.4,
        seen,
        passes: at.length === 2 ? [at[0].px, at[1].px] : undefined,
      }
    }
    out.set(frame, joints)
  }
  return out
}

/**
 * `pullFeet`: nobody is there to correct a mark, so a foot the leg cannot reach
 * is brought in until it can. It then sits off its mark, which fades the legs.
 */
export function fitSwing(info: ClipInfo, marks: Marks, playerHeight: number, { pullFeet = false } = {}): Swing {
  validate(info, marks, playerHeight)
  const { width: w, height: h, frameTimes } = info
  const { camera, errorPx } = calibrate(marks.court, info.angle, w, h)
  const P = makeProjector(camera, w, h)
  const scale = playerHeight / MANNEQUIN_HEIGHT
  const obs = averageMarks(marks)
  // a second pass identical to the first is a copy, not a second look
  const compared = [...obs.values()].flatMap((joints) => Object.values(joints).flatMap((m) => (m.passes ? [m.passes] : [])))
  const copied = compared.length >= JOINTS.length && compared.every(([a, b]) => a[0] === b[0] && a[1] === b[1])
  if (copied) for (const joints of obs.values()) for (const m of Object.values(joints)) delete m.passes
  const frames = [...obs.keys()]
  if (frames.length < 5) throw new Error('At least five marked frames are needed.')
  const contact = marks.events.contact.frame
  if (!obs.has(contact)) throw new Error(`The contact frame ${contact} is not marked.`)
  const tOf = (f: number) => frameTimes[f] - frameTimes[contact]
  const times = frames.map(tOf)
  const contactIdx = frames.indexOf(contact)
  const events = Object.fromEntries(
    KEY_POSITIONS.map((k) => {
      const e = marks.events[k]
      return [k, { frame: e.frame, t: tOf(e.frame), sure: e.seen === 'seen' }]
    }),
  ) as Record<KeyPosition, { frame: number; t: number; sure: boolean }>

  // Step 3: feet first. Spots are on the floor in court space.
  const castAnkle = (px: Vec2) => castToPlane(P, px, w, h, BODY.ankle * scale)
  const footSpots = (foot: 'L' | 'R'): { t: number; spot: Vec2 }[] => {
    const j: Joint = foot === 'L' ? 'ankleL' : 'ankleR'
    const plants = marks.plants.filter((p) => p.foot === foot).sort((a, b) => a.from - b.from)
    const keys: { t: number; spot: Vec2 }[] = []
    const nearest = (t: number) => {
      const near = frames
        .filter((f) => obs.get(f)![j])
        .sort((a, b) => Math.abs(tOf(a) - t) - Math.abs(tOf(b) - t))
      for (const f of near) {
        const s = castAnkle(obs.get(f)![j]!.px)
        if (s) return s
      }
      throw new Error(`No ankle mark for the ${foot} foot.`)
    }
    for (const p of plants) {
      const inside = frames.filter((f) => f >= p.from && f <= p.to)
      const cast = (joint: Joint, height: number) =>
        inside
          .flatMap((f) => (obs.get(f)![joint] ? [castToPlane(P, obs.get(f)![joint]!.px, w, h, height)] : []))
          .filter((s): s is Vec2 => !!s)
      let spots = cast(j, BODY.ankle * scale)
      // ankle hidden for the whole plant: the toe is within a foot's length of the spot
      if (!spots.length) spots = cast(foot === 'L' ? 'toeL' : 'toeR', 0.03 * scale)
      if (!spots.length) continue
      const spot: Vec2 = [median(spots.map((s) => s[0])), median(spots.map((s) => s[1]))]
      for (const f of p.from === p.to ? [p.from] : [p.from, p.to]) keys.push({ t: tOf(f), spot })
    }
    const first = times[0]
    const last = times[times.length - 1]
    if (!keys.length || keys[0].t > first + 1e-6) keys.unshift({ t: first, spot: nearest(first) })
    if (keys[keys.length - 1].t < last - 1e-6) keys.push({ t: last, spot: nearest(last) })
    return keys.sort((a, b) => a.t - b.t).filter((k, i, a) => !i || k.t > a[i - 1].t + 1e-6)
  }
  const spots = { L: footSpots('L'), R: footSpots('R') }
  const spotAt = (keys: { t: number; spot: Vec2 }[], t: number) => sampleTrack<Vec2>(keys.map((k) => [k.t, k.spot]), t)
  const atContact = [spotAt(spots.L, 0), spotAt(spots.R, 0)]
  const front = atContact[0][1] <= atContact[1][1] ? atContact[0] : atContact[1] // nearer the front wall
  let anchor = { x: front[0] + 0.6, y: front[1] }
  const footTrack = (keys: { t: number; spot: Vec2 }[]): Track<Vec2> =>
    keys.map((k) => [k.t, [(k.spot[0] - anchor.x) / scale, (k.spot[1] - anchor.y) / scale]])
  const footL = footTrack(spots.L)
  const footR = footTrack(spots.R)

  // Step 4: the stock swing, retimed, fills what the marks do not show.
  const stock = retimeStock(events, 1 / info.fps)
  const priors = times.map((t) => {
    const T = stock.tracks
    const c: FreeChannels = {
      pelvisOffset: sampleTrack(T.pelvisOffset, t),
      pelvisHeight: sampleTrack(T.pelvisHeight, t),
      hipYaw: sampleTrack(T.hipYaw, t),
      chestYaw: sampleTrack(T.chestYaw, t),
      lean: sampleTrack(T.lean, t),
      toeL: sampleTrack(T.toeL, t),
      toeR: sampleTrack(T.toeR, t),
      handR: sampleTrack(T.handR, t),
      handL: sampleTrack(T.handL, t),
      racquetDir: sampleArc(T.racquetDir, t),
      racquetFace: sampleArc(T.racquetFace, t),
      elbowR: sampleArc(T.elbowR, t),
    }
    return pack(c)
  })

  // Step 5: solve every marked frame.
  const place = (ch: Channels) => scalePose(placeFigure(solveChannels(ch), anchor), anchor, scale)
  const poses = priors.map((p) => p.slice())
  const feet = times.map((t) => [footAt(footL, t), footAt(footR, t)] as const)
  for (let sweep = 0; sweep < SWEEPS; sweep++) {
    frames.forEach((frame, i) => {
      const seenJoints = JOINTS.flatMap((j) => (obs.get(frame)![j] ? [{ j, m: obs.get(frame)![j]! }] : []))
      // the neighbours' departure from the prior, at this frame's time
      let smooth: number[] | null = null
      if (sweep > 0) {
        const a = i > 0 ? i - 1 : i + 1
        const b = i < frames.length - 1 ? i + 1 : i - 1
        const k = a === b ? 0 : (times[i] - times[a]) / (times[b] - times[a])
        smooth = poses[a].map((v, c) => (v - priors[a][c]) * (1 - k) + (poses[b][c] - priors[b][c]) * k)
      }
      const residuals = (p: number[]) => {
        const f = place(unpack(p, feet[i][0], feet[i][1]))
        const out: number[] = []
        for (const { j, m } of seenJoints) {
          const q = P.project(jointOf(f, j))
          const sigma = MARK_SIGMA * q.scale
          out.push(((q.x - m.px[0]) / sigma) * m.weight, ((q.y - m.px[1]) / sigma) * m.weight)
        }
        for (let c = 0; c < p.length; c++) out.push((p[c] - priors[i][c]) / WIDTHS[c])
        if (smooth) for (let c = 0; c < p.length; c++) out.push((p[c] - priors[i][c] - smooth[c]) / (0.5 * WIDTHS[c]))
        // a limb cannot be longer than it is
        for (const limb of [f.legL, f.legR, f.armL, f.armR]) out.push(Math.max(0, limb.stretch - 0.99) * 100)
        return out
      }
      poses[i] = solve(residuals, poses[i], MAX_STEPS).p
    })
  }

  // Step 6: write the keys, then move the origin under the contact point.
  const vec = (p: number[], from: number): Vec3 => [p[from], p[from + 1], p[from + 2]]
  const scalar = (c: number): Track<number> => times.map((t, i) => [t, poses[i][c]])
  const vector = (from: number): Track<Vec3> => times.map((t, i) => [t, vec(poses[i], from)])
  const arc = (from: number): Track<Vec3> =>
    times.map((t, i) => (i === contactIdx ? [t, V.norm(vec(poses[i], from)), 'peak'] : [t, V.norm(vec(poses[i], from))]))
  const hit = place(unpack(poses[contactIdx], feet[contactIdx][0], feet[contactIdx][1])).racquet.head
  const du = (hit[0] - anchor.x) / scale
  const dv = (hit[1] - anchor.y) / scale
  anchor = { x: hit[0], y: hit[1] }
  const shift = (track: Track<Vec2>): Track<Vec2> => track.map(([t, p]) => [t, [p[0] - du, p[1] - dv]])
  const tracks: FigureTracks = {
    pelvisOffset: times.map((t, i) => [t, [poses[i][0], poses[i][1]]]),
    pelvisHeight: scalar(2),
    hipYaw: scalar(3),
    chestYaw: scalar(4),
    lean: scalar(5),
    footL: shift(footL),
    footR: shift(footR),
    toeL: scalar(6),
    toeR: scalar(7),
    handR: vector(8),
    handL: vector(11),
    racquetDir: arc(14),
    racquetFace: arc(17),
    elbowR: arc(20),
  }
  const figure: FigureClip = {
    id: `swing-${marks.clip}-${marks.round}`,
    stroke: 'forehand',
    stance: 'classic',
    contactHeight: hit[2],
    start: times[0],
    end: times[times.length - 1],
    tracks,
  }

  const heights = figure.tracks.pelvisHeight.map((k) => k[1])
  for (let tries = 0; ; tries++) {
    try {
      reachFeet(figure)
      break
    } catch (e) {
      if (!pullFeet || !(e instanceof OutOfReach) || tries >= MAX_PULLS) throw e
      figure.tracks.pelvisHeight.forEach((k, i) => (k[1] = heights[i]))
      pullIn(figure, e.t)
    }
  }

  // Step 7 and the quality numbers, all as seen from the clip's camera.
  const passDiffs: number[] = []
  const fitErrors: number[] = []
  const sure = frames.map((frame, i) => {
    const posed = placeSwing({ figure, anchor, scale }, times[i])
    const joints = obs.get(frame)!
    const check = (j: Joint) => {
      const m = joints[j]
      if (!m) return { seen: false, passCm: Infinity, fitCm: Infinity }
      const q = P.project(jointOf(posed, j))
      const cm = (a: Vec2, b: Vec2) => (Math.hypot(a[0] - b[0], a[1] - b[1]) / q.scale) * 100
      const fitCm = cm([q.x, q.y], m.px)
      if (!marks.singleSource?.includes(j)) return { seen: m.seen, passCm: m.passes ? cm(...m.passes) : Infinity, fitCm }
      let seen = m.seen
      if (j === 'racquetHead' && seen) {
        // nothing agrees with a lone mark, so it has to be a racquet's length from the hand
        const hand = P.project(jointOf(posed, 'handR'))
        const marked = joints.handR ? cm(joints.handR.px, m.px) : Infinity
        const drawn = cm([hand.x, hand.y], [q.x, q.y])
        seen = marked <= RACQUET_CM[1] && (marked >= RACQUET_CM[0] || drawn < RACQUET_CM[0])
      }
      return { seen, passCm: Infinity, fitCm, singleSource: true }
    }
    for (const j of JOINTS) {
      if (!joints[j]) continue
      const c = check(j)
      if (Number.isFinite(c.passCm)) passDiffs.push(c.passCm)
      fitErrors.push(c.fitCm)
    }
    const stands = (foot: 'L' | 'R') => marks.plants.some((p) => p.foot === foot && p.to > p.from && frame >= p.from && frame <= p.to)
    const planted = { L: stands('L'), R: stands('R') }
    const parts = partsSure(check)
    // a foot in the air is cast to the floor too far away: right from the clip's angle, wrong from others
    parts.legs &&= planted.L && planted.R
    return { t: times[i], sure: parts, planted }
  })

  return {
    clip: marks.clip,
    round: marks.round,
    angle: info.angle,
    figure,
    anchor,
    scale,
    camera,
    contactTime: frameTimes[contact],
    events,
    sure,
    quality: { courtErrorPx: errorPx, passDiffCm: passDiffs.length ? median(passDiffs) : null, fitErrorCm: median(fitErrors) },
    frameTimes,
    duration: info.duration,
    model: '',
    frozenAt: '',
  }
}

/** The swing's figure in court space at time t, at the player's size. */
export function placeSwing(s: { figure: FigureClip; anchor: { x: number; y: number }; scale: number }, t: number): FigurePose {
  return scalePose(placeFigure(solveFigure(s.figure, t), s.anchor), s.anchor, s.scale)
}

class OutOfReach extends Error {
  constructor(readonly t: number) {
    super(`A foot is out of the leg's reach ${t.toFixed(2)} s from contact. Check the plants and ankle marks there.`)
  }
}

/** Moves the further foot's keys either side of t a little nearer to under the hips. */
function pullIn(figure: FigureClip, t: number) {
  const f = solveFigure(figure, t)
  const left = f.legL.stretch > f.legR.stretch
  const keys = left ? figure.tracks.footL : figure.tracks.footR
  const { pelvis } = f
  let i = 0
  while (i < keys.length - 2 && keys[i + 1][0] <= t) i++
  const away = (k: number) => Math.hypot(keys[k][1][0] - pelvis[0], keys[k][1][1] - pelvis[1])
  const k = i + 1 < keys.length && away(i + 1) > away(i) ? i + 1 : i
  keys[k][1] = [keys[k][1][0] + (pelvis[0] - keys[k][1][0]) * PULL, keys[k][1][1] + (pelvis[1] - keys[k][1][1]) * PULL]
}

/**
 * A foot can be mid-step between two marked frames, further out than the leg
 * can reach from the pelvis keyed there. Lower the pelvis on both sides until
 * it can. Rare, and a few centimetres when it happens. Feet far apart sideways
 * are not helped by lowering, so the drop is limited and a leg still far too
 * long is refused.
 */
function reachFeet(figure: FigureClip) {
  const keys = figure.tracks.pelvisHeight
  const total = keys.map(() => 0)
  for (let pass = 0; pass <= 20; pass++) {
    const drop = keys.map(() => 0)
    let worst = { stretch: 0, t: 0 }
    for (let t = figure.start; t <= figure.end; t += 1 / 120) {
      const f = solveFigure(figure, t)
      const stretch = Math.max(f.legL.stretch, f.legR.stretch)
      if (stretch > worst.stretch) worst = { stretch, t }
      const over = stretch - 1.02
      if (over <= 0) continue
      let i = 0
      while (i < keys.length - 2 && keys[i + 1][0] <= t) i++
      for (const k of [i, i + 1]) drop[k] = Math.max(drop[k], Math.min(over * (BODY.thigh + BODY.shin), MAX_DROP - total[k], keys[k][1] - MIN_PELVIS))
    }
    if (pass === 20 || drop.every((d) => d <= 0)) {
      if (worst.stretch <= MAX_STRETCH) return
      throw new OutOfReach(worst.t)
    }
    keys.forEach((k, i) => {
      k[1] -= drop[i]
      total[i] += drop[i]
    })
  }
}
