import { useState } from 'react'
import { getSwingPoint } from '../content/swingPoints'
import { rateSwing, type PointRating, type SwingReview } from '../data/db'
import { useSwings } from '../data/hooks'
import type { CoachPoint } from '../review/reader'
import type { MineAnswer } from '../swing/types'
import { Icon } from '../ui/Icon'
import { href } from '../ui/router'
import { SwingReplay } from '../ui/SwingReplay'
import { chose, clipOf, link } from '../ui/swingClips'

const MOMENTS = [['backswing', 'Backswing'], ['contact', 'Contact'], ['follow', 'Follow-through']] as const
const CONFIDENCE = { high: 'Sure', medium: 'Fairly sure', low: 'A guess' } as const
const RATINGS: [PointRating, string][] = [['right', 'Right'], ['partly', 'Partly'], ['wrong', 'Wrong']]
const MINE: [MineAnswer, string][] = [['yes', 'Yes'], ['partly', 'Partly'], ['no', 'No']]
const NO_REPLAY = {
  lost: "I couldn't follow you through the hit, so there's no replay. The points below come from still pictures.",
  court: "I couldn't place the court, so there's no replay.",
  joints: "I couldn't mark your body well enough, so there's no replay.",
  fit: "The replay couldn't be built for this swing.",
} as const
/** The replay ends this long after contact, seconds, as REPLAY in review/run.ts. */
const AFTER = 1.2
/** Another file of the same clip differs by less than this, seconds. */
const SAME_CLIP = 0.3

const KNEE = { deep: 'Deep', medium: 'Medium', tall: 'Tall' }
function measured({ metrics: m }: SwingReview): [value: string, label: string][] {
  return [
    [`${Math.round(m.forwardMs)} ms`, `Forward swing, ± ${Math.round(m.frameMs)}`],
    ...(m.headCm === null ? [] : [[`${Math.round(m.headCm)} cm`, 'Head movement at contact'] as [string, string]]),
    ...(m.knee === null ? [] : [[KNEE[m.knee], 'Knee bend at contact'] as [string, string]]),
    ...(m.backToTs === null ? [] : [[`${m.backToTs.toFixed(1)} s`, 'Back near the T'] as [string, string]]),
  ]
}

export function SwingReviewScreen({ id, onLog }: { id: string; onLog: (drillId: string) => void }) {
  const swings = useSwings()
  const review = swings?.find((s) => s.id === id)
  return (
    <div>
      <div className="topbar">
        <a className="icon-btn" href={href('swing')} aria-label="Back to swing review"><Icon name="back" /></a>
        <span className="title-m">Your swing</span>
      </div>
      {review ? <Review key={id} review={review} onLog={onLog} /> : <p className="screen">{swings && "That review isn't on this device."}</p>}
    </div>
  )
}

