/** The private swing test page. A video the owner chooses stays on the device; Claude may publish a copy beside the page. */
import { useEffect, useState } from 'react'
import type { Angle, ClipId, Judgement, SwingDoc } from '../../../src/swing/types'
import { openDb, save, watch, type Db } from './db'
import { CheckStep, MarkStep, PickStep, TapStep, WatchStep, type ClipDoc } from './steps'

const CLIPS: { id: ClipId; angle: Angle; name: string }[] = [
  { id: 'c1', angle: 'behind', name: 'Clip 1' },
  { id: 'c2', angle: 'behind-right', name: 'Clip 2' },
  { id: 'c3', angle: 'side', name: 'Clip 3' },
]

/** A document that is still loading is undefined; a missing one is null. */
function useDoc<T>(db: Db, path: string, onError: () => void): T | null | undefined {
  const [value, setValue] = useState<T | null>()
  useEffect(() => {
    setValue(undefined)
    return watch<T>(db, path, setValue, onError)
  }, [db, path, onError])
  return value
}

function Clip({ db, id, angle, url: picked, onFile, onError }: {
  db: Db
  id: ClipId
  angle: Angle
  url: string | null
  onFile: (url: string | null) => void
  onError: () => void
}) {
  const clip = useDoc<ClipDoc>(db, `clips/${id}`, onError)
  const first = useDoc<SwingDoc>(db, `swings/${id}`, onError)
  const fix = useDoc<SwingDoc>(db, `swings/${id}-fix`, onError)
  const judged = useDoc<Judgement>(db, `judgements/${id}`, onError)
  const fixJudged = useDoc<Judgement>(db, `judgements/${id}-fix`, onError)
  const [wrongFile, setWrongFile] = useState(false)
  if ([clip, first, fix, judged, fixJudged].includes(undefined)) return <p>Loading…</p>
  // a clip Claude loaded in plays from beside the page
  const hosted = clip?.video
  const url = hosted ?? picked

  const put = (path: string, round: 'first' | 'fix', fields: Partial<Judgement>) =>
    save(db, path, { clip: id, round, ...fields }).catch(onError)

  const pickFile = (file: File | undefined) => {
    if (!file) return
    const next = URL.createObjectURL(file)
    const probe = document.createElement('video')
    probe.preload = 'metadata'
    const use = () => {
      const other = !!clip && (!!first || !!clip.started) && Number.isFinite(probe.duration) && Math.abs(probe.duration - clip.duration) > 0.1
      setWrongFile(other)
      onFile(other ? null : next)
    }
    probe.onloadedmetadata = use
    probe.onerror = () => onFile(next) // the step shows what to do about a file that will not play
    probe.src = next
  }

  const inFix = !!fix && !!judged?.wrong && !fixJudged?.wrong
  const done = !!judged?.wrong && !inFix
  const needsVideo = !hosted && !done && !(first && judged?.positions && !judged.pick) && !(clip?.started && !first)

  let step = null
  if (done) step = <p>Done. Thank you: Claude scores it from here.</p>
  else if (!first) {
    if (clip?.started || hosted) step = <p>Claude is working on this one.</p>
    else if (url) step = <TapStep url={url} saved={clip ?? null} onTap={(doc) => save(db, `clips/${id}`, { ...doc, angle })} />
  } else if (judged?.positions && !judged.pick) {
    step = <PickStep swing={first} onPick={(pick) => put(`judgements/${id}`, 'first', { pick })} />
  } else if (url) {
    if (!judged?.positions) step = <MarkStep url={url} swing={first} onDone={(positions) => put(`judgements/${id}`, 'first', { positions })} />
    else {
      const swing = inFix ? fix! : first
      const round = inFix ? 'fix' : 'first'
      const path = inFix ? `judgements/${id}-fix` : `judgements/${id}`
      const answered = inFix ? fixJudged?.isMine : judged.isMine
      step = answered
        ? <CheckStep key={round} url={url} swing={swing} onDone={(wrong) => put(path, round, { wrong })} />
        : <WatchStep key={round} url={url} swing={swing} onAnswer={(isMine, note) => put(path, round, { isMine, note })} />
    }
  }

  return (
    <>
      {inFix && <p>Round two, after your notes. The first answers stand.</p>}
      {needsVideo && (
        <div className="row">
          <label className="file">
            {url ? 'Change video' : 'Choose your video'}
            <input type="file" accept="video/*" onChange={(e) => pickFile(e.target.files?.[0])} />
          </label>
          <span className="note">It stays on this device.</span>
        </div>
      )}
      {wrongFile && <p>This isn't the same clip.</p>}
      {step}
    </>
  )
}

const CLIP_IDS = CLIPS.map((c) => c.id)

/** Which clips Claude has loaded in. When there are any, the owner only needs those. */
function useHosted(db: Db, onError: () => void): ClipId[] {
  const [hosted, setHosted] = useState<Partial<Record<ClipId, boolean>>>({})
  useEffect(() => {
    const stops = CLIP_IDS.map((id) => watch<ClipDoc>(db, `clips/${id}`, (doc) => setHosted((h) => ({ ...h, [id]: !!doc?.video })), onError))
    return () => stops.forEach((stop) => stop())
  }, [db, onError])
  return CLIP_IDS.filter((id) => hosted[id])
}

function Height({ db, onError }: { db: Db; onError: () => void }) {
  const player = useDoc<{ heightCm: number }>(db, 'settings/player', onError)
  const [value, setValue] = useState('')
  if (player === undefined) return null
  const cm = Number(value)
  return (
    <div className="row">
      <label>
        Your height in cm{' '}
        <input type="number" inputMode="numeric" value={value || (player?.heightCm ?? '')} onChange={(e) => setValue(e.target.value)} />
      </label>
      <button disabled={!(cm > 100 && cm < 230)} onClick={() => save(db, 'settings/player', { heightCm: cm }).then(() => setValue(''), onError)}>Save</button>
      {player && !value && <span className="note">Saved</span>}
    </div>
  )
}

export function App() {
  const [db, setDb] = useState<Db | null>()
  useEffect(() => {
    openDb().then(setDb, () => setDb(null))
  }, [])

  if (db === undefined) return <main><p>Loading…</p></main>
  if (!db) return <main><h1>Swing test</h1><p>Saving isn't available in this view. Open the page on claude.ai, signed in.</p></main>
  return <Test db={db} />
}

function Test({ db }: { db: Db }) {
  const [failed, setFailed] = useState(false)
  const [chosen, setCurrent] = useState<ClipId>('c1')
  const [urls, setUrls] = useState<Partial<Record<ClipId, string | null>>>({})
  const [onError] = useState(() => () => setFailed(true))
  const hosted = useHosted(db, onError)
  const tabs = hosted.length ? CLIPS.filter((c) => hosted.includes(c.id)) : CLIPS
  const clip = tabs.find((c) => c.id === chosen) ?? tabs[0]
  const current = clip.id
  return (
    <main>
      <h1>Swing test</h1>
      {!hosted.length && <p className="note">Pick a clip below. Save your height at the bottom of the page first.</p>}
      {failed && <p role="alert">Something didn't load or save. Check your connection and reload.</p>}
      {tabs.length > 1 && (
        <nav className="row">
          {tabs.map((c) => (
            <button key={c.id} aria-pressed={c.id === current} onClick={() => setCurrent(c.id)}>{c.name}</button>
          ))}
        </nav>
      )}
      <Clip key={current} db={db} id={clip.id} angle={clip.angle} url={urls[current] ?? null} onFile={(url) => setUrls((u) => ({ ...u, [current]: url }))} onError={onError} />
      {/* below the clip, so the two pictures stay on screen */}
      {!hosted.length && <Height db={db} onError={onError} />}
    </main>
  )
}
