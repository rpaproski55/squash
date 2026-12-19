import { describe, expect, it } from 'vitest'
import { FEATURES } from '../features'
import { visibleTabs } from './nav'

describe('visibleTabs', () => {
  it('hides the Levels tab when its switch is off', () => {
    const ids = visibleTabs({ ...FEATURES, levelsTab: false }).map((t) => t.id)
    expect(ids).not.toContain('levels')
    expect(ids).toEqual(['', 'progress'])
  })

  it('shows Today, Levels, Progress in order when it is on', () => {
    expect(visibleTabs({ ...FEATURES, levelsTab: true }).map((t) => t.label)).toEqual(['Today', 'Levels', 'Progress'])
  })
})
