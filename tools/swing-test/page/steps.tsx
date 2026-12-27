/** The steps for one clip, in order. Each one unlocks the next. */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { placeSwing } from '../../../src/swing/fit'
import { POSITION_NAMES } from '../../../src/swing/positions'
import { unsureAt } from '../../../src/swing/sure'
import { KEY_POSITIONS, PARTS, type Judgement, type KeyPosition, type MineAnswer, type Part, type PickAnswer, type SwingDoc } from '../../../src/swing/types'
import { fingerprint } from './fingerprint'
import { SwingStage as Stage } from '../../../src/ui/SwingStage'
import { cameraFor, stockPose, VIEWS, type View } from '../../../src/ui/swingView'
import { wake } from '../../../src/review/openVideo'
import { useFrameVideo, type Timeline } from '../../../src/ui/frameVideo'

const PART_NAMES: Record<Part, string> = { head: 'Head', torso: 'Body', legs: 'Legs', offArm: 'Other arm', hitArm: 'Racquet arm', racquet: 'Racquet' }
const SPEEDS: [number, string][] = [[1, '1×'], [0.5, '½×'], [0.25, '¼×']]

export interface ClipDoc {
  angle: string
  duration: number
  time: number
  fingerprint: string
  started?: boolean
  /** A copy of the clip published beside the page by Claude: nothing to choose or tap. */
  video?: string
}

/** The video box, keeping the clip's own shape. */
function VideoBox({ url, aspect, onVideo }: { url: string; aspect: number; onVideo: (v: HTMLVideoElement | null) => void }) {
  const [broken, setBroken] = useState(false)
  const own = useRef<HTMLVideoElement | null>(null)
  const attach = useCallback((v: HTMLVideoElement | null) => { own.current = v; onVideo(v) }, [onVideo])
  // an iPhone can load nothing until a video has played
  useEffect(() => {
    const timer = setTimeout(() => {
      if (own.current && own.current.readyState < 2) void wake(own.current)
    }, 1000)
    return () => clearTimeout(timer)
  }, [url])
  return (
    <>
      <div className="box" style={{ '--aspect': aspect, aspectRatio: aspect } as React.CSSProperties}>
        <video ref={attach} src={url} muted playsInline preload="auto" onError={() => setBroken(true)} />
      </div>
      {broken && <p>This browser can't play that file. Export it as "Most Compatible", upload the new file to the thread too, and pick it here.</p>}
    </>
  )
}

export function TapStep({ url, saved, onTap }: { url: string; saved: ClipDoc | null; onTap: (doc: ClipDoc) => Promise<unknown> }) {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [aspect, setAspect] = useState(16 / 9)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState('')
  const media = useRef<number | null>(null)

  useEffect(() => {
    if (!video) return
    const meta = () => {
      setDuration(video.duration)
      setAspect(video.videoWidth / video.videoHeight)
    }
    const moved = () => setTime(video.currentTime)
    const state = () => setPlaying(!video.paused)
    let handle = 0
    const presented = (_: number, m: { mediaTime: number }) => {
      media.current = m.mediaTime
      handle = video.requestVideoFrameCallback(presented)
    }
    if ('requestVideoFrameCallback' in video) handle = video.requestVideoFrameCallback(presented)
    video.addEventListener('loadedmetadata', meta)
    video.addEventListener('timeupdate', moved)
    video.addEventListener('play', state)
    video.addEventListener('pause', state)
    if (video.readyState >= 1) meta()
    return () => {
      if (handle) video.cancelVideoFrameCallback(handle)
      video.removeEventListener('loadedmetadata', meta)
      video.removeEventListener('timeupdate', moved)
      video.removeEventListener('play', state)
      video.removeEventListener('pause', state)
    }
  }, [video])

  const step = (d: number) => {
    if (!video) return
    video.pause()
    video.currentTime = Math.max(0, Math.min(duration, video.currentTime + d))
  }
  const tap = async () => {
    if (!video) return
    video.pause()
    setError('')
    try {
      await onTap({ angle: '', duration, time: media.current ?? video.currentTime, fingerprint: fingerprint(video) })
    } catch {
      setError("That didn't save. Try again.")
    }
  }
  return (
    <>
      <p>Scrub to the moment you hit the shot, then press the button.</p>
      <div className="pair" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <VideoBox url={url} aspect={aspect} onVideo={setVideo} />
      </div>
      <input type="range" aria-label="Scrub" min={0} max={duration || 1} step={0.01} value={time} onChange={(e) => step(Number(e.target.value) - (video?.currentTime ?? 0))} />
      <div className="row">
        <button onClick={() => (video?.paused ? void video.play() : video?.pause())}>{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => step(-1 / 30)} aria-label="Back a frame">◀︎</button>
        <button onClick={() => step(1 / 30)} aria-label="Forward a frame">▶︎</button>
        <button className="primary" disabled={!duration} onClick={tap}>This is the shot</button>
      </div>
      {saved && <p>Saved. Claude is working on this one once you say so in the thread. You can still tap again until then.</p>}
      {error && <p>{error}</p>}
    </>
  )
}

/** Video controls shared by the frame-exact steps. */
function Controls({ video, target, frames, playing, seek, children }: {
  video: HTMLVideoElement | null
  target: number
  frames: number
  playing: boolean
  seek: (f: number) => void
  children?: ReactNode
}) {
  const [speed, setSpeed] = useState(0.5)
  useEffect(() => {
    if (video) video.playbackRate = speed
  }, [video, speed, playing])
  return (
    <>
      <input type="range" aria-label="Scrub" min={0} max={frames - 1} value={target} onChange={(e) => seek(Number(e.target.value))} />
      <div className="row">
        <button onClick={() => (video?.paused ? void video.play() : video?.pause())}>{playing ? 'Pause' : 'Play'}</button>
        {SPEEDS.map(([value, name]) => (
          <button key={value} aria-pressed={speed === value} onClick={() => setSpeed(value)}>{name}</button>
        ))}
        <button onClick={() => seek(target - 1)} aria-label="Back a frame">◀︎</button>
        <button onClick={() => seek(target + 1)} aria-label="Forward a frame">▶︎</button>
      </div>
      {children}
    </>
  )
}

/** The camera was solved for this frame shape, so both boxes use it. */
const aspectOf = (swing: Pick<SwingDoc, 'aspect'>) => swing.aspect

const timelineOf = (swing: Timeline): Timeline => ({ frameTimes: swing.frameTimes, offset: swing.offset })

/** Step 3: the owner's five positions. No replay and nothing of Claude's timing is shown. */
export function MarkStep({ url, swing, keys = KEY_POSITIONS, onDone }: { url: string; swing: Pick<SwingDoc, 'frameTimes' | 'offset' | 'aspect'>; keys?: readonly KeyPosition[]; onDone: (p: Judgement['positions']) => Promise<unknown> }) {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)
  const line = useMemo(() => timelineOf(swing), [swing])
  const { frame, target, playing, seek } = useFrameVideo(video, line, 0)
  const [positions, setPositions] = useState<NonNullable<Judgement['positions']>>({})
  const done = keys.every((k) => positions[k] !== undefined)
  return (
    <>
      <p>Find each of these moments in your video and set it. Your answers are final once you lock them in.</p>
      <div className="pair" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <VideoBox url={url} aspect={aspectOf(swing)} onVideo={setVideo} />
      </div>
      <Controls video={video} target={target} frames={swing.frameTimes.length} playing={playing} seek={seek} />
      {keys.map((k) => (
        <div className="row" key={k}>
          <button aria-pressed={positions[k] !== undefined} onClick={() => setPositions({ ...positions, [k]: frame })}>Set {POSITION_NAMES[k][0]} here</button>
          {positions[k] !== undefined && <button onClick={() => seek(positions[k]!)}>Show</button>}
          <span className="note">{POSITION_NAMES[k][1]}</span>
        </div>
      ))}
      <button className="primary" disabled={!done} onClick={() => onDone(positions)}>Lock in my {keys.length === 5 ? 'five' : 'three'}</button>
    </>
  )
}

