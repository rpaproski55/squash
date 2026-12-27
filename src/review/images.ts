/** The stills Claude is shown: court views, numbered sheets, and gridded crops. */
import type { Vec2 } from '../anim/types'
import type { Crop } from '../swing/types'
import { nearestFrame, type FrameSource, type Square } from './frames'
import { atFps } from './moments'
import { LM, TRACK, type Track } from './tracker'

const JPEG = 0.88
/** Quarters overlap, so a corner of the court is never cut by the join. */
const QUARTER = 0.55
const SHEET = { columns: 3, cell: 440, least: 6 }
/** Around contact every frame is shown; further out, a few for ready and recovery. */
const CLOSE = { before: 14, after: 12 }
const WIDE_S = [-1.1, -0.85, -0.65, 0.55, 0.75, 1.0]

/** Part of the frame, in full-frame pixels. */
export interface Region { x: number; y: number; w: number; h: number }

const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('A still could not be saved.'))), 'image/jpeg', JPEG))

const blank = (w: number, h: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w)
  canvas.height = Math.round(h)
  return { canvas, ctx: canvas.getContext('2d')! }
}

/** Light lines every tenth, labelled 0 to 1000 along the top and left. */
function grid(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.font = '600 13px system-ui, sans-serif'
  ctx.textBaseline = 'top'
  for (let i = 1; i < 10; i++) {
    for (const [x0, y0, x1, y1] of [[(w * i) / 10, 0, (w * i) / 10, h], [0, (h * i) / 10, w, (h * i) / 10]]) {
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
      ctx.strokeStyle = i === 5 ? 'rgba(0, 160, 255, 0.45)' : 'rgba(0, 160, 255, 0.25)'
      ctx.lineWidth = 1
      ctx.stroke()
    }
    label(ctx, String(i * 100), (w * i) / 10 + 2, 2)
    label(ctx, String(i * 100), 2, (h * i) / 10 + 2)
  }
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)'
  ctx.fillRect(x - 1, y - 1, ctx.measureText(text).width + 4, 16)
  ctx.fillStyle = '#fff'
  ctx.fillText(text, x + 1, y)
}

/** The whole, then the quarters, most useful first: the floor lines are low, and Claude may take only the first few. */
export const QUARTERS = ['bottom left', 'bottom right', 'top left', 'top right'] as const
export function courtRegions(w: number, h: number): Region[] {
  const [qw, qh] = [w * QUARTER, h * QUARTER]
  return [
    { x: 0, y: 0, w, h },
    { x: 0, y: h - qh, w: qw, h: qh },
    { x: w - qw, y: h - qh, w: qw, h: qh },
    { x: 0, y: 0, w: qw, h: qh },
    { x: w - qw, y: 0, w: qw, h: qh },
  ]
}

/** The tapped frame whole, then its four quarters enlarged. */
export async function courtImages(src: FrameSource, frame: number): Promise<{ images: Blob[]; regions: Region[] }> {
  const side = Math.max(src.width, src.height)
  const whole = (await src.grab(frame, { x: 0, y: 0, size: side }, side)).canvas
  const regions = courtRegions(src.width, src.height)
  const images: Blob[] = []
  for (const r of regions) {
    // about 1.2 megapixels is all Claude is given
    const k = Math.sqrt(1_150_000 / (r.w * r.h))
    const { canvas, ctx } = blank(r.w * k, r.h * k)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(whole, r.x, r.y, r.w, r.h, 0, 0, canvas.width, canvas.height)
    grid(ctx, canvas.width, canvas.height)
    images.push(await toBlob(canvas))
  }
  return { images, regions }
}

/** Where the player is on a frame, or was on the nearest one tracked. */
function bodyAt(track: Track, frame: number) {
  return track.frames.reduce((a, b) => (Math.abs(b.frame - frame) < Math.abs(a.frame - frame) ? b : a))
}

