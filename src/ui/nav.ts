import { FEATURES, type Features } from '../features'

export const TABS = [
  { id: '', label: 'Today', icon: 'home' },
  { id: 'levels', label: 'Levels', icon: 'ladder' },
  { id: 'progress', label: 'Progress', icon: 'chart' },
]

/** The tabs to show: the Levels tab only when its feature switch is on. */
export function visibleTabs(f: Features = FEATURES) {
  return TABS.filter((t) => t.id !== 'levels' || f.levelsTab)
}