/** Step 4: which of two mannequins is yours? No video, and nothing faded, so neither gives itself away. */
export function PickStep({ swing, onPick }: { swing: SwingDoc; onPick: (p: PickAnswer) => Promise<unknown> }) {
  const from = swing.events.backswing.t - 0.3
  const to = swing.events.follow.t + 0.2
  const [t, setT] = useState(from)
  const [playing, setPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const stock = useMemo(() => stockPose(swing), [swing])
  // random for each clip, but the same after a reload
  const ownFirst = parseInt((swing.hash ?? '0').slice(0, 2), 16) % 2 === 0

  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    let handle = requestAnimationFrame(function tick(now) {
      const dt = (now - last) / 1000
      last = now
      setT((v) => (v + dt * 0.5 > to ? from : v + dt * 0.5))
      handle = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(handle)
  }, [playing, from, to])

  const figure = (own: boolean, letter: string) => (
    <div className="box" style={{ '--aspect': aspectOf(swing), aspectRatio: aspectOf(swing) } as React.CSSProperties}>
      <Stage camera={swing.camera} pose={own ? placeSwing(swing, t) : stock(t)} label={`Mannequin ${letter}`} />
      <span className="badge">{letter}</span>
    </div>
  )
  return (
    <>
      <p>One of these is your swing. The other is the textbook one timed to match. Which is yours?</p>
      <div className="pair">
        {figure(ownFirst, 'A')}
        {figure(!ownFirst, 'B')}
      </div>
      <input type="range" aria-label="Scrub" min={from} max={to} step={0.01} value={t} onChange={(e) => { setPlaying(false); setT(Number(e.target.value)) }} />
      <div className="row">
        <button onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play'}</button>
        <button className="primary" onClick={() => onPick(ownFirst ? 'own' : 'stock')}>A is mine</button>
        <button className="primary" onClick={() => onPick(ownFirst ? 'stock' : 'own')}>B is mine</button>
        <button onClick={() => onPick('unsure')}>Can't tell</button>
      </div>
    </>
  )
}

/** Video and mannequin on one clock, for steps 5 and 6. */
function SideBySide({ url, swing, children }: { url: string; swing: SwingDoc; children: (seekTo: (k: KeyPosition) => void) => ReactNode }) {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null)
  const [view, setView] = useState<View>('Clip angle')
  const line = useMemo(() => timelineOf(swing), [swing])
  const { frame, target, playing, seek } = useFrameVideo(video, line, swing.events.ready.frame)
  const camera = useMemo(() => cameraFor(swing, view), [swing, view])
  const t = swing.frameTimes[frame] - swing.contactTime
  return (
    <>
      <p className="note turn">Turn your phone sideways to see both side by side.</p>
      <div className="pair">
        <VideoBox url={url} aspect={aspectOf(swing)} onVideo={setVideo} />
        <div className="box" data-frame={frame} style={{ '--aspect': aspectOf(swing), aspectRatio: aspectOf(swing) } as React.CSSProperties}>
          <Stage camera={camera} pose={placeSwing(swing, t)} unsure={unsureAt(swing.sure, t)} label="Your swing as a mannequin" />
          {view !== 'Clip angle' && <span className="badge">From here, depth is a guess.</span>}
        </div>
      </div>
      <p className="note">Faded = not sure. Racquet face can't be read from video.</p>
      <Controls video={video} target={target} frames={swing.frameTimes.length} playing={playing} seek={seek}>
        <div className="row">
          {VIEWS.map((v) => (
            <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>{v}</button>
          ))}
        </div>
      </Controls>
      {children((k) => seek(swing.events[k].frame))}
    </>
  )
}

