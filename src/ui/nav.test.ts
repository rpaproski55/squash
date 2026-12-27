import { describe, expect, it } from 'vitest'
import { FEATURES } from '../features'
import { tabOf, visibleTabs } from './nav'

describe('visibleTabs', () => {
  it('hides the Levels tab when its switch is off', () => {
    expect(visibleTabs({ ...FEATURES, levelsTab: false, swingReview: true }).map((t) => t.id)).toEqual(['', 'swing', 'practice', 'progress'])
  })

  it('shows Levels before Progress when it is on', () => {
    expect(visibleTabs({ ...FEATURES, levelsTab: true, swingReview: true }).map((t) => t.label)).toEqual(['Today', 'Swing review', 'Practice', 'Levels', 'Progress'])
  })

  it('hides Swing review when its switch is off', () => {
    expect(visibleTabs({ ...FEATURES, swingReview: false }).map((t) => t.id)).not.toContain('swing')
  })
})

describe('tabOf', () => {
  it('keeps every screen inside its own journey', () => {
    expect(tabOf('')).toBe('')
    expect(tabOf('swing')).toBe('swing')
    expect(tabOf('film')).toBe('swing')
    expect(tabOf('skill')).toBe('practice')
    expect(tabOf('levels', { ...FEATURES, levelsTab: false })).toBe('progress')
    expect(tabOf('levels', { ...FEATURES, levelsTab: true })).toBe('levels')
  })
})
