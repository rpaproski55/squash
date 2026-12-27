import { useEffect, useRef, useState } from 'react'
import type { Vec2 } from '../anim/types'
import { send } from '../data/cloud'
import { db, saveSetting, saveSwing } from '../data/db'
import { connect, promptVersion } from '../review/claudeReader'
import { openFrames } from '../review/frames'
import { openFile, wake, type Attempt } from '../review/openVideo'
import type { Metrics } from '../review/metrics'
import { createReview, type Progress, type Step } from '../review/run'
import { loadDetector, type Detect } from '../review/tracker'
import { Icon } from '../ui/Icon'
import { go, href } from '../ui/router'
import { chose, lastClip, link, type Clip } from '../ui/swingClips'

const STEPS: [Step, string][] = [['following', 'Following you'], ['reading', 'Reading the swing'], ['building', 'Building your replay']]
/** How many earlier swings the measured points are compared with. */
const HISTORY = 10

/** The tracker is 30 MB, so it is loaded once per visit. */
let detector: Promise<{ detect: Detect }> | null = null
function openDetector(on: (bytes: number) => void) {
  detector ??= loadDetector('./pose', { on }).catch((e: unknown) => {
    detector = null
    throw e
  })
  return detector
}

type Connect = Awaited<ReturnType<typeof connect>>
/** Undefined while it is being found out. */
function useReader(): Connect | undefined {
  const [reader, setReader] = useState<{ open: Connect }>()
  useEffect(() => {
    let here = true
    void connect().then((open) => { if (here) setReader({ open }) })
    return () => { here = false }
  }, [])
  return reader?.open === undefined ? undefined : reader.open
}

function explain(e: unknown): string {
  const { reason, message } = (e ?? {}) as { reason?: string; message?: string }
  if (reason === 'usage_limit') return 'Your Claude usage limit is reached. Try again later: finished steps are kept while this page stays open.'
  return message || 'Something went wrong.'
}

