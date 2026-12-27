import { FEATURES } from '../features'
import { DRILLS, getSkill } from '../content/skills'
import type { Drill, LevelId } from '../content/types'
import type { DrillResult } from '../data/db'
import { summarise } from '../data/drillStats'
import { useAllDrillResults, usePlayerLevel } from '../data/hooks'
import { CourtStage } from '../ui/CourtStage'
import { Icon } from '../ui/Icon'
import type { LogMode } from '../ui/LogSheet'
import { href } from '../ui/router'

/** Do a drill, log the score. The lesson is one tap away for whoever wants it. */
export function Practice({ onLog, onLogSession }: { onLog: (drillId: string) => void; onLogSession: (mode: LogMode) => void }) {
  const results = useAllDrillResults()
  const [level] = usePlayerLevel()
  return (
    <div className="screen stack" style={{ paddingTop: 20, gap: 20 }}>
      <header className="stack" style={{ gap: 6 }}>
        <h1 className="title-xl">Practice</h1>
        <p className="muted">Do the drill on court, then log your best score.</p>
      </header>

      {DRILLS.map((d) => <DrillCard key={d.id} drill={d} results={results} level={level} onLog={onLog} />)}

      {FEATURES.matches && (
        <button className="btn btn-ghost btn-block" onClick={() => onLogSession('match')}><Icon name="plus" size={20} /> Log a match</button>
      )}
    </div>
  )
}

function DrillCard({ drill, results, level, onLog }: { drill: Drill; results: DrillResult[]; level: LevelId | null; onLog: (drillId: string) => void }) {
  const skill = getSkill(drill.skillId)
  return (
    <article className="card flush">
      <CourtStage setId={drill.sceneId} compact />
      <div className="stack" style={{ padding: 18, gap: 16 }}>
        <div>
          <h2 className="title-l">{drill.name}</h2>
          <p className="muted" style={{ marginTop: 4 }}>{drill.tagline}</p>
        </div>
        <ol className="cue-list" style={{ margin: '0 -12px' }}>
          {drill.setup.map((s, i) => (
            <li key={s} className="cue" style={{ padding: '6px 12px' }}><span className="cue-num">{i + 1}</span><span style={{ paddingTop: 3 }}>{s}</span></li>
          ))}
        </ol>
        <div className="stat-row two">
          {drill.sides.map((side) => {
            const s = summarise(drill, results, side, level)
            return (
              <div className="stat" key={side}>
                <b>{s.typical ?? '–'}</b>
                <span>{side === 'forehand' ? 'Forehand' : 'Backhand'}{s.typical === null ? ', no score yet' : `, typical${s.next ? ` · aim for ${s.next.target}` : ''}`}</span>
              </div>
            )
          })}
        </div>
        <button className="btn btn-primary btn-block" onClick={() => onLog(drill.id)}><Icon name="plus" size={20} /> Log a score</button>
        {skill && (
          <a className="btn btn-ghost btn-block" href={href('skill', skill.id)} style={{ textDecoration: 'none' }}>Watch the {skill.name.toLowerCase()} lesson</a>
        )}
      </div>
    </article>
  )
}
