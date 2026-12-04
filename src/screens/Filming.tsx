import { FILMING } from '../content/filming'
import { Icon } from '../ui/Icon'
import { href } from '../ui/router'

/** The court from behind the back wall, with the phone on the glass. */
function FilmDiagram() {
  return (
    <svg viewBox="0 0 320 170" role="img" aria-label="The court seen from above, with the phone on the glass behind the back wall, centred" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <rect x="60" y="10" width="200" height="130" rx="6" fill="var(--floor)" stroke="var(--floor-edge)" strokeWidth="3" />
      <rect x="60" y="10" width="200" height="8" fill="var(--wall)" stroke="var(--floor-edge)" />
      <line x1="60" y1="78" x2="260" y2="78" stroke="var(--court-line)" strokeWidth="2" />
      <line x1="160" y1="78" x2="160" y2="140" stroke="var(--court-line)" strokeWidth="2" />
      <rect x="60" y="78" width="40" height="36" fill="none" stroke="var(--court-line)" strokeWidth="2" />
      <rect x="220" y="78" width="40" height="36" fill="none" stroke="var(--court-line)" strokeWidth="2" />
      <text x="160" y="40" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--ink-3)">FRONT WALL</text>
      <rect x="60" y="140" width="200" height="4" fill="var(--ink-3)" opacity="0.5" />
      <path d="M160 156 L100 62 M160 156 L220 62" stroke="var(--accent)" strokeWidth="2" strokeDasharray="4 4" fill="none" />
      <rect x="146" y="148" width="28" height="16" rx="4" fill="var(--accent)" />
      <circle cx="160" cy="156" r="4" fill="var(--accent-ink)" />
      <text x="160" y="124" textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--ink-3)">BACK WALL (GLASS)</text>
    </svg>
  )
}

export function Filming() {
  return (
    <div>
      <div className="topbar">
        <a className="icon-btn" href={href()} aria-label="Back to today"><Icon name="back" /></a>
        <span className="title-m">How to film</span>
      </div>

      <div className="screen stack" style={{ gap: 20 }}>
        <header className="stack" style={{ gap: 6 }}>
          <div className="row"><span className="tag">In testing</span></div>
          <h1 className="title-xl">How to film a clip</h1>
          <p className="muted">{FILMING.intro}</p>
        </header>

        <div className="card"><FilmDiagram /></div>

        <section className="card">
          <ol className="cue-list">
            {FILMING.tips.map((t, i) => (
              <li key={t.title} className="cue">
                <span className="cue-num">{i + 1}</span>
                <div><b>{t.title}</b><span>{t.detail}</span></div>
              </li>
            ))}
          </ol>
        </section>

        <section className="section">
          <h2 className="section-title">Avoid</h2>
          <ul className="muted small" style={{ margin: 0, paddingLeft: 20, display: 'grid', gap: 4 }}>
            {FILMING.avoid.map((a) => <li key={a}>{a}</li>)}
          </ul>
        </section>
      </div>
    </div>
  )
}