/** The frames on the moments sheets: every one near contact, and a few further out. */
export function sheetFrames(contact: number, frameTimes: number[], fps: number): number[] {
  const last = frameTimes.length - 1
  const from = Math.max(0, contact - atFps(CLOSE.before, fps))
  const to = Math.min(last, contact + atFps(CLOSE.after, fps))
  const out = new Set<number>()
  for (let f = from; f <= to; f++) out.add(f)
  for (const s of WIDE_S) {
    const t = frameTimes[contact] + s
    if (t >= frameTimes[0] - 0.05 && t <= frameTimes[last] + 0.05) out.add(nearestFrame(frameTimes, t))
  }
  return [...out].sort((a, b) => a - b)
}

/** Numbered sheets of the player. More than six to a sheet only when that many images are not allowed. */
export async function momentSheets(src: FrameSource, track: Track, frames: number[], maxImages: number): Promise<Blob[]> {
  const each = Math.max(SHEET.least, Math.ceil(frames.length / maxImages))
  const size = 1.9 * track.bodyPx
  const out: Blob[] = []
  for (let i = 0; i < frames.length; i += each) {
    const group = frames.slice(i, i + each)
    const { canvas, ctx } = blank(SHEET.columns * SHEET.cell, Math.ceil(group.length / SHEET.columns) * SHEET.cell)
    for (const [n, frame] of group.entries()) {
      const p = bodyAt(track, frame).px
      const c: Vec2 = [(p[LM.shoulderL][0] + p[LM.hipR][0]) / 2, (p[LM.shoulderL][1] + p[LM.hipR][1]) / 2]
      const picture = await src.grab(frame, { x: c[0] - size / 2, y: c[1] - size / 2, size }, SHEET.cell)
      const [x, y] = [(n % SHEET.columns) * SHEET.cell, Math.floor(n / SHEET.columns) * SHEET.cell]
      ctx.drawImage(picture.canvas, x, y)
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.strokeRect(x, y, SHEET.cell, SHEET.cell)
      ctx.fillStyle = '#000'
      ctx.fillRect(x, y, 74, 38)
      ctx.fillStyle = '#ffe14d'
      ctx.font = '700 28px system-ui, sans-serif'
      ctx.textBaseline = 'top'
      ctx.fillText(String(frame), x + 8, y + 5)
    }
    out.push(await toBlob(canvas))
  }
  return out
}

/** A square round the whole body, with room for the racquet beyond the hitting hand. */
export function cropFor(track: Track, frame: number): Crop {
  const f = bodyAt(track, frame)
  const reach = 0.45 * track.bodyPx
  const joints = Object.values(LM).map((n) => f.px[n])
  const hand = f.px[LM.wristR]
  // legs the tracker could not see are often placed too high, so leave room for them
  const floor = f.visibility[LM.ankleL] < 0.5 || f.visibility[LM.ankleR] < 0.5 ? [(f.px[LM.hipL][1] + f.px[LM.hipR][1]) / 2 + 0.6 * track.bodyPx] : []
  const xs = [...joints.map((p) => p[0]), hand[0] - reach, hand[0] + reach]
  const ys = [...joints.map((p) => p[1]), ...floor, hand[1] - reach, hand[1] + reach]
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const size = Math.max(1.3 * track.bodyPx, 1.06 * Math.max(x1 - x0, y1 - y0))
  return { frame, x: Math.round((x0 + x1 - size) / 2), y: Math.round((y0 + y1 - size) / 2), size: Math.round(size) }
}

export async function cropImage(src: FrameSource, crop: Crop, withGrid: boolean): Promise<Blob> {
  const square: Square = crop
  const picture = await src.grab(crop.frame, square, TRACK.crop)
  const { canvas, ctx } = blank(TRACK.crop, TRACK.crop)
  ctx.drawImage(picture.canvas, 0, 0)
  if (withGrid) grid(ctx, TRACK.crop, TRACK.crop)
  return toBlob(canvas)
}
