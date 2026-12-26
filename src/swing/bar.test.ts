import { describe, expect, it } from 'vitest'
import { afterFixes, recordMarkdown, report } from './bar'
import { PARTS, KEY_POSITIONS, type Judgement, type Part, type Swing } from './types'

const FRAMES = [10, 40, 60, 80, 90]
const allSure = Object.fromEntries(PARTS.map((p) => [p, true])) as Record<Part, boolean>

const swing = (clip: string, round: Swing['round'] = 'first'): Swing => ({
  clip,
  round,
  angle: clip === 'c1' ? 'behind' : clip === 'c2' ? 'behind-right' : 'side',
  events: Object.fromEntries(KEY_POSITIONS.map((k, i) => [k, { frame: FRAMES[i], t: (FRAMES[i] - 60) / 60, sure: true }])) as Swing['events'],
  sure: [{ t: -1, sure: allSure }, { t: 1, sure: allSure }],
  quality: { courtErrorPx: 2, passDiffCm: 3, fitErrorCm: 4 },
  frameTimes: Array.from({ length: 120 }, (_, i) => i / 60),
}) as unknown as Swing

const judge = (clip: string, o: Partial<Judgement> & { off?: number[] } = {}): Judgement => ({
  clip,
  round: 'first',
  isMine: 'yes',
  positions: Object.fromEntries(KEY_POSITIONS.map((k, i) => [k, FRAMES[i] - (o.off?.[i] ?? 0)])),
  wrong: Object.fromEntries(KEY_POSITIONS.map((k) => [k, []])),
  ...o,
})

const swings = [swing('c1'), swing('c2'), swing('c3')]
const good = [judge('c1'), judge('c2'), judge('c3', { isMine: 'partly', off: [9, 9, 9, 0, 0] })]

describe('pass bar', () => {
  it('passes with yes on two, timing on two and nothing sure that was wrong', () => {
    const r = report(swings, good)
    expect(r).toMatchObject({ result: 'fail', sureWrong: 2 }) // 9 frames out: wrong for backswing and contact, not for ready
    expect(report(swings, [good[0], good[1], judge('c3', { isMine: 'partly', off: [5, 5, 5, 0, 0] })]).result).toBe('pass')
  })

  it('fails on (a) alone', () => {
    const r = report(swings, [judge('c1'), judge('c2', { isMine: 'partly' }), judge('c3', { isMine: 'no' })])
    expect(r).toMatchObject({ result: 'fail', mySwing: 1, clipsInTime: 3, sureWrong: 0 })
  })

  it('fails on (b) alone', () => {
    const late = [0, 3, 0, 0, 0]
    const r = report(swings, [judge('c1', { off: late }), judge('c2', { off: late }), judge('c3')])
    expect(r).toMatchObject({ result: 'fail', mySwing: 3, clipsInTime: 1, sureWrong: 0 })
  })

  it('fails on (c) alone', () => {
    const wrong = { ...judge('c1').wrong, contact: ['legs' as Part] }
    const r = report(swings, [judge('c1', { wrong }), judge('c2'), judge('c3')])
    expect(r).toMatchObject({ result: 'fail', mySwing: 3, clipsInTime: 3, sureWrong: 1 })
  })

  it('needs backswing, contact and follow-through all in time', () => {
    for (const off of [[0, 3, 0, 0, 0], [0, 0, 3, 0, 0], [0, 0, 0, 3, 0]]) {
      const r = report(swings, [judge('c1', { off }), judge('c2'), judge('c3')])
      expect(r.clips[0]).toMatchObject({ positionsInTime: 4, inTime: false })
    }
  })

  it('holds ready and recovery only to half a second', () => {
    const near = report(swings, [judge('c1', { off: [15, 0, 0, 0, -15] }), judge('c2'), judge('c3')])
    expect(near).toMatchObject({ result: 'pass', sureWrong: 0 })
    expect(near.clips[0]).toMatchObject({ inTime: true })
    const far = report(swings, [judge('c1', { off: [16, 0, 0, 0, -16] }), judge('c2'), judge('c3')])
    expect(far.clips[0].sureWrong).toEqual(['ready: timing', 'recovery: timing'])
  })

  it('is incomplete until all three are judged', () => {
    expect(report(swings, good.slice(0, 2)).result).toBe('incomplete')
    expect(report(swings.slice(0, 2), good.slice(0, 2)).result).toBe('incomplete')
    expect(report(swings, [good[0], good[1], { clip: 'c3', round: 'first', isMine: 'yes' }]).result).toBe('incomplete')
  })

  it('counts an unusable clip as a no', () => {
    const r = report(swings.slice(0, 2), good.slice(0, 2), ['c3'])
    expect(r).toMatchObject({ result: 'pass', mySwing: 2 })
    expect(r.clips[2]).toMatchObject({ answer: 'no', inTime: false })
  })

  it('never lets a fix round turn a fail into a pass', () => {
    const firsts = [judge('c1', { isMine: 'no' }), judge('c2', { isMine: 'no' }), judge('c3')]
    const fixes = ['c1', 'c2'].map((c) => judge(c, { round: 'fix' }))
    const all = [...swings, swing('c1', 'fix'), swing('c2', 'fix')]
    const r = report(all, [...firsts, ...fixes])
    expect(r.result).toBe('fail')
    const after = afterFixes(all, [...firsts, ...fixes])
    expect(after.map((f) => f.answer)).toEqual(['yes', 'yes'])
    expect(recordMarkdown(r, after)).toContain('**Result: fail**')
  })

  it('says how much was drawn solid, so an empty (c) can be seen', () => {
    expect(report(swings, good).clips[0].solid).toBe(30)
    const faded = swings.map((s) => ({ ...s, sure: [] }))
    expect(report(faded, good).clips[0].solid).toBe(0)
  })

  it('leaves notes out of the record', () => {
    const md = recordMarkdown(report(swings, [judge('c1', { note: 'SECRET' }), good[1], good[2]]))
    expect(md).not.toContain('SECRET')
  })
})
