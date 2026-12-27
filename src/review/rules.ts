/** What code enforces on the coaching, whatever Claude says. */
import type { PointId } from '../content/swingPoints'
import { getSwingPoint } from '../content/swingPoints'
import type { KeyPosition, Part } from '../swing/types'
import { median } from './frames'
import type { Metrics } from './metrics'
import type { CoachPoint, Coaching, Confidence } from './reader'

/** A measured point needs this many of the player's own swings, and to be this much worse than their usual. */
export const OWN_BASELINE = 3
export const WORSE_BY = 0.3

/** The parts of the picture a point is read from. */
const RESTS_ON: Record<PointId, Part[]> = {
  'prep-late': ['hitArm', 'racquet'],
  'contact-behind': ['hitArm', 'legs'],
  'contact-cramped': ['hitArm', 'torso'],
  'base-high': ['legs'],
  'head-moves': ['head'],
  'finish-wrap': ['hitArm'],
  'recover-slow': [],
}
const MEASURE: Partial<Record<PointId, (m: Metrics) => number | null>> = { 'head-moves': (m) => m.headCm, 'recover-slow': (m) => m.backToTs }
const RANK: Record<Confidence, number> = { low: 0, medium: 1, high: 2 }
const cap = (c: Confidence, most: Confidence): Confidence => (RANK[c] > RANK[most] ? most : c)

export interface RuleInput {
  /** Which parts were made out at each moment. Null when there is no replay to judge by. */
  sureAt: ((moment: KeyPosition) => Record<Part, boolean>) | null
  /** Tracker and Claude put the hitting arm in the same place at contact. */
  armAgrees: boolean
  metrics: Metrics
  /** The player's earlier swings. */
  history: Metrics[]
}

export function enforce(coaching: Coaching, { sureAt, armAgrees, metrics, history }: RuleInput): Coaching {
  const agrees = (id: PointId) => {
    const read = MEASURE[id]!
    const now = read(metrics)
    const usual = history.map(read).filter((v): v is number => v !== null)
    return now !== null && usual.length >= OWN_BASELINE && now >= median(usual) * (1 + WORSE_BY)
  }
  const points = coaching.points.flatMap((p): CoachPoint[] => {
    if (getSwingPoint(p.id).measured && !agrees(p.id)) return []
    if (p.moment === 'contact' && !armAgrees && RESTS_ON[p.id].includes('hitArm')) return []
    if (p.id === 'base-high' && metrics.knee === 'deep') return []
    let confidence = p.confidence
    const sure = sureAt?.(p.moment)
    if (!sure || RESTS_ON[p.id].some((part) => !sure[part])) confidence = 'low'
    // from behind, how far forward the ball is met can't be seen well
    if (p.id === 'contact-behind') confidence = cap(confidence, 'medium')
    if (p.id === 'base-high' && metrics.knee !== 'tall') confidence = cap(confidence, 'medium')
    return [{ ...p, confidence }]
  })
  return { ...coaching, points }
}
