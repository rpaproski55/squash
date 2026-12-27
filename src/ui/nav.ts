import { FEATURES, type Features } from '../features'

/** One tab per journey. Each does one job and works without the others. */
export const TABS = [
  { id: '', label: 'Today', icon: 'home' },
  { id: 'swing', label: 'Swing review', icon: 'camera' },
  { id: 'practice', label: 'Practice', icon: 'target' },
  { id: 'levels', label: 'Levels', icon: 'ladder' },
  { id: 'progress', label: 'Progress', icon: 'chart' },
]

/** The tabs to show: some only when their feature switch is on. */
export function visibleTabs(f: Features = FEATURES) {
  return TABS.filter((t) => (t.id !== 'levels' || f.levelsTab) && (t.id !== 'swing' || f.swingReview))
}

/** The tab a screen belongs to, from the first part of its route. */
export function tabOf(first: string, f: Features = FEATURES) {
  if (first === 'film') return 'swing'
  if (first === 'skill') return 'practice'
  if (first === 'levels' && !f.levelsTab) return 'progress'
  return TABS.some((t) => t.id === first) ? first : ''
}