function Chips({ keys, current, onPick, done }: { keys: readonly KeyPosition[]; current: KeyPosition | null; onPick: (k: KeyPosition) => void; done?: (k: KeyPosition) => boolean }) {
  return (
    <div className="row">
      {keys.map((k) => (
        <button key={k} aria-pressed={current === k} onClick={() => onPick(k)}>
          {POSITION_NAMES[k][0]}
          {done?.(k) ? ' ✓' : ''}
        </button>
      ))}
    </div>
  )
}

export function WatchStep({ url, swing, keys = KEY_POSITIONS, onAnswer }: { url: string; swing: SwingDoc; keys?: readonly KeyPosition[]; onAnswer: (isMine: MineAnswer, note: string) => Promise<unknown> }) {
  const [note, setNote] = useState('')
  const [current, setCurrent] = useState<KeyPosition | null>(null)
  return (
    <SideBySide url={url} swing={swing}>
      {(seekTo) => (
        <>
          <Chips keys={keys} current={current} onPick={(k) => { setCurrent(k); seekTo(k) }} />
          <div className="card">
            <h2>Is that your swing?</h2>
            <textarea rows={2} placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
            <div className="row">
              <button className="primary" onClick={() => onAnswer('yes', note)}>Yes</button>
              <button onClick={() => onAnswer('partly', note)}>Partly</button>
              <button onClick={() => onAnswer('no', note)}>No</button>
            </div>
          </div>
        </>
      )}
    </SideBySide>
  )
}

export function CheckStep({ url, swing, keys = KEY_POSITIONS, onDone }: { url: string; swing: SwingDoc; keys?: readonly KeyPosition[]; onDone: (wrong: NonNullable<Judgement['wrong']>) => Promise<unknown> }) {
  const [wrong, setWrong] = useState<NonNullable<Judgement['wrong']>>({})
  const [current, setCurrent] = useState<KeyPosition | null>(null)
  const solid = current ? PARTS.filter((p) => !unsureAt(swing.sure, swing.events[current].t).has(p)) : []
  const toggle = (part: Part) => {
    if (!current) return
    const now = wrong[current] ?? []
    setWrong({ ...wrong, [current]: now.includes(part) ? now.filter((p) => p !== part) : [...now, part] })
  }
  return (
    <SideBySide url={url} swing={swing}>
      {(seekTo) => (
        <>
          <div className="card">
            <h2>Check the solid parts</h2>
            <p>Go through all {keys.length === 5 ? 'five' : 'three'}. Tap any solid part that is clearly wrong, or "Nothing wrong".</p>
            <Chips keys={keys} current={current} onPick={(k) => { setCurrent(k); seekTo(k) }} done={(k) => wrong[k] !== undefined} />
            {current && (
              <div className="row">
                {solid.map((p) => (
                  <button key={p} aria-pressed={wrong[current]?.includes(p) ?? false} onClick={() => toggle(p)}>{PART_NAMES[p]}</button>
                ))}
                <button aria-pressed={wrong[current]?.length === 0} onClick={() => setWrong({ ...wrong, [current]: [] })}>Nothing wrong</button>
              </div>
            )}
            <button className="primary" disabled={!keys.every((k) => wrong[k] !== undefined)} onClick={() => onDone(wrong)}>Finish</button>
          </div>
        </>
      )}
    </SideBySide>
  )
}
