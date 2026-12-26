import { describe, expect, it } from 'vitest'
import { fitSwing } from './fit'
import { partsSure, unsureAt, type JointCheck } from './sure'
import { synthetic } from './synthetic'
import { PARTS, type Joint, type Part, type SureKey } from './types'

const good: JointCheck = { seen: true, passCm: 1, fitCm: 1 }
const withOne = (joint: Joint, bad: Partial<JointCheck>) => partsSure((j) => (j === joint ? { ...good, ...bad } : good))
const unsureParts = (r: Record<Part, boolean>) => PARTS.filter((p) => !r[p])

describe('sure parts', () => {
  it('is all sure when every joint is', () => expect(unsureParts(partsSure(() => good))).toEqual([]))
  it('is unsure when the passes disagree', () => expect(unsureParts(withOne('elbowL', { passCm: 7 }))).toEqual(['offArm']))
  it('is unsure when a joint is blurred', () => expect(unsureParts(withOne('kneeR', { seen: false }))).toEqual(['legs']))
  it('is unsure when the fit is poor', () => expect(unsureParts(withOne('handR', { fitCm: 9 }))).toEqual(['hitArm', 'racquet']))

  it('does not ask for a second look at what only one pass can see', () => {
    expect(unsureParts(withOne('racquetHead', { passCm: Infinity }))).toEqual(['racquet'])
    expect(unsureParts(withOne('racquetHead', { passCm: Infinity, singleSource: true }))).toEqual([])
    expect(unsureParts(withOne('racquetHead', { fitCm: 9, singleSource: true }))).toEqual(['racquet'])
  })

  it('is unsure in the gap beside an unsure frame', () => {
    const all = partsSure(() => good)
    const keys: SureKey[] = [{ t: 0, sure: all }, { t: 0.1, sure: withOne('head', { seen: false }) }, { t: 0.2, sure: all }, { t: 0.3, sure: all }]
    expect([...unsureAt(keys, 0)]).toEqual([])
    expect([...unsureAt(keys, 0.05)]).toEqual(['head'])
    expect([...unsureAt(keys, 0.15)]).toEqual(['head'])
    expect([...unsureAt(keys, 0.25)]).toEqual([])
    expect([...unsureAt(keys, -1)]).toEqual([])
    expect([...unsureAt(keys, 1)]).toEqual([])
    expect(unsureAt([], 0).size).toBe(PARTS.length)
  })

  it('comes through the fit: blurred marks make the part unsure', () => {
    const s = synthetic({ angle: 'side', noiseCm: 0.5, hidden: 0, courtNoisePx: 0 })
    for (const pass of s.marks.passes) for (const f of pass) f.joints.head.seen = 'blurred'
    const swing = fitSwing(s.info, s.marks, 1.75)
    expect(swing.sure.every((k) => !k.sure.head)).toBe(true)
    expect(swing.sure.filter((k) => k.sure.torso).length).toBeGreaterThan(swing.sure.length / 2)
  })
})
