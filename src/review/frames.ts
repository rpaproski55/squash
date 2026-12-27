/**
 * Every frame around the tapped moment, read in the browser. No frame leaves
 * the page from here. Frame numbers count from the start of the window.
 */
import type { Vec2 } from '../anim/types'

export const WINDOW = { before: 1.3, after: 2.5 } as const
const PLAY_RATE = 0.25
/** A gap this much longer than usual means the browser skipped a frame. */
const GAP = 1.6

export type Lab = [number, number, number]
/** A square of the frame, full-frame pixels. It may hang over the frame's edge; that part is black. */
export interface Square { x: number; y: number; size: number }

export interface Picture {
  canvas: HTMLCanvasElement
  /** Median colour of a small patch around a point, full-frame pixels. Null outside the picture. */
  colour(at: Vec2, radius: number): Lab | null
}

export interface FrameSource {
  width: number
  height: number
  /** Video time of every frame in the window, seconds. */
  frameTimes: number[]
  /** Frames whose time was filled in, not seen. Never used for a "sure" moment. */
  filled: Set<number>
  /** The canvas is reused by the next call. */
  grab(frame: number, square: Square, out: number): Promise<Picture>
}

export class FramesError extends Error {}

export const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y)
  const m = s.length >> 1
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0
}

/** Sort the times the browser reported, drop repeats, and fill evenly where it skipped. */
export function fillGaps(seen: number[]): { frameTimes: number[]; filled: Set<number> } {
  const times = [...seen].sort((a, b) => a - b).filter((t, i, a) => !i || t - a[i - 1] > 1e-4)
  const step = median(times.slice(1).map((t, i) => t - times[i]))
  const frameTimes: number[] = []
  const filled = new Set<number>()
  times.forEach((t, i) => {
    const gap = i ? t - times[i - 1] : 0
    if (i && gap > GAP * step) {
      const n = Math.round(gap / step)
      for (let k = 1; k < n; k++) {
        filled.add(frameTimes.length)
        frameTimes.push(times[i - 1] + (gap * k) / n)
      }
    }
    frameTimes.push(t)
  })
  return { frameTimes, filled }
}

export const nearestFrame = (frameTimes: number[], t: number) =>
  frameTimes.reduce((best, v, i) => (Math.abs(v - t) < Math.abs(frameTimes[best] - t) ? i : best), 0)

export const fpsOf = (frameTimes: number[]) => 1 / median(frameTimes.slice(1).map((t, i) => t - frameTimes[i]))

/** Browser time 40% into a frame, so a seek cannot land on the one before. */
export function seekTime(frameTimes: number[], frame: number) {
  const next = frameTimes[frame + 1] ?? frameTimes[frame] + (frameTimes[frame] - frameTimes[frame - 1])
  return Math.max(0, frameTimes[frame] + 0.4 * (next - frameTimes[frame]))
}

const stopped = (signal: AbortSignal) => {
  if (signal.aborted) throw new DOMException('Stopped', 'AbortError')
}

/** Play the window once, slowly and muted, and note the time of every frame shown. */
async function listTimes(video: HTMLVideoElement, tapTime: number, signal: AbortSignal): Promise<number[]> {
  const from = Math.max(0, tapTime - WINDOW.before)
  const to = Math.min(video.duration, tapTime + WINDOW.after)
  await seekTo(video, from)
  const seen: number[] = []
  let handle = 0
  const note = (_: number, meta: { mediaTime: number }) => {
    seen.push(meta.mediaTime)
    handle = video.requestVideoFrameCallback(note)
  }
  handle = video.requestVideoFrameCallback(note)
  video.muted = true
  video.playbackRate = PLAY_RATE
  try {
    await video.play()
    await new Promise<void>((done, fail) => {
      let last = video.currentTime
      let stillFor = 0
      const timer = setInterval(() => {
        const t = video.currentTime
        stillFor = t === last ? stillFor + 1 : 0
        last = t
        const over = t >= to || video.ended
        if (!over && !signal.aborted && stillFor < 100) return
        clearInterval(timer)
        if (signal.aborted) fail(new DOMException('Stopped', 'AbortError'))
        else if (over) done()
        else fail(new FramesError('The video stopped playing. Keep this page open and in front, then try again.'))
      }, 50)
    })
  } finally {
    video.pause()
    video.playbackRate = 1
    video.cancelVideoFrameCallback(handle)
  }
  return seen.filter((t) => t >= from - 1e-3 && t <= to + 1e-3)
}

