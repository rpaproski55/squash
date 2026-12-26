/** The stock forehand with its five positions moved to the clip's times. */
import { FOREHAND_DRIVE } from '../anim/figure/clips/forehandDrive'
import type { FigureClip, FigureTracks, Track } from '../anim/types'
import type { KeyPosition } from './types'

/** Where the five positions sit in the stock clip. */
export const STOCK_TIMES: Record<KeyPosition, number> = { ready: -1.86, backswing: -0.34, contact: 0, follow: 0.4, recovery: 0.42 }

const ORDER: KeyPosition[] = ['ready', 'backswing', 'contact', 'follow', 'recovery']

/** Piecewise linear between the positions; outside the ends the time shifts without stretching. */
export function retimeMap(events: Record<KeyPosition, { t: number }>, frame = 1 / 30): (t: number) => number {
  const from = ORDER.map((k) => STOCK_TIMES[k])
  const to: number[] = []
  ORDER.forEach((k, i) => to.push(i ? Math.max(events[k].t, to[i - 1] + frame) : events[k].t))
  return (t) => {
    if (t <= from[0]) return to[0] + (t - from[0])
    const last = from.length - 1
    if (t >= from[last]) return to[last] + (t - from[last])
    let i = 0
    while (t > from[i + 1]) i++
    return to[i] + ((t - from[i]) / (from[i + 1] - from[i])) * (to[i + 1] - to[i])
  }
}

export function retimeStock(events: Record<KeyPosition, { t: number }>, frame = 1 / 30): FigureClip {
  const map = retimeMap(events, frame)
  const tracks = Object.fromEntries(
    Object.entries(FOREHAND_DRIVE.tracks).map(([name, track]) => [
      name,
      (track as Track<unknown>).map(([t, v, tag]) => (tag ? [map(t), v, tag] : [map(t), v])),
    ]),
  ) as unknown as FigureTracks
  return { ...FOREHAND_DRIVE, id: 'stock-retimed', start: map(FOREHAND_DRIVE.start), end: map(FOREHAND_DRIVE.end), tracks }
}
