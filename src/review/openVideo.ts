/**
 * Gets a video to really show a picture. An iPhone may load nothing until the
 * video has played, and refuses to play it without a tap when saving power, so
 * "chosen" is not "open". What happened is returned, so it can be written down.
 */
export interface Attempt {
  how: 'link' | 'copy'
  ended: 'open' | 'error' | 'needs-tap' | 'stalled'
  seconds: number
  readyState: number
  size: string
  error?: string
}

const NEEDS_TAP_AFTER = 1.5
const GIVE_UP_AFTER = 12
/** Copying the whole file into memory is the last resort, and too much for a long clip. */
const MOST_TO_COPY = 150e6

const hasPicture = (v: HTMLVideoElement) => v.readyState >= 2 && v.videoWidth > 0

/** Plays and stops at once. Call it straight from a tap to let later code play this video. */
export async function wake(video: HTMLVideoElement): Promise<boolean> {
  video.muted = true
  try {
    await video.play()
    return true
  } catch {
    return false
  } finally {
    video.pause()
  }
}

/** Nothing is awaited before play(), so a tap still counts when this is called from one. */
export function show(video: HTMLVideoElement, how: Attempt['how'], url: string): Promise<Attempt> {
  const began = performance.now()
  const seconds = () => (performance.now() - began) / 1000
  video.muted = true
  video.playsInline = true
  video.src = url
  video.load()
  let refused = ''
  const playing = video.play().catch((e: unknown) => {
    refused = (e as Error)?.name ?? 'refused'
  })
  return new Promise((done) => {
    const timer = setInterval(() => {
      const ended = video.error ? 'error'
        : hasPicture(video) ? 'open'
        : refused === 'NotAllowedError' && seconds() > NEEDS_TAP_AFTER ? 'needs-tap'
        : seconds() > GIVE_UP_AFTER ? 'stalled'
        : null
      if (!ended) return
      clearInterval(timer)
      video.pause()
      const error = video.error ? `${video.error.code} ${video.error.message}`.trim() : refused
      void playing.then(() => video.pause())
      done({ how, ended, seconds: Math.round(seconds() * 10) / 10, readyState: video.readyState, size: `${video.videoWidth}x${video.videoHeight}`, ...(error && { error }) })
    }, 100)
  })
}

const copied = (file: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader()
    reader.onload = () => done(reader.result as string)
    reader.onerror = () => fail(reader.error)
    reader.readAsDataURL(file)
  })

/** Opens a chosen file. On 'needs-tap', call it again from a tap. */
export async function openFile(video: HTMLVideoElement, file: Blob, note: (a: Attempt) => void): Promise<Attempt> {
  if (video.src.startsWith('blob:')) URL.revokeObjectURL(video.src)
  const first = await show(video, 'link', URL.createObjectURL(file))
  note(first)
  if (first.ended === 'open' || first.ended === 'needs-tap' || file.size > MOST_TO_COPY) return first
  const second = await show(video, 'copy', await copied(file))
  note(second)
  return second
}
