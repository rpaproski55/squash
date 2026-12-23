import { describe, expect, it } from 'vitest'
import { CAMERAS } from '../anim/camera'
import { FOREHAND_DRIVE } from '../anim/figure/clips/forehandDrive'
import { placeFigure, solveFigure } from '../anim/figure/solve'
import { CanvasStageRenderer } from '../anim/render/canvas'
import { STAGE_TOKENS, type StageColors } from '../anim/render/colors'
import type { FrameState } from '../anim/render/types'

/** A canvas that records every call and property set. */
function recorder() {
  const log: string[] = []
  const state: Record<string, unknown> = { globalAlpha: 1 }
  const ctx = new Proxy(state, {
    get: (t, k: string) => (k in t ? t[k] : (...args: unknown[]) => void log.push(`${k}(${args.join(',')})@${t.globalAlpha}`)),
    set: (t, k: string, v) => {
      t[k] = v
      log.push(`${k}=${String(v)}`)
      return true
    },
  })
  return { log, canvas: { getContext: () => ctx } as unknown as HTMLCanvasElement }
}

const colors = Object.fromEntries(STAGE_TOKENS.map((k) => [k, k])) as StageColors
const frame = (extra: Partial<FrameState> = {}): FrameState => ({
  t: 0, tau: 0, camera: CAMERAS.quarterWide, colors, size: { w: 358, h: 400 },
  figures: [placeFigure(solveFigure(FOREHAND_DRIVE, 0), { x: 5, y: 7 })],
  ...extra,
})
const draw = (f: FrameState) => {
  const r = recorder()
  new CanvasStageRenderer(r.canvas).draw(f)
  return r.log
}
/** Calls that put paint down, with the opacity they used. */
const painted = (log: string[]) => log.filter((l) => /^(fill|stroke)\(/.test(l))

describe('renderer additions', () => {
  it('draws the same without the new fields as with them empty', () => {
    expect(draw(frame({ unsure: new Set(), faceUnknown: false }))).toEqual(draw(frame()))
  })

  it('fades only the racquet when the racquet is unsure', () => {
    const plain = painted(draw(frame()))
    const faded = painted(draw(frame({ unsure: new Set(['racquet']) })))
    expect(faded.length).toBe(plain.length)
    const changed = faded.filter((l, i) => l !== plain[i])
    // two outline passes of two strokes, the strings fill and the grip
    expect(changed.length).toBe(6)
    expect(changed.every((l) => l.endsWith('@0.35') || l.endsWith(`@${0.22 * 0.35}`))).toBe(true)
  })

  it('dashes the ring and skips the strings fill when the face is unknown', () => {
    const log = draw(frame({ faceUnknown: true }))
    expect(log).toContain('setLineDash(4,4)@1')
    expect(painted(log).length).toBe(painted(draw(frame())).length - 1)
  })
})
