/** The video leads: the frame on screen decides what the mannequin shows. */
import { useCallback, useEffect, useState } from 'react'

export interface Timeline { frameTimes: number[]; offset: number }

/** Browser time of a frame, 40% into it, so a seek cannot land on the one before. */
export function seekTime({ frameTimes, offset }: Timeline, frame: number) {
  const gap = (frameTimes[frame + 1] ?? frameTimes[frame] + (frameTimes[frame] - frameTimes[frame - 1])) - frameTimes[frame]
  return Math.max(0, frameTimes[frame] + offset + 0.4 * gap)
}

/** The frame showing at browser time t. */
function frameAt({ frameTimes, offset }: Timeline, t: number) {
  let lo = 0
  let hi = frameTimes.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (frameTimes[mid] <= t - offset + 0.001) lo = mid
    else hi = mid - 1
  }
  return lo
}

/** The frame whose start is nearest to a presented frame's media time. */
function nearestFrame(line: Timeline, mediaTime: number) {
  const i = frameAt(line, mediaTime)
  const next = line.frameTimes[i + 1]
  const t = mediaTime - line.offset
  return next !== undefined && next - t < t - line.frameTimes[i] ? i + 1 : i
}

export function useFrameVideo(video: HTMLVideoElement | null, line: Timeline, start: number) {
  // frame is what the video is showing (the mannequin follows it); target is where the controls point
  const [frame, setFrame] = useState(start)
  const [target, setTarget] = useState(start)
  const [playing, setPlaying] = useState(false)

  const seek = useCallback(
    (f: number) => {
      const to = Math.max(0, Math.min(line.frameTimes.length - 1, f))
      setTarget(to)
      if (video) {
        video.pause()
        video.currentTime = seekTime(line, to)
      }
    },
    [video, line],
  )

  useEffect(() => {
    if (!video) return
    let alive = true
    let handle = 0
    const show = (f: number) => {
      // a picture from before the latest seek must not move the controls back
      if (video.seeking) return
      setFrame(f)
      setTarget(f)
    }
    const hasCallback = 'requestVideoFrameCallback' in video
    const presented = (_: number, meta: { mediaTime: number }) => {
      if (!alive) return
      show(nearestFrame(line, meta.mediaTime))
      handle = video.requestVideoFrameCallback(presented)
    }
    const tick = () => {
      if (!video.paused) show(frameAt(line, video.currentTime))
      handle = requestAnimationFrame(tick)
    }
    if (hasCallback) handle = video.requestVideoFrameCallback(presented)
    else handle = requestAnimationFrame(tick)
    const seeked = () => show(frameAt(line, video.currentTime))
    const state = () => setPlaying(!video.paused)
    const ready = () => (video.currentTime = seekTime(line, start))
    video.addEventListener('seeked', seeked)
    video.addEventListener('play', state)
    video.addEventListener('pause', state)
    if (video.readyState >= 1) ready()
    else video.addEventListener('loadedmetadata', ready, { once: true })
    return () => {
      alive = false
      if (hasCallback) video.cancelVideoFrameCallback(handle)
      else cancelAnimationFrame(handle)
      video.removeEventListener('seeked', seeked)
      video.removeEventListener('play', state)
      video.removeEventListener('pause', state)
      video.removeEventListener('loadedmetadata', ready)
    }
    // start only places the video when it is first attached
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [video, line])

  return { frame, target, playing, seek }
}