function Review({ review, onLog }: { review: SwingReview; onLog: (drillId: string) => void }) {
  const { id, moments, swing, coaching, frameTimes, noReplay } = review
  const [clip, setClip] = useState(() => clipOf(id))
  const [wrongClip, setWrongClip] = useState(false)
  const [at, setAt] = useState({ frame: moments.contact.frame })
  const end = frameTimes[moments.contact.frame] + AFTER
  const last = frameTimes.findLastIndex((t) => t <= end)
  // the mannequin stops where the player was last followed
  const drawn = swing ? frameTimes.findLastIndex((t) => t - swing.contactTime <= swing.sure[swing.sure.length - 1].t + 1e-6) : last
  const range: [number, number] = [0, swing ? Math.min(drawn, Math.max(last, moments.follow.frame)) : Math.max(last, moments.follow.frame)]
  const [main, ...others] = coaching?.points ?? []
  const card = (p: CoachPoint, first: boolean) => (
    <Point key={p.id} reviewId={id} point={p} main={first} rating={review.ratings[p.id]} onRate={(r) => void rateSwing(id, { rating: [p.id, r] })} onSee={() => { setAt({ frame: p.frame }); window.scrollTo({ top: 0, behavior: 'smooth' }) }} onLog={onLog} />
  )

  const choose = async (file: File) => {
    const length = await durationOf(file)
    const same = length === null || Math.abs(length - review.clip.duration) < SAME_CLIP
    setWrongClip(!same)
    if (!same) return
    const next = chose(file)
    link(id, next)
    setClip(next)
  }

  return (
    <div className="screen stack">
      {noReplay && <p className="callout trap">{NO_REPLAY[noReplay]}</p>}
      {(swing || clip) && <SwingReplay file={clip?.file} frameTimes={frameTimes} aspect={review.clip.aspect} swing={swing} range={range} at={at} />}
      {(swing || clip) && (
        <div className="reason-list">
          {MOMENTS.map(([k, name]) => (
            <button key={k} className={`pick ${at.frame === moments[k].frame ? 'on' : ''}`} onClick={() => setAt({ frame: moments[k].frame })}>
              {name}{!moments[k].sure && ' · about'}
            </button>
          ))}
        </div>
      )}
      {!clip && (
        <div>
          <label className="btn btn-ghost btn-block file-btn">
            Choose the clip again to watch it here
            <input type="file" accept="video/*" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void choose(f) }} />
          </label>
          {wrongClip && <p className="small" role="alert" style={{ marginTop: 8 }}>That looks like a different clip.</p>}
        </div>
      )}

      {!coaching && <section className="card"><h1 className="title-l">This looks like a different shot</h1><p className="muted">Only forehand straight drives can be coached for now, so there are no points.</p></section>}
      {coaching && !main && <section className="card"><h1 className="title-l">Nothing stands out in this swing</h1><p className="muted">None of the things I look for was clear enough to raise.</p></section>}
      {main && card(main, true)}
      {others.length > 0 && <h2 className="section-title">Also noticed</h2>}
      {others.map((p) => card(p, false))}

      <section className="section">
        <h2 className="section-title">Measured</h2>
        <div className="stat-row two">
          {measured(review).map(([value, label]) => <div className="stat" key={label}><b>{value}</b><span>{label}</span></div>)}
        </div>
      </section>

      {coaching && (
        <section className="section">
          <h2 className="section-title">Couldn't see</h2>
          <p className="muted small">{['Racquet face', ...coaching.cannotTell.map((p) => getSwingPoint(p).title)].join(' · ')}</p>
        </section>
      )}

      {swing && (
        <section className="section">
          <h2 className="title-m">Is the mannequin your swing?</h2>
          <Choices options={MINE} value={review.isMine} onPick={(isMine) => void rateSwing(id, { isMine })} />
        </section>
      )}
      <a className="btn btn-primary btn-block" href={href('swing', 'new')} style={{ textDecoration: 'none' }}>{clip ? 'Review another shot from this clip' : 'Review another swing'}</a>
    </div>
  )
}

function Point({ reviewId, point, main, rating, onRate, onSee, onLog }: {
  reviewId: string
  point: CoachPoint
  main: boolean
  rating?: PointRating
  onRate: (r: PointRating) => void
  onSee: () => void
  onLog: (drillId: string) => void
}) {
  const about = getSwingPoint(point.id)
  return (
    <section className="card stack" style={{ gap: 12 }}>
      <div className="row">
        {main && <span className="eyebrow" style={{ color: 'var(--accent)' }}>Work on this</span>}
        <span className="spacer" />
        <span className="tag">{CONFIDENCE[point.confidence]}</span>
      </div>
      <div>
        {main ? <h1 className="title-l">{point.title}</h1> : <h3 className="title-m">{point.title}</h3>}
        <p className="muted" style={{ marginTop: 4 }}>{point.reason}</p>
      </div>
      <button className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={onSee}>Show the moment</button>
      <div className="row" style={{ gap: 10 }}>
        <a className="btn btn-ghost" style={{ flex: 1, textDecoration: 'none' }} href={`${href('skill', about.skillId)}?cue=${about.cue}&swing=${reviewId}`}>Learn it</a>
        <button className={`btn ${main ? 'btn-primary' : 'btn-ghost'}`} style={{ flex: 1 }} onClick={() => onLog(about.drillId)}>Practise</button>
      </div>
      <div className="row"><span className="faint">Is this right?</span><Choices options={RATINGS} value={rating} onPick={onRate} /></div>
    </section>
  )
}

function Choices<T extends string>({ options, value, onPick }: { options: [T, string][]; value?: T; onPick: (v: T) => void }) {
  return (
    <div className="reason-list">
      {options.map(([v, label]) => <button key={v} className={`pick ${value === v ? 'on' : ''}`} aria-pressed={value === v} onClick={() => onPick(v)}>{label}</button>)}
    </div>
  )
}

/** Null when the browser will not say. */
function durationOf(file: File): Promise<number | null> {
  const url = URL.createObjectURL(file)
  const v = document.createElement('video')
  return new Promise<number | null>((done) => {
    const late = setTimeout(() => done(null), 3000)
    v.onloadedmetadata = () => { clearTimeout(late); done(Number.isFinite(v.duration) ? v.duration : null) }
    v.onerror = () => { clearTimeout(late); done(null) }
    v.preload = 'metadata'
    v.src = url
  }).finally(() => URL.revokeObjectURL(url))
}
