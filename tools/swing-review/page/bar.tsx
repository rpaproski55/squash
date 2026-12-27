/**
 * Build step 1's bare page: runs the pipeline on one swing and collects what the
 * automatic bar needs. You mark three moments before anything of the result shows.
 */
import { useEffect, useMemo, useState, type ComponentProps } from 'react'
import { createRoot } from 'react-dom/client'
import type { Vec2 } from '../../../src/anim/types'
import { getSwingPoint } from '../../../src/content/swingPoints'
import { claudeReader, metricWords, promptVersion, type Sample } from '../../../src/review/claudeReader'
import type { FrameSource } from '../../../src/review/frames'
import { createReview, type ReviewResult } from '../../../src/review/run'
import { loadDetector, NotFoundError } from '../../../src/review/tracker'
import type { KeyPosition, MineAnswer, SwingDoc } from '../../../src/swing/types'
import { CheckStep, MarkStep, WatchStep } from '../../swing-test/page/steps'

const KEYS: readonly KeyPosition[] = ['backswing', 'contact', 'follow']
const CONFIDENCE = { high: 'Sure', medium: 'Fairly sure', low: 'A guess' } as const
const STEPS = { following: 'Following you', reading: 'Reading the swing', building: 'Building your replay' } as const

type Marks = Parameters<ComponentProps<typeof MarkStep>['onDone']>[0]

export interface BarInput {
  id: string
  url: string
  src: FrameSource
  tapTime: number
  tap: Vec2
  heightCm: number
  sample: Sample
  maxImages: number
  /** Marks already made for this very window, so a new tap does not ask for them twice. */
  marked?: Marks
  onMarked: (marks: Marks) => void
  /** Shows the video once more: an iPhone can drop its picture while other videos are on the page. */
  wake: () => Promise<unknown>
  /** Back to the clip, for a new tap or another swing. */
  again: () => void
  save: (collection: 'reviews' | 'tracks', fields: object) => void
}

/** What a review costs: every call, its pictures and its time, and Claude's own words for a look back. */
function counted(sample: Sample, note: (call: object) => void): Sample {
  return {
    limits: () => sample.limits(),
    async json(input, options) {
      const t = performance.now()
      const call = { images: options.images.length, promptChars: input.length }
      try {
        const reply = await sample.json(input, options)
        note({ ...call, seconds: Math.round((performance.now() - t) / 1000), reply: JSON.stringify(reply) })
        return reply
      } catch (e) {
        note({ ...call, seconds: Math.round((performance.now() - t) / 1000), error: describe(e) })
        throw e
      }
    },
  }
}

function describe(e: unknown): string {
  const { code, message, reason } = (e ?? {}) as { code?: string; message?: string; reason?: string }
  if (reason === 'usage_limit') return 'Your Claude usage limit is reached. Try again later: finished steps are kept.'
  return [code, message ?? String(e)].filter(Boolean).join(': ')
}

