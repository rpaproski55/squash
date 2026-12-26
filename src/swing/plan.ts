/** Which frames to mark, and the shuffled order for the second pass. */
import { KEY_POSITIONS, type Events } from './types'

export const WINDOW = { before: 2.5, after: 2.0 } as const
export const MAX_FRAMES = 26
const SWING_GAP = 0.1
const REST_GAP = 0.25

/** First and last frame of the marking window. */
export function windowFrames(contact: number, frameTimes: number[], window: { before: number; after: number } = WINDOW): [number, number] {
  const t = frameTimes[contact]
  let a = contact
  let b = contact
  while (a > 0 && frameTimes[a - 1] >= t - window.before - 1e-6) a--
  while (b < frameTimes.length - 1 && frameTimes[b + 1] <= t + window.after + 1e-6) b++
  return [a, b]
}

/** Add frames so no two neighbours in [from, to] are more than gap seconds apart. */
function fill(chosen: Set<number>, from: number, to: number, gap: number, times: number[]) {
  let last = from
  for (let f = from + 1; f <= to; f++) {
    if (chosen.has(f)) last = f
    else if (f < to && times[f + 1] - times[last] > gap + 1e-6) {
      chosen.add(f)
      last = f
    }
  }
}

/**
 * The frames to mark, at most MAX_FRAMES. When a long window would need more,
 * the spacing outside the swing is widened until it fits. Positions outside a
 * window of the caller's own are not marked.
 */
export function pickFrames(events: Events, frameTimes: number[], window: { before: number; after: number } = WINDOW): number[] {
  const contact = events.contact.frame
  const [a, b] = windowFrames(contact, frameTimes, window)
  // the swing test marks its five positions wherever they fall
  const [lo, hi] = window === WINDOW ? [0, frameTimes.length - 1] : [a, b]
  const must = [a, b, ...KEY_POSITIONS.map((k) => events[k].frame)]
  for (let d = -2; d <= 2; d++) must.push(contact + d)
  const back = Math.max(a, Math.min(events.backswing.frame, contact))
  const follow = Math.min(b, Math.max(events.follow.frame, contact))
  for (let rest = REST_GAP, swing = SWING_GAP; ; rest += 0.01) {
    const chosen = new Set(must.filter((f) => f >= lo && f <= hi))
    fill(chosen, back, follow, swing, frameTimes)
    fill(chosen, a, back, rest, frameTimes)
    fill(chosen, follow, b, rest, frameTimes)
    if (chosen.size <= MAX_FRAMES) return [...chosen].sort((x, y) => x - y)
    if (rest > window.before) swing += 0.01
  }
}

/** A seeded shuffle for pass 2. */
export function shuffled<T>(items: T[], seed = 1): T[] {
  let s = seed >>> 0 || 1
  const rand = () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