/** Seek, and wait until the new picture is really there. Gives its media time when the browser reports one. */
function seekTo(video: HTMLVideoElement, t: number): Promise<number | null> {
  return new Promise((done, fail) => {
    let shown: number | null = null
    let sought = false
    let late: ReturnType<typeof setTimeout> | undefined
    const finish = () => {
      clearTimeout(late)
      clearTimeout(never)
      video.removeEventListener('seeked', onSeeked)
      video.cancelVideoFrameCallback(handle)
      done(shown)
    }
    const never = setTimeout(() => {
      video.removeEventListener('seeked', onSeeked)
      video.cancelVideoFrameCallback(handle)
      fail(new FramesError('The video would not move to a frame. Try again.'))
    }, 10_000)
    const onSeeked = () => {
      sought = true
      if (shown !== null) finish()
      // the same frame again reports nothing new
      else late = setTimeout(finish, 150)
    }
    const handle = video.requestVideoFrameCallback((_, meta) => {
      shown = meta.mediaTime
      if (sought) finish()
    })
    video.addEventListener('seeked', onSeeked)
    video.currentTime = t
  })
}

const srgb = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const curve = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116)
export function toLab(r: number, g: number, b: number): Lab {
  const [R, G, B] = [srgb(r / 255), srgb(g / 255), srgb(b / 255)]
  const x = curve((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047)
  const y = curve(0.2126 * R + 0.7152 * G + 0.0722 * B)
  const z = curve((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

/** The median colour of a patch of a canvas that shows `square` of the frame. */
export function patchColour(canvas: HTMLCanvasElement, square: Square, at: Vec2, radius: number): Lab | null {
  const k = canvas.width / square.size
  const r = Math.max(2, Math.round(radius * k))
  const x = Math.round((at[0] - square.x) * k) - r
  const y = Math.round((at[1] - square.y) * k) - r
  if (x < 0 || y < 0 || x + 2 * r > canvas.width || y + 2 * r > canvas.height) return null
  const px = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(x, y, 2 * r, 2 * r).data
  const channel = (c: number) => median(Array.from({ length: px.length / 4 }, (_, i) => px[i * 4 + c]))
  return toLab(channel(0), channel(1), channel(2))
}

export function drawSquare(ctx: CanvasRenderingContext2D, source: CanvasImageSource, width: number, height: number, sq: Square, out: number) {
  const k = out / sq.size
  const x0 = Math.max(0, sq.x)
  const y0 = Math.max(0, sq.y)
  const x1 = Math.min(width, sq.x + sq.size)
  const y1 = Math.min(height, sq.y + sq.size)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, out, out)
  if (x1 > x0 && y1 > y0) ctx.drawImage(source, x0, y0, x1 - x0, y1 - y0, (x0 - sq.x) * k, (y0 - sq.y) * k, (x1 - x0) * k, (y1 - y0) * k)
}

/** Open the window around a tapped moment. The video must have its metadata, and stay on the page. */
export async function openFrames(video: HTMLVideoElement, tapTime: number, signal: AbortSignal): Promise<FrameSource> {
  if (!('requestVideoFrameCallback' in video)) throw new FramesError('Try Safari or Chrome, up to date.')
  const { frameTimes, filled } = fillGaps(await listTimes(video, tapTime, signal))
  if (frameTimes.length < 10) throw new FramesError("This video's frames couldn't be read.")
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const width = video.videoWidth
  const height = video.videoHeight
  const half = 0.5 / fpsOf(frameTimes)
  let current = -1
  return {
    width,
    height,
    frameTimes,
    filled,
    async grab(frame, square, out) {
      stopped(signal)
      const want = seekTime(frameTimes, frame)
      // the video can be moved in between, by showing it again
      if (current !== frame || Math.abs(video.currentTime - want) > half / 2) {
        current = -1
        const got = await seekTo(video, want)
        // once more if the browser showed a neighbour
        if (got !== null && Math.abs(got - frameTimes[frame]) > half) await seekTo(video, want)
        current = frame
      }
      stopped(signal)
      if (canvas.width !== out) canvas.width = canvas.height = out
      drawSquare(ctx, video, width, height, square, out)
      return { canvas, colour: (at, radius) => patchColour(canvas, square, at, radius) }
    },
  }
}
