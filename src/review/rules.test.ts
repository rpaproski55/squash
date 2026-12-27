import { describe, expect, it } from 'vitest'
import type { PointId } from '../content/swingPoints'
import { PARTS, type KeyPosition, type Part } from '../swing/types'
import type { Metrics } from './metrics'
import type { Coaching } from './reader'
import { enforce, type RuleInput } from './rules'

const metrics: Metrics = { forwardMs: 130, frameMs: 33, headCm: 13, backToTs: 1.4, knee: 'tall' }
const all = (faded: Part[] = []) => Object.fromEntries(PARTS.map((p) => [p, !faded.includes(p)])) as Record<Part, boolean>
const input = (over: Partial<RuleInput> = {}): RuleInput => ({ sureAt: () => all(), armAgrees: true, metrics, history: [], ...over })
const said = (id: PointId, moment: KeyPosition = 'contact'): Coaching => ({
  points: [{ id, title: 't', reason: 'r', moment, frame: 1, confidence: 'high' }], notSeen: [], cannotTell: [],
})
const after = (id: PointId, over?: Partial<RuleInput>, moment?: KeyPosition) => enforce(said(id, moment), input(over)).points[0]?.confidence

describe('what code enforces on coaching', () => {
  it('leaves a point alone when what it rests on is solid', () => expect(after('prep-late', {}, 'backswing')).toBe('high'))
  it('a faded part makes it a guess', () => expect(after('prep-late', { sureAt: () => all(['racquet']) }, 'backswing')).toBe('low'))
  it('with no replay, everything is a guess', () => expect(after('finish-wrap', { sureAt: null }, 'follow')).toBe('low'))
  it('contact behind the foot is never "sure" from behind', () => expect(after('contact-behind')).toBe('medium'))
  it('nothing rests on the arm at contact when the two readings differ', () => {
    expect(after('contact-cramped', { armAgrees: false })).toBeUndefined()
    expect(after('base-high', { armAgrees: false })).toBe('high')
  })
  it('standing tall needs a knee that is not deeply bent', () => {
    expect(after('base-high', { metrics: { ...metrics, knee: 'deep' } })).toBeUndefined()
    expect(after('base-high', { metrics: { ...metrics, knee: null } })).toBe('medium')
  })
  it('a measured point needs three swings of your own, and to be 30% worse than usual', () => {
    const usual = { ...metrics, headCm: 10 }
    expect(after('head-moves')).toBeUndefined()
    expect(after('head-moves', { history: [usual, usual] })).toBeUndefined()
    expect(after('head-moves', { history: [usual, usual, usual] })).toBe('high')
    expect(after('head-moves', { history: [usual, usual, usual], metrics: { ...metrics, headCm: 12 } })).toBeUndefined()
    expect(after('recover-slow', { history: [usual, usual, usual] })).toBeUndefined()
  })
})
