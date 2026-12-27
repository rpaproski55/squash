import { FEATURES } from '../features'
import { getSwingPoint } from '../content/swingPoints'
import { getSkill } from '../content/skills'
import { focusList } from '../data/focus'
import { todayPick } from '../data/today'
import { useAllDrillResults, useMatches, usePlayerLevel, useSwings } from '../data/hooks'
import { CourtStage } from '../ui/CourtStage'
import { href } from '../ui/router'

/*
 * One answer to "what do I work on today?", and one button to go and do it.
 * Everything else has its own tab (docs/PRODUCT_BRIEF.md, section 13).
 */
export function Today() {
  const results = useAllDrillResults()
  const matches = useMatches()
  const swings = useSwings()
  const [level] = usePlayerLevel()
  const now = Date.now()
  const items = focusList({ matches: FEATURES.matches ? matches : [], results, level, now })
  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
  // undefined until read, so a drill never flashes up before the review's point
  const pick = swings && todayPick({ swings: FEATURES.swingReview ? swings : [], items, results, now })
  const skillId = pick?.from === 'swing' ? getSwingPoint(pick.point.id).skillId : pick?.item.area.skillId
  const skill = skillId ? getSkill(skillId) : undefined

  return (
    <div className="screen stack" style={{ paddingTop: 20, gap: 20 }}>
      <header className="stack" style={{ gap: 4 }}>
        <span className="eyebrow">{date}</span>
        <h1 className="title-xl">Work on this today</h1>
      </header>

      {pick && (
        <article className="card flush">
          {skill && <CourtStage setId={skill.sceneId} compact />}
          <div className="stack" style={{ padding: 18, gap: 16 }}>
            <div>
              <h2 className="title-l">{pick.from === 'swing' ? pick.point.title : pick.item.area.name}</h2>
              <p className="focus-reason">
                {pick.from === 'swing'
                  ? `From your swing on ${new Date(pick.review.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
                  : pick.item.reason}
              </p>
              {pick.from === 'drill' && !skill && <p className="muted small" style={{ marginTop: 8 }}>{pick.item.area.tip}</p>}
            </div>
            {skill && <a className="btn btn-primary btn-block" href={href('practice')} style={{ textDecoration: 'none' }}>Practise it</a>}
            {pick.from === 'swing' && (
              <a className="btn btn-ghost btn-block" href={href('swing', pick.review.id)} style={{ textDecoration: 'none' }}>See my swing</a>
            )}
          </div>
        </article>
      )}

      {pick?.from === 'drill' && items.length > 1 && (
        <section className="section">
          <h2 className="section-title">After that</h2>
          <ul className="history">
            {items.slice(1).map((i) => <li key={i.area.id}><span><b>{i.area.name}</b><br /><span className="faint">{i.reason}</span></span></li>)}
          </ul>
        </section>
      )}
    </div>
  )
}
