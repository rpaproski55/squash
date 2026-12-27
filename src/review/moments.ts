/** The key moments, read from the tracked hitting wrist, and settled against Claude's. */
import type { Vec2 } from '../anim/types'
import type { Events, KeyPosition, Seen } from '../swing/types'
import { LM, type Track } from './tracker'

/** Frame counts are at 30 fps and scale with the clip. */
const BEFORE = 12
const AFTER = 8
const BACKSWING_SHARE = 0.5
const FOLLOW_SHARE = 0.4
/** A peak slower than this is no swing, body heights a frame at 30 fps. */
const FLAT = 0.03
/** Claude may move the tapped contact this far. */
export const CONTACT_SHIFT = 3
const AGREE = 1

export const atFps = (frames30: number, fps: number) => Math.max(1, Math.round((frames30 * fps) / 30))

const middle = (a: number, b: number, c: number) => Math.max(Math.min(a, b), Math.min(Math.max(a, b), c))

/** The right wrist from the hips, in body heights, for every frame from the track's first to its last. */
export function wristPath(track: Track): { first: number; at: Vec2[] } {
  const first = track.frames[0].frame
  const at: Vec2[] = []
  track.frames.forEach((f, i) => {
    const [l, r, w] = [f.px[LM.hipL], f.px[LM.hipR], f.px[LM.wristR]]
    const here: Vec2 = [(w[0] - (l[0] + r[0]) / 2) / track.bodyPx, (w[1] - (l[1] + r[1]) / 2) / track.bodyPx]
    // a frame or two where the player was lost: straight across
    const gap = i ? f.frame - track.frames[i - 1].frame : 1
    const from = at[at.length - 1] ?? here
    for (let k = 1; k <= gap; k++) at.push([from[0] + ((here[0] - from[0]) * k) / gap, from[1] + ((here[1] - from[1]) * k) / gap])
  })
  const smooth = at.map((p, i): Vec2 => {
    const a = at[i - 1] ?? p
    const b = at[i + 1] ?? p
    return [middle(a[0], p[0], b[0]), middle(a[1], p[1], b[1])]
  })
  return { first, at: smooth }
}

export interface CodeMoments { backswing: number | null; follow: number | null }

export function codeMoments(track: Track, contact: number, fps: number): CodeMoments {
  const { first, at } = wristPath(track)
  // v[i] is the speed from frame i to the next one
  const v = at.slice(1).map((p, i) => Math.hypot(p[0] - at[i][0], p[1] - at[i][1]))
  const c = contact - first
  const flat = (FLAT * 30) / fps
  const peakIn = (from: number, to: number) => {
    let peak = -1
    for (let i = Math.max(0, from); i <= Math.min(v.length - 1, to); i++) if (peak < 0 || v[i] > v[peak]) peak = i
    return peak >= 0 && v[peak] >= flat ? peak : -1
  }
  let backswing: number | null = null
  const p = peakIn(c - atFps(BEFORE, fps), c - 1)
  if (p >= 0) {
    let i = p
    while (i > 0 && v[i - 1] >= BACKSWING_SHARE * v[p]) i--
    // running off the start of the track means the start was not seen
    if (i > 0) backswing = i + first
  }
  let follow: number | null = null
  const q = peakIn(c, c + atFps(AFTER, fps) - 1)
  if (q >= 0) {
    const slow = v.findIndex((s, i) => i > q && s < FOLLOW_SHARE * v[q])
    if (slow >= 0) follow = slow + first
  }
  return { backswing, follow }
}

export interface Moment { frame: number; sure: boolean; by: 'agreed' | 'claude' | 'player' }
export type Moments = Record<KeyPosition, Moment>

/**
 * Claude's reading, checked against the code's own. Frames whose time the
 * browser never showed are not sure. Ready and recovery are never sure.
 */
export function settle(claude: Events, code: CodeMoments, tapped: number, filled: Set<number>, fps: number): Moments {
  const near = (a: number, b: number | null, by: number) => b !== null && Math.abs(a - b) <= by
  const one = (frame: number, other: number | null): Moment => {
    const agreed = near(frame, other, atFps(AGREE, fps))
    return { frame, sure: agreed && !filled.has(frame), by: agreed ? 'agreed' : 'claude' }
  }
  const moved = near(claude.contact.frame, tapped, atFps(CONTACT_SHIFT, fps))
  const contact = moved ? claude.contact.frame : tapped
  return {
    ready: { frame: claude.ready.frame, sure: false, by: 'claude' },
    backswing: one(claude.backswing.frame, code.backswing),
    contact: moved ? one(contact, tapped) : { frame: contact, sure: false, by: 'player' },
    follow: one(claude.follow.frame, code.follow),
    recovery: { frame: claude.recovery.frame, sure: false, by: 'claude' },
  }
}

/** The player moves one moment. It is sure, and theirs; the others keep their order around it. */
export function movePlayer(m: Moments, key: KeyPosition, frame: number): Moments {
  return { ...m, [key]: { frame, sure: true, by: 'player' } }
}

/** As the fit wants them: strictly in order, inside the window. Null if they cannot be. */
export function toEvents(m: Moments, frames: number): Events | null {
  const b = m.backswing.frame
  const f = m.follow.frame
  if (!(b < m.contact.frame && m.contact.frame < f && b > 0 && f < frames - 1)) return null
  const at = (k: KeyPosition, frame: number): { frame: number; seen: Seen } => ({ frame, seen: m[k].sure ? 'seen' : 'blurred' })
  return {
    ready: at('ready', Math.max(0, Math.min(m.ready.frame, b - 1))),
    backswing: at('backswing', b),
    contact: at('contact', m.contact.frame),
    follow: at('follow', f),
    recovery: at('recovery', Math.min(frames - 1, Math.max(m.recovery.frame, f + 1))),
  }
}
