/*
 * Prints the accuracy report for the feasibility test from the local ratings.
 *
 *   node --experimental-strip-types tools/video-test/score.ts        (Node 22.6 or newer)
 *   node --experimental-strip-types tools/video-test/score.ts --md   block to paste into feasibility.md
 *
 * Reads .video-test/record/*.json (gitignored; one RatedClip per clip).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { accuracy, formatReport } from '../../src/video/accuracy.ts'
import type { RatedClip } from '../../src/video/types.ts'

const dir = resolve(import.meta.dirname, '..', '..', '.video-test', 'record')
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []
const clips: RatedClip[] = files.map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')))
const rated = clips.filter((c) => c.ratedAt)
const report = accuracy(clips)
const unrated = clips.length - rated.length

const list = (xs: string[]) => [...new Set(xs)].join(', ') || 'none'

if (process.argv.includes('--md')) {
  const kinds = ['drill', 'rally', 'game', 'unknown'].map((k) => `${rated.filter((c) => c.analysis.kind === k).length} ${k}`).join(', ')
  console.log([
    `### Round, ${new Date().toISOString().slice(0, 10)}`,
    '',
    `- Model: ${list(rated.map((c) => c.analysis.model))}`,
    `- Prompt version: ${list(rated.map((c) => c.analysis.promptVersion))}`,
    `- Clips by kind: ${kinds}`,
    '',
    formatReport(report),
  ].join('\n'))
} else {
  console.log(`Records found: ${clips.length} (${rated.length} rated${unrated ? `, ${unrated} analysed but not rated yet` : ''})\n`)
  console.log(formatReport(report))
}
