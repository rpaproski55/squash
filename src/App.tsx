import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { useCallback, useState } from 'react'
import { getDrill } from './content/skills'
import { useDrillResults } from './data/hooks'
import { DevSwing } from './screens/DevSwing'
import { Levels } from './screens/Levels'
import { Practice } from './screens/Practice'
import { Progress } from './screens/Progress'
import { SkillScreen } from './screens/SkillScreen'
import { SwingNew } from './screens/SwingNew'
import { SwingReviewScreen } from './screens/SwingReview'
import { Today } from './screens/Today'
import { FEATURES } from './features'
import { Filming } from './screens/Filming'
import { Icon } from './ui/Icon'
import { LogSheet, Toast, type LogMode } from './ui/LogSheet'
import { tabOf, visibleTabs } from './ui/nav'
import { href, useRoute } from './ui/router'

export function App() {
  const route = useRoute()
  const [log, setLog] = useState<{ mode: LogMode; drillId: string } | null>(null)
  const logDrill = log?.drillId ?? null
  const setLogDrill = (drillId: string) => setLog({ mode: 'drill', drillId })
  const logSession = (mode: LogMode) => setLog({ mode: FEATURES.matches ? mode : 'drill', drillId: 'drive-streak' })
  const [toast, setToast] = useState<{ message: string; celebrate: boolean } | null>(null)
  const drill = getDrill(logDrill ?? 'drive-streak')!
  const results = useDrillResults(drill.id)
  /** A review in progress is lost by leaving it, so the tabs step aside. */
  const [busy, setBusy] = useState(false)
  const clearToast = useCallback(() => setToast(null), [])

  const [first = '', second] = route
  let screen
  if (first === 'skill' && second) screen = <SkillScreen id={second} onLog={setLogDrill} />
  else if (first === 'dev' && second === 'swing') screen = <DevSwing />
  else if (first === 'film') screen = <Filming />
  else if (first === 'swing' && (!second || second === 'new')) screen = <SwingNew key={second} again={second === 'new'} onBusy={setBusy} />
  else if (first === 'swing' && second) screen = <SwingReviewScreen id={second} onLog={setLogDrill} />
  else if (first === 'practice') screen = <Practice onLog={setLogDrill} onLogSession={logSession} />
  else if (first === 'levels') screen = <Levels />
  else if (first === 'progress') screen = <Progress />
  else screen = <Today />

  const activeTab = tabOf(first)

  return (
    <MotionConfig reducedMotion="user">
      <div className="app">
        <AnimatePresence mode="wait" initial={false}>
          <motion.main
            key={route.join('/')}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
          >
            {screen}
          </motion.main>
        </AnimatePresence>
      </div>

      <div className="tabbar" hidden={busy}>
        <nav aria-label="Main">
          {visibleTabs().map((t) => (
            <a key={t.id} className="tab" href={href(t.id)} aria-current={activeTab === t.id ? 'page' : undefined}>
              <Icon name={t.icon} size={24} />
              {t.label}
            </a>
          ))}
        </nav>
      </div>

      <LogSheet
        drill={drill}
        results={results}
        open={log !== null}
        mode={log?.mode ?? 'drill'}
        onMode={(mode) => setLog((l) => (l ? { ...l, mode } : l))}
        onClose={() => setLog(null)}
        onSaved={(message, celebrate) => setToast({ message, celebrate })}
      />
      <Toast message={toast?.message ?? null} celebrate={toast?.celebrate ?? false} onDone={clearToast} />
    </MotionConfig>
  )
}