function Bar(props: BarInput) {
  const { id, url, src, sample, maxImages, save } = props
  const aspect = src.width / src.height
  const [stage, setStage] = useState<'mark' | 'run' | 'watch' | 'check' | 'done'>(props.marked ? 'run' : 'mark')
  const [line, setLine] = useState('')
  const [failed, setFailed] = useState('')
  const [stuck, setStuck] = useState(false)
  const [result, setResult] = useState<ReviewResult | null>(null)
  const [calls] = useState<object[]>([])

  const review = useMemo(() => {
    let detector: Awaited<ReturnType<typeof loadDetector>> | null = null
    const reader = claudeReader(counted(sample, (c) => { calls.push(c); save('reviews', { calls }) }), maxImages)
    const made = createReview({ ...props, id, reader, detect: (picture) => detector!.detect(picture) })
    return async () => {
      detector ??= await loadDetector('./pose', { on: (bytes) => setLine(`Loading the body tracker, ${(bytes / 1e6).toFixed(0)} MB`) })
      return made.run(new AbortController().signal, (p) => setLine(`${STEPS[p.step]}${p.done ? `: frame ${p.done} of ${p.of}` : '…'}`))
    }
    // one review for as long as this page part lives, so "Try again" keeps finished steps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const run = async () => {
    setStage('run')
    setFailed('')
    const t = performance.now()
    try {
      await props.wake()
      const out = await review()
      const { track, ...rest } = out
      save('reviews', { ...rest, noReplay: rest.noReplay ?? null, seconds: Math.round((performance.now() - t) / 1000), endedEarly: track.endedEarly ?? null, tracked: [track.frames[0].frame, track.frames[track.frames.length - 1].frame] })
      save('tracks', { bodyPx: track.bodyPx, frames: track.frames.map((f) => ({ frame: f.frame, px: f.px.flat().map(Math.round), visibility: f.visibility.map((v) => Math.round(v * 100)) })) })
      setResult(out)
      setStage(out.swing ? 'watch' : 'done')
    } catch (e) {
      const notFound = e instanceof NotFoundError
      save('reviews', { failed: describe(e), ...(notFound && { why: e.why, seen: e.seen }) })
      setStuck(notFound)
      setFailed(describe(e))
    }
  }

  const begin = async (positions: Marks) => {
    save('reviews', { state: 'marked', id, promptVersion, positions, frames: src.frameTimes.length, video: [src.width, src.height] })
    props.onMarked(positions)
    await run()
  }
  useEffect(() => {
    if (props.marked) void begin(props.marked)
    // once, on opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const swing: SwingDoc | null = result?.swing ? { ...result.swing, offset: 0, aspect } : null
  return (
    <>
      {stage === 'mark' && (
        <MarkStep url={url} swing={{ frameTimes: src.frameTimes, offset: 0, aspect }} keys={KEYS} onDone={begin} />
      )}
      {stage === 'run' && (
        <>
          <p role="status"><strong>{failed || line}</strong></p>
          {!failed && <p>Keep this page open, and touch the screen now and then so it stays awake.</p>}
          {failed && !stuck && <button className="primary" onClick={run}>Try again</button>}
          {stuck && <button className="primary" onClick={props.again}>Back to my video</button>}
        </>
      )}
      {stage === 'watch' && swing && (
        <WatchStep url={url} swing={swing} keys={KEYS} onAnswer={async (isMine: MineAnswer, note) => { save('reviews', { isMine, note }); setStage('check') }} />
      )}
      {stage === 'check' && swing && (
        <CheckStep url={url} swing={swing} keys={KEYS} onDone={async (wrong) => { save('reviews', { wrong, state: 'done' }); setStage('done') }} />
      )}
      {stage === 'done' && result && (
        <>
          {result.noReplay === 'court' && <p>I couldn't place the court, so there's no replay.</p>}
          {result.noReplay === 'fit' && <p>The replay couldn't be built for this swing.</p>}
          {!result.coaching && <p>This looks like a different shot, so there are no findings.</p>}
          {result.coaching && <h2>What it would say (in testing)</h2>}
          {result.coaching?.points.length === 0 && <p>Nothing stands out in this swing.</p>}
          {result.coaching?.points.map((p) => (
            <div className="card" key={p.id}>
              <h2>{p.title}</h2>
              <p>{p.reason}</p>
              <p className="note">{CONFIDENCE[p.confidence]} · {getSwingPoint(p.id).title}</p>
            </div>
          ))}
          <h2>Measured</h2>
          <p style={{ whiteSpace: 'pre-line' }}>{metricWords(result.metrics)}</p>
          <p><strong>Saved.</strong> For the next swing, choose the clip again above.</p>
        </>
      )}
    </>
  )
}

export function openBar(at: HTMLElement, input: BarInput): () => void {
  const root = createRoot(at)
  root.render(<Bar {...input} />)
  return () => root.unmount()
}
