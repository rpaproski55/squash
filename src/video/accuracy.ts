import type { RatedClip } from './types'

/*
 * How often the owner's ratings say the coaching was right, and whether that
 * clears the bar for the feasibility test (handoffs/video-coaching/design.md,
 * sections 3.6 and 5.2). Pure; only type imports, so Node can run it with
 * type stripping (tools/video-test/score.ts).
 */

/** Pass bar for the feasibility test. Change numbers here only. */
export const PASS_BAR = {
  minClips: 3,
  /** Fewer findings than this and the round is inconclusive: film more clips. */
  minFindings: 8,
  /** Share of findings rated right or partly right. */
  rightOrPartly: 0.75,
  /** Share of findings rated fully right. */
  right: 0.4,
  /** Share of findings whose moments show the claim (yes = 1, partly = 0.5, no = 0). */
  moments: 0.8,
  /** High-confidence findings rated wrong. */
  maxHighConfidenceWrong: 0,
  /** nothing-clear or unusable verdicts the owner disagreed with. */
  maxDisagreedVerdicts: 1,
} as const

export interface AccuracyReport {
  clips: number
  usableClips: number
  findings: number
  right: number
  partly: number
  wrong: number
  /** Shares in 0–1; null when findings is 0. */
  rightOrPartlyShare: number | null
  rightShare: number | null
  momentsShare: number | null
  highConfidenceWrong: number
  disagreedVerdicts: number
  /** By confidence: how often each level was right or partly right (calibration). */
  byConfidence: Record<'high' | 'medium' | 'low', { findings: number; rightOrPartly: number }>
  result: 'pass' | 'fail' | 'inconclusive'
  /** One line per bar that was missed, or why it is inconclusive. */
  reasons: string[]
}

const pct = (x: number) => `${Math.round(x * 100)}%`

export function accuracy(clips: RatedClip[], bar: typeof PASS_BAR = PASS_BAR): AccuracyReport {
  const rated = clips.filter((c) => c.ratedAt)
  const usable = rated.filter((c) => c.analysis.verdict !== 'unusable')

  let right = 0, partly = 0, wrong = 0, momentsSum = 0, highConfidenceWrong = 0
  const byConfidence: AccuracyReport['byConfidence'] = {
    high: { findings: 0, rightOrPartly: 0 },
    medium: { findings: 0, rightOrPartly: 0 },
    low: { findings: 0, rightOrPartly: 0 },
  }
  for (const c of rated) {
    for (const r of c.ratings) {
      const finding = c.analysis.findings.find((f) => f.id === r.findingId)
      if (!finding) continue // a rating with no finding to attach to is ignored
      if (r.rating === 'right') right++
      else if (r.rating === 'partly') partly++
      else wrong++
      momentsSum += r.momentsCheck === 'yes' ? 1 : r.momentsCheck === 'partly' ? 0.5 : 0
      const b = byConfidence[finding.confidence]
      b.findings++
      if (r.rating !== 'wrong') b.rightOrPartly++
      else if (finding.confidence === 'high') highConfidenceWrong++
    }
  }
  const findings = right + partly + wrong
  const disagreedVerdicts = rated.filter((c) => c.analysis.verdict !== 'findings' && c.verdictAgree === false).length

  const rightOrPartlyShare = findings ? (right + partly) / findings : null
  const rightShare = findings ? right / findings : null
  const momentsShare = findings ? momentsSum / findings : null

  const reasons: string[] = []
  let result: AccuracyReport['result']
  if (usable.length < bar.minClips || findings < bar.minFindings) {
    result = 'inconclusive'
    if (usable.length < bar.minClips) reasons.push(`Only ${usable.length} usable clips rated (needs ${bar.minClips}): film more clips`)
    if (findings < bar.minFindings) reasons.push(`Only ${findings} findings rated (needs ${bar.minFindings}): film more clips`)
  } else {
    if (rightOrPartlyShare! < bar.rightOrPartly) reasons.push(`Right or partly right ${pct(rightOrPartlyShare!)} (needs ${pct(bar.rightOrPartly)})`)
    if (rightShare! < bar.right) reasons.push(`Fully right ${pct(rightShare!)} (needs ${pct(bar.right)})`)
    if (momentsShare! < bar.moments) reasons.push(`Moments show the claim ${pct(momentsShare!)} (needs ${pct(bar.moments)})`)
    if (highConfidenceWrong > bar.maxHighConfidenceWrong) reasons.push(`${highConfidenceWrong} high-confidence findings rated wrong (allowed ${bar.maxHighConfidenceWrong})`)
    if (disagreedVerdicts > bar.maxDisagreedVerdicts) reasons.push(`${disagreedVerdicts} nothing-clear or unusable verdicts disagreed with (allowed ${bar.maxDisagreedVerdicts})`)
    result = reasons.length ? 'fail' : 'pass'
  }

  return {
    clips: rated.length, usableClips: usable.length, findings, right, partly, wrong,
    rightOrPartlyShare, rightShare, momentsShare, highConfidenceWrong, disagreedVerdicts,
    byConfidence, result, reasons,
  }
}

const share = (x: number | null) => (x === null ? 'n/a' : pct(x))

export function formatReport(r: AccuracyReport, bar: typeof PASS_BAR = PASS_BAR): string {
  const rows: [string, string, string][] = [
    ['Clips (usable)', `${r.clips} (${r.usableClips})`, `${bar.minClips}+ usable`],
    ['Findings rated', String(r.findings), `${bar.minFindings}+`],
    ['Right', `${r.right} (${share(r.rightShare)})`, `${pct(bar.right)}+`],
    ['Partly right', String(r.partly), ''],
    ['Wrong', String(r.wrong), ''],
    ['Right or partly right', share(r.rightOrPartlyShare), `${pct(bar.rightOrPartly)}+`],
    ['Moments show the claim', share(r.momentsShare), `${pct(bar.moments)}+`],
    ['High-confidence wrong', String(r.highConfidenceWrong), `${bar.maxHighConfidenceWrong} at most`],
    ['Verdicts disagreed with', String(r.disagreedVerdicts), `${bar.maxDisagreedVerdicts} at most`],
  ]
  const calibration = (['high', 'medium', 'low'] as const).map((k) => {
    const b = r.byConfidence[k]
    return `| ${k} | ${b.findings} | ${b.findings ? pct(b.rightOrPartly / b.findings) : 'n/a'} |`
  })
  return [
    '| Measure | This round | Bar |',
    '|---|---|---|',
    ...rows.map(([a, b, c]) => `| ${a} | ${b} | ${c} |`),
    '',
    '| Confidence | Findings | Right or partly right |',
    '|---|---|---|',
    ...calibration,
    '',
    `**Result: ${r.result}**`,
    ...r.reasons.map((x) => `- ${x}`),
  ].join('\n')
}
