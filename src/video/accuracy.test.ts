import { describe, expect, it } from 'vitest'
import { accuracy, formatReport, PASS_BAR } from './accuracy'
import type { Confidence, MomentsCheck, Rating, RatedClip } from './types'

type F = { rating: Rating; moments?: MomentsCheck; confidence?: Confidence }

let n = 0
function clip(findings: F[], opts: { verdict?: 'findings' | 'nothing-clear' | 'unusable'; verdictAgree?: boolean; rated?: boolean } = {}): RatedClip {
  const id = `c${++n}`
  const verdict = opts.verdict ?? 'findings'
  return {
    analysis: {
      schema: 1, clipId: id, clipSeconds: 60, view: 'behind', kind: 'rally', player: 'player in yellow', level: null,
      verdict,
      findings: findings.map((f, i) => ({
        id: `f${i + 1}`, areaId: 'straight-drive', title: 't', reason: 'r', moments: [{ t: 1, note: 'n' }], confidence: f.confidence ?? 'medium',
      })),
      cannotSee: [], model: 'm', promptVersion: 'abcd1234', framesSeen: { sheets: 1, zoom: 1 }, minutesTaken: 5, createdAt: '2026-12-04',
    },
    ratings: findings.map((f, i) => ({ findingId: `f${i + 1}`, rating: f.rating, momentsCheck: f.moments ?? 'yes' })),
    verdictAgree: opts.verdictAgree,
    ratedAt: opts.rated === false ? '' : '2026-12-04',
  }
}
const times = (k: number, f: F): F[] => Array.from({ length: k }, () => f)
/** Spreads a flat list of findings over three clips (3 + 3 + the rest). */
const round = (all: F[]) => [clip(all.slice(0, 3)), clip(all.slice(3, 6)), clip(all.slice(6))]

const PASSING: F[] = [...times(5, { rating: 'right' }), ...times(2, { rating: 'partly' }), { rating: 'wrong' }]

describe('accuracy', () => {
  it('empty input is inconclusive and says why', () => {
    const r = accuracy([])
    expect(r.result).toBe('inconclusive')
    expect(r.reasons.join(' ')).toMatch(/clips/)
    expect(r.reasons.join(' ')).toMatch(/findings/)
    expect(r.rightOrPartlyShare).toBeNull()
  })

  it('passes on 5 right, 2 partly, 1 wrong over 3 clips', () => {
    const r = accuracy(round(PASSING))
    expect(r.result).toBe('pass')
    expect(r.rightOrPartlyShare).toBe(0.875)
    expect(r.rightShare).toBe(0.625)
    expect(r.momentsShare).toBe(1)
    expect(r.reasons).toEqual([])
  })

  it('fails with a rounded reason at 4 right, 1 partly, 3 wrong', () => {
    const r = accuracy(round([...times(4, { rating: 'right' }), { rating: 'partly' }, ...times(3, { rating: 'wrong' })]))
    expect(r.result).toBe('fail')
    expect(r.reasons).toContain('Right or partly right 63% (needs 75%)')
  })

  it('8 partly and 0 right fails on the fully-right bar only', () => {
    const r = accuracy(round(times(8, { rating: 'partly' })))
    expect(r.result).toBe('fail')
    expect(r.reasons).toHaveLength(1)
    expect(r.reasons[0]).toMatch(/^Fully right 0%/)
  })

  it('moments: 4 yes and 4 no is 0.5 and fails; partly counts half', () => {
    const half = accuracy(round([...times(4, { rating: 'right', moments: 'yes' }), ...times(4, { rating: 'right', moments: 'no' })]))
    expect(half.momentsShare).toBe(0.5)
    expect(half.result).toBe('fail')
    expect(half.reasons).toHaveLength(1)
    expect(half.reasons[0]).toMatch(/^Moments show the claim 50%/)
    const partlyMoments = accuracy(round(times(8, { rating: 'right', moments: 'partly' })))
    expect(partlyMoments.momentsShare).toBe(0.5)
  })

  it('one high-confidence wrong finding fails an otherwise passing round', () => {
    const all = [...times(7, { rating: 'right' as Rating }), { rating: 'wrong' as Rating, confidence: 'high' as Confidence }]
    const r = accuracy(round(all))
    expect(r.rightOrPartlyShare).toBe(0.875)
    expect(r.highConfidenceWrong).toBe(1)
    expect(r.result).toBe('fail')
    expect(r.reasons).toHaveLength(1)
  })

  it('two disagreed nothing-clear verdicts fail; one is fine', () => {
    const base = round(PASSING)
    const nothing = (agree: boolean) => clip([], { verdict: 'nothing-clear', verdictAgree: agree })
    expect(accuracy([...base, nothing(false)]).result).toBe('pass')
    const r = accuracy([...base, nothing(false), nothing(false)])
    expect(r.disagreedVerdicts).toBe(2)
    expect(r.result).toBe('fail')
    expect(r.reasons).toHaveLength(1)
    expect(accuracy([...base, nothing(true), nothing(true)]).result).toBe('pass')
  })

  it('an unusable clip counts in clips, not usableClips; two usable clips are inconclusive', () => {
    const r = accuracy([clip(times(4, { rating: 'right' })), clip(times(4, { rating: 'right' })), clip([], { verdict: 'unusable', verdictAgree: true })])
    expect(r.clips).toBe(3)
    expect(r.usableClips).toBe(2)
    expect(r.result).toBe('inconclusive')
    expect(r.disagreedVerdicts).toBe(0)
    expect(accuracy([clip([], { verdict: 'unusable', verdictAgree: false })]).disagreedVerdicts).toBe(1)
  })

  it('ignores unrated clips and unrated findings', () => {
    const rated = round(PASSING)
    const unrated = clip(times(3, { rating: 'wrong' }), { rated: false })
    const half = clip(times(2, { rating: 'right' }))
    half.ratings = [half.ratings[0]] // the second finding has no rating
    const r = accuracy([...rated, unrated, half])
    expect(r.clips).toBe(4)
    expect(r.findings).toBe(9)
    expect(r.wrong).toBe(1)
  })

  it('counts findings per confidence level', () => {
    const r = accuracy([
      clip([{ rating: 'right', confidence: 'high' }, { rating: 'wrong', confidence: 'low' }, { rating: 'partly', confidence: 'low' }]),
      clip([{ rating: 'right', confidence: 'medium' }]),
    ])
    expect(r.byConfidence).toEqual({
      high: { findings: 1, rightOrPartly: 1 },
      medium: { findings: 1, rightOrPartly: 1 },
      low: { findings: 2, rightOrPartly: 1 },
    })
  })

  it('formatReport shows the result word and whole-percent shares', () => {
    const text = formatReport(accuracy(round(PASSING)))
    expect(text).toContain('Result: pass')
    expect(text).toContain('88%') // 0.875 rounds to 88
    expect(text).toContain('63%')
    expect(text).toContain(`${Math.round(PASS_BAR.rightOrPartly * 100)}%`)
    expect(formatReport(accuracy([]))).toContain('Result: inconclusive')
  })
})