/** Pick a clip, stop at the hit, tap yourself, and wait for the review. */
export function SwingNew() {
  const video = useRef<HTMLVideoElement>(null)
  const clip = useRef<Clip | null>(null)
  const opened = useRef<Attempt[]>([])
  const stop = useRef<AbortController | null>(null)
  /** Made once per tap, so "Try again" keeps the finished steps. */
  const attempt = useRef<((signal: AbortSignal) => Promise<string>) | null>(null)
  const reader = useReader()
  const [stage, setStage] = useState<'pick' | 'opening' | 'needs-tap' | 'mark' | 'run'>('pick')
  const [problem, setProblem] = useState('')
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [tap, setTap] = useState<Vec2 | null>(null) // shares of the picture
  const [height, setHeight] = useState('')
  const [knownHeight, setKnownHeight] = useState(false)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [detail, setDetail] = useState('')

  useEffect(() => {
    void db.settings.get('heightCm').then((row) => {
      if (!row) return
      setHeight(String(row.value))
      setKnownHeight(true)
    })
    if (lastClip()) {
      clip.current = lastClip()
      void open()
    }
    return () => stop.current?.abort()
    // once, on arriving
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Straight from a tap or a choice, with nothing awaited first, or an iPhone will not play it. */
  async function open() {
    const v = video.current
    if (!v || !clip.current) return
    setProblem('')
    setTap(null)
    setStage('opening')
    const last = await openFile(v, clip.current.file, (a) => opened.current.push(a)).catch(() => null)
    if (last?.ended === 'open') {
      setDuration(v.duration)
      seek(v.duration / 2)
      setStage('mark')
    } else if (last?.ended === 'needs-tap') setStage('needs-tap')
    else {
      setStage('pick')
      setProblem("Your phone wouldn't open that video. Try another clip.")
      log({ failed: 'not opened' })
    }
  }

  const seek = (t: number) => {
    const v = video.current
    if (!v) return
    const to = Math.max(0, Math.min(v.duration, t))
    v.currentTime = to
    setTime(to)
    setTap(null)
  }

  /** What happened, for finding faults later. No picture and nothing about the swing. */
  function log(what: object) {
    const file = clip.current?.file
    send('swingLogs', new Date().toISOString(), {
      device: navigator.userAgent, opened: opened.current, clip: file && { type: file.type, megabytes: Math.round(file.size / 1e5) / 10 }, ...what,
    })
  }

  function prepare() {
    const v = video.current!
    const of = clip.current!
    const [tapTime, heightCm] = [v.currentTime, Number(height)]
    const at: Vec2 = [tap![0] * v.videoWidth, tap![1] * v.videoHeight]
    const id = new Date().toISOString().replace(/[:.]/g, '-')
    const began = performance.now()
    let ready: ReturnType<typeof createReview> | null = null
    let src: Awaited<ReturnType<typeof openFrames>> | null = null
    let detect: Detect | null = null
    let signalNow: AbortSignal
    attempt.current = async (signal) => {
      signalNow = signal
      await wake(v)
      if (!ready) {
        setDetail('Reading every frame around the shot')
        src = await openFrames(v, tapTime, signal)
        detect = (await openDetector((bytes) => setDetail(`Loading the body tracker, ${Math.round(bytes / 1e6)} of 31 MB`))).detect
        const history: Metrics[] = (await db.swings.orderBy('at').reverse().limit(HISTORY).toArray()).map((s) => s.metrics)
        // asks through whichever attempt is running, so Stop always reaches the call in hand
        const now = () => reader!(signalNow)
        ready = createReview({
          id, src, detect, tapTime, tap: at, heightCm, history, court: of.court,
          reader: {
            maxImages: now().maxImages,
            court: (...a) => now().court(...a), moments: (...a) => now().moments(...a), joints: (...a) => now().joints(...a), coach: (...a) => now().coach(...a),
          },
        })
      }
      const out = await ready.run(signal, (p) => {
        setProgress(p)
        setDetail(p.done ? `Frame ${p.done} of ${p.of}` : '')
      })
      if (out.court.length) of.court = out.court
      const now = Date.now()
      await saveSwing({
        id, at: now, updatedAt: now, side: 'forehand', tapTime, promptVersion,
        clip: { duration: v.duration, aspect: v.videoWidth / v.videoHeight },
        frameTimes: src!.frameTimes, swing: out.swing, noReplay: out.noReplay,
        moments: out.moments, metrics: out.metrics, coaching: out.coaching, ratings: {},
      })
      link(id, of)
      const { frames, stops } = out.track
      log({
        review: id, seconds: Math.round((performance.now() - began) / 1000), noReplay: out.noReplay, lost: out.lost, quality: out.swing?.quality,
        tracked: [frames[0].frame, frames[frames.length - 1].frame], stops, court: out.court, courtGuessed: out.courtGuessed, courtDropped: out.courtDropped, trackerOnly: out.trackerOnly, armAgrees: out.armAgrees,
      })
      return id
    }
  }

  async function run() {
    const mine = new AbortController()
    stop.current = mine
    setProblem('')
    setStage('run')
    const awake = await navigator.wakeLock?.request('screen').catch(() => null)
    try {
      const id = await attempt.current!(mine.signal)
      if (!mine.signal.aborted) go('swing', id)
    } catch (e) {
      if (mine.signal.aborted) return
      setProblem(explain(e))
      log({ failed: explain(e) })
    } finally {
      await awake?.release().catch(() => {})
    }
  }

  const start = () => {
    if (!knownHeight) void saveSetting('heightCm', Number(height))
    setKnownHeight(true)
    setProgress(null)
    prepare()
    void run()
  }
  const cancel = () => {
    stop.current?.abort()
    setProblem('')
    setStage('mark')
  }

  const showing = stage === 'mark' || stage === 'run'
  const heightOk = Number(height) >= 100 && Number(height) <= 230
  const step = progress ? STEPS.findIndex(([s]) => s === progress.step) : 0

  return (
    <div>
      <div className="topbar">
        <a className="icon-btn" href={href()} aria-label="Back to today"><Icon name="back" /></a>
        <span className="title-m">Review my swing</span>
      </div>
      <div className="screen stack">
        {reader === null && <p className="callout trap"><b>Open the app in Claude</b>Reviewing a swing uses Claude, and it isn't here.</p>}

        {stage === 'pick' && (
          <p className="muted">
            Choose a clip with a forehand drive, filmed from behind. The video stays on your phone. Still pictures from it go to Claude, on your plan.
          </p>
        )}
        {problem && stage === 'pick' && <p role="alert"><b>{problem}</b></p>}
        {stage === 'opening' && <p role="status" className="muted">Opening your video…</p>}
        {stage === 'needs-tap' && <button className="btn btn-primary btn-block" onClick={() => void open()}>Show my video</button>}

        {stage === 'mark' && <h1 className="title-l">Stop where you hit the ball, then tap yourself.</h1>}

        {/* always here: the frames are read off this very element */}
        <div className={`clip-stage ${stage === 'run' ? 'small' : ''}`} hidden={!showing && stage !== 'opening'}
          onClick={(e) => {
            if (stage !== 'mark') return
            const box = video.current!.getBoundingClientRect()
            setTap([(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height])
          }}
        >
          <video ref={video} muted playsInline preload="auto" />
          {tap && <span className="tap-ring" style={{ left: `${tap[0] * 100}%`, top: `${tap[1] * 100}%` }} />}
        </div>

        {stage === 'mark' && (
          <>
            <div className="row">
              <button className="icon-btn" aria-label="Back a frame" onClick={() => seek(time - 1 / 30)}><Icon name="prev" /></button>
              <input className="scrub" type="range" aria-label="Move through the video" min={0} max={duration} step={0.001} value={time} onChange={(e) => seek(Number(e.target.value))} />
              <button className="icon-btn" aria-label="Forward a frame" onClick={() => seek(time + 1 / 30)}><Icon name="next" /></button>
            </div>
            {tap && !knownHeight && (
              <label className="field-label">Your height in cm <span className="faint">Used only to size the figure.</span>
                <input className="text-input" type="number" inputMode="numeric" min={100} max={230} value={height} onChange={(e) => setHeight(e.target.value)} />
              </label>
            )}
            {tap && (
              <button className="btn btn-primary btn-block" disabled={!reader || !heightOk} onClick={start}>
                {reader === undefined ? 'Connecting to Claude…' : 'Review this shot'}
              </button>
            )}
          </>
        )}

        {stage === 'run' && (
          <section className="card stack" style={{ gap: 12 }}>
            <ol className="read-steps">
              {STEPS.map(([s, label], i) => (
                <li key={s} className={i < step ? 'done' : i === step ? 'now' : ''} aria-current={i === step ? 'step' : undefined}>
                  <span className="mark">{i < step ? <Icon name="check" size={16} /> : i + 1}</span>
                  <span>{label}{i === step && !problem && detail && <span className="faint"> · {detail}</span>}</span>
                </li>
              ))}
            </ol>
            {problem ? <p role="alert"><b>{problem}</b></p> : <p className="faint">This takes a few minutes. Keep this open.</p>}
            <div className="row">
              {problem && <button className="btn btn-primary" onClick={() => void run()}>Try again</button>}
              <button className="btn btn-ghost" onClick={cancel}>{problem ? 'Back to my video' : 'Stop'}</button>
            </div>
          </section>
        )}

        {stage !== 'run' && (
          <label className={`btn ${stage === 'pick' ? 'btn-primary' : 'btn-ghost'} btn-block file-btn`}>
            {stage === 'pick' ? 'Choose a clip' : 'Choose another clip'}
            <input type="file" accept="video/*" onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              clip.current = chose(file)
              opened.current = []
              void open()
            }} />
          </label>
        )}
        {stage === 'pick' && <a className="link-btn" href={href('film')}>How to film</a>}
      </div>
    </div>
  )
}
