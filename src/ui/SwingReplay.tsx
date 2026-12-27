/** The clip and the mannequin on one clock. Either can be missing. */
import { useEffect, useMemo, useState } from 'react'
import { wake } from '../review/openVideo'
import { placeSwing } from '../swing/fit'
import { unsureAt } from '../swing/sure'
import type { Swing } from '../swing/types'
import { useFrameVideo } from './frameVideo'
import { Icon } from './Icon'
import { SwingStage } from './SwingStage'
import { cameraFor, VIEWS, type View } from './swingView'

const SPEEDS = [0.25, 0.5, 1]

interface Props {
  file: File | undefined
  frameTimes: number[]
  aspect: number
  swing: Swing | null
  /** First and last frame worth showing. */
  range: [number, number]
  /** Set again, even to the same frame, to go there. */
  at: { frame: number }
}

export function SwingReplay({ file, frameTimes, aspect, swing, range: [from, to], at }: Props) {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)
  const [url, setUrl] = useState<string>()
  const [broken, setBroken] = useState(false)
  const [view, setView] = useState<View>('Clip angle')
  const [speed, setSpeed] = useState(0.5)
  /** Playing without a video to follow. */
  const [alone, setAlone] = useState(false)
  const line = useMemo(() => ({ frameTimes, offset: 0 }), [frameTimes])
  const { frame, target, playing, seek } = useFrameVideo(video, line, at.frame)

  useEffect(() => {
    if (!file) return
    const made = URL.createObjectURL(file)
    setUrl(made)
    setBroken(false)
    return () => {
      setUrl(undefined)
      URL.revokeObjectURL(made)
    }
  }, [file])
  useEffect(() => {
    // an iPhone can load nothing until a video has played
    const timer = setTimeout(() => { if (video && video.readyState < 2) void wake(video) }, 1000)
    return () => clearTimeout(timer)
  }, [video, url])
  useEffect(() => {
    setAlone(false)
    seek(at.frame)
  }, [at, seek])
  useEffect(() => { if (video) video.playbackRate = speed }, [video, speed, playing])
  useEffect(() => { if (playing && frame >= to) video?.pause() }, [playing, frame, to, video])
  useEffect(() => {
    if (!alone) return
    if (target >= to) return setAlone(false)
    const timer = setTimeout(() => seek(target + 1), ((frameTimes[target + 1] - frameTimes[target]) * 1000) / speed)
    return () => clearTimeout(timer)
  }, [alone, target, to, speed, frameTimes, seek])

  const shown = Math.max(from, Math.min(to, video ? frame : target))
  const t = swing ? frameTimes[shown] - swing.contactTime : 0
  const camera = useMemo(() => swing && cameraFor(swing, view), [swing, view])
  const moving = playing || alone
  const play = () => {
    if (moving) {
      video?.pause()
      setAlone(false)
      return
    }
    if (target >= to) seek(from)
    if (video) void video.play().catch(() => {})
    else setAlone(true)
  }
  const box = { aspectRatio: aspect }

  return (
    <section className="card flush">
      <div className="swing-pair">
        {url && !broken && (
          <div className="swing-box" style={box}>
            <video ref={setVideo} src={url} muted playsInline preload="auto" onError={() => setBroken(true)} />
          </div>
        )}
        {swing && camera && (
          <div className="swing-box" style={box} data-frame={shown}>
            <SwingStage camera={camera} pose={placeSwing(swing, t)} unsure={unsureAt(swing.sure, t)} label="Your swing as a mannequin" />
            {view !== 'Clip angle' && <span className="tag swing-note">From here, depth is a guess</span>}
          </div>
        )}
      </div>
      {broken && <p className="small" style={{ padding: '12px 14px 0' }}>That clip wouldn't open.</p>}
      <div className="controls">
        <button className="play-btn" onClick={play} aria-label={moving ? 'Pause' : 'Play'}><Icon name={moving ? 'pause' : 'play'} /></button>
        <button className="icon-btn" aria-label="Back a frame" onClick={() => seek(Math.max(from, target - 1))}><Icon name="prev" /></button>
        <input className="scrub" type="range" aria-label="Move through the swing" min={from} max={to} value={Math.max(from, Math.min(to, target))} onChange={(e) => { setAlone(false); seek(Number(e.target.value)) }} />
        <button className="icon-btn" aria-label="Forward a frame" onClick={() => seek(Math.min(to, target + 1))}><Icon name="next" /></button>
        <button className="speed" aria-label={`Speed ${speed}. Change`} onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])}>{speed}×</button>
      </div>
      {swing && (
        <div className="stack" style={{ padding: '0 14px 14px', gap: 8 }}>
          <div className="reason-list">
            {VIEWS.map((v) => <button key={v} className={`pick ${view === v ? 'on' : ''}`} aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>)}
          </div>
          <p className="faint">Faded = not sure.{swing.quality.courtErrorPx === null && " I couldn't read enough court lines, so where you stand on court is a guess."}</p>
        </div>
      )}
    </section>
  )
}
