/** Marks come from a person or a model: refuse anything missing, non-finite, out of range or out of order. */
import { JOINTS, KEY_POSITIONS, type ClipInfo, type Marks } from './types'

/** Joint marks are in crop units (the crop is 0..1000), and a crop clamped to the frame can leave a joint well outside it. */
const JOINT_LIMIT = 5000
/** Court marks are full-frame pixels; a line can be tapped a hair off the frame. */
const FRAME_SLACK = 0.02

const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi

export function validate(info: ClipInfo, marks: Marks, playerHeight: number) {
  const fail = (what: string): never => {
    throw new Error(`Bad marks: ${what}.`)
  }
  const last = info.frameTimes.length - 1
  const frame = (f: unknown, what: string) => {
    if (!Number.isInteger(f) || !num(f, 0, last)) fail(`${what} is frame ${f}, the clip has frames 0 to ${last}`)
  }
  if (!num(playerHeight, 0.5, 2.5)) fail(`player height ${playerHeight} m`)
  for (const c of marks.court) {
    const sx = info.width * FRAME_SLACK
    const sy = info.height * FRAME_SLACK
    if (!num(c.x, -sx, info.width + sx) || !num(c.y, -sy, info.height + sy)) fail(`court point ${c.point} is at ${c.x}, ${c.y}`)
  }
  let before = -1
  for (const k of KEY_POSITIONS) {
    const e = marks.events[k]
    if (!e) fail(`${k} is missing`)
    frame(e.frame, k)
    if (e.frame <= before) fail(`${k} (frame ${e.frame}) is not after the position before it`)
    before = e.frame
  }
  for (const p of marks.plants) {
    if (p.foot !== 'L' && p.foot !== 'R') fail(`a plant names the foot ${p.foot}`)
    frame(p.from, `a ${p.foot} plant start`)
    frame(p.to, `a ${p.foot} plant end`)
    if (p.to < p.from) fail(`a ${p.foot} plant ends before it starts`)
  }
  for (const c of marks.crops) {
    frame(c.frame, 'a crop')
    if (![c.x, c.y].every(Number.isFinite) || !num(c.size, 1, Infinity)) fail(`the crop of frame ${c.frame}`)
  }
  for (const pass of marks.passes) {
    for (const m of pass) {
      frame(m.frame, 'a marked frame')
      for (const j of JOINTS) {
        const mark = m.joints[j]
        if (!mark || mark.seen === 'hidden') continue
        if (!num(mark.x, -JOINT_LIMIT, JOINT_LIMIT) || !num(mark.y, -JOINT_LIMIT, JOINT_LIMIT)) fail(`${j} on frame ${m.frame} is at ${mark.x}, ${mark.y}`)
      }
    }
  }
}
