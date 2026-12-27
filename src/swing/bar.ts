/** The pass bar (design "The pass bar") and the record it prints. */
import { unsureAt } from './sure'
import { KEY_POSITIONS, PARTS, type Angle, type Judgement, type KeyPosition, type Swing } from './types'

export const SWING_BAR = { clips: 3, mySwing: 2, frames: 2, clipsInTime: 2, sureWrong: 0 } as const
/** Round 2 gate: these must all be in time. Ready and recovery are fuzzier, so they are only held to (c). */
export const STRICT_POSITIONS: readonly KeyPosition[] = ['backswing', 'contact', 'follow']
/** A position marked sure and further out than this many frames counts as a wrong sure part. */
export const SURE_EVENT_FRAMES: Record<KeyPosition, number> = { ready: 15, backswing: 6, contact: 6, follow: 6, recovery: 15 }
export const LOOSE_MARKING_CM = 8

export interface ClipReport {
  clip: string
  angle: Angle | 'unusable'
  answer?: Judgement['isMine']
  /** Claude's frame minus the owner's, per position. */
  errorsFrames: Partial<Record<KeyPosition, number>>
  errorsMs: Partial<Record<KeyPosition, number>>
  positionsInTime: number
  inTime: boolean
  sureWrong: string[]
  /** Parts drawn solid at the five positions, of 30: with few, (c) has little to catch. */
  solid: number
  pick?: Judgement['pick']
  quality?: Swing['quality']
  looseMarking: boolean
  complete: boolean
}

export interface SwingReport {
  result: 'pass' | 'fail' | 'incomplete'
  mySwing: number
  clipsInTime: number
  sureWrong: number
  clips: ClipReport[]
}

const complete = (j: Judgement | undefined, needPositions: boolean) =>
  !!j?.isMine && KEY_POSITIONS.every((k) => j.wrong?.[k] !== undefined && (!needPositions || j.positions?.[k] !== undefined))

function clipReport(s: Swing, j: Judgement | undefined): ClipReport {
  const errorsFrames: ClipReport['errorsFrames'] = {}
  const errorsMs: ClipReport['errorsMs'] = {}
  const sureWrong: string[] = []
  const hit = new Set<KeyPosition>()
  let solid = 0
  for (const k of KEY_POSITIONS) {
    const event = s.events[k]
    const own = j?.positions?.[k]
    if (own !== undefined) {
      const d = event.frame - own
      errorsFrames[k] = d
      errorsMs[k] = Math.round((s.frameTimes[event.frame] - s.frameTimes[own]) * 1000)
      if (Math.abs(d) <= SWING_BAR.frames) hit.add(k)
      if (event.sure && Math.abs(d) > SURE_EVENT_FRAMES[k]) sureWrong.push(`${k}: timing`)
    }
    const unsure = unsureAt(s.sure, event.t)
    solid += PARTS.length - unsure.size
    for (const part of j?.wrong?.[k] ?? []) if (PARTS.includes(part) && !unsure.has(part)) sureWrong.push(`${k}: ${part}`)
  }
  return {
    clip: s.clip,
    angle: s.angle,
    answer: j?.isMine,
    errorsFrames,
    errorsMs,
    positionsInTime: hit.size,
    inTime: STRICT_POSITIONS.every((k) => hit.has(k)),
    sureWrong,
    solid,
    pick: j?.pick,
    quality: s.quality,
    looseMarking: (s.quality.passDiffCm ?? 0) > LOOSE_MARKING_CM,
    complete: complete(j, true),
  }
}

/**
 * First round only. `unusable` lists clips that failed the camera gate and got
 * no replacement: they keep their place in the three and count as a "no".
 */
export function report(swings: Swing[], judgements: Judgement[], unusable: string[] = []): SwingReport {
  const first = judgements.filter((j) => j.round === 'first')
  const clips: ClipReport[] = swings
    .filter((s) => s.round === 'first' && !unusable.includes(s.clip))
    .map((s) => clipReport(s, first.find((j) => j.clip === s.clip)))
  for (const clip of unusable) {
    clips.push({ clip, angle: 'unusable', answer: 'no', errorsFrames: {}, errorsMs: {}, positionsInTime: 0, inTime: false, sureWrong: [], solid: 0, looseMarking: false, complete: true })
  }
  clips.sort((a, b) => a.clip.localeCompare(b.clip))
  const mySwing = clips.filter((c) => c.answer === 'yes').length
  const clipsInTime = clips.filter((c) => c.inTime).length
  const sureWrong = clips.reduce((n, c) => n + c.sureWrong.length, 0)
  const done = clips.length >= SWING_BAR.clips && clips.every((c) => c.complete)
  const passed = mySwing >= SWING_BAR.mySwing && clipsInTime >= SWING_BAR.clipsInTime && sureWrong <= SWING_BAR.sureWrong
  return { result: !done ? 'incomplete' : passed ? 'pass' : 'fail', mySwing, clipsInTime, sureWrong, clips }
}

export interface FixLine { clip: string; answer?: Judgement['isMine']; sureWrong: number }

/** The separate "after fixes" line. It never changes the result. */
export function afterFixes(swings: Swing[], judgements: Judgement[]): FixLine[] {
  return swings
    .filter((s) => s.round === 'fix')
    .map((s) => {
      const j = judgements.find((x) => x.round === 'fix' && x.clip === s.clip)
      return { clip: s.clip, answer: j?.isMine, sureWrong: clipReport(s, j).sureWrong.length }
    })
    .sort((a, b) => a.clip.localeCompare(b.clip))
}

const NAMES: Record<Angle | 'unusable', string> = {
  behind: 'Straight behind (A)',
  'behind-right': 'Behind right (A)',
  side: 'Side-on (B)',
  unusable: 'Unusable clip',
}

/** The committed record: counts and errors only, never notes or anything personal. */
export function recordMarkdown(r: SwingReport, fixes: FixLine[] = []): string {
  const rows = r.clips.map((c) => {
    const frames = KEY_POSITIONS.map((k) => c.errorsFrames[k] ?? '–').join(' / ')
    const ms = KEY_POSITIONS.map((k) => c.errorsMs[k] ?? '–').join(' / ')
    const q = c.quality
    const quality = q ? `${q.courtErrorPx === null ? 'guessed' : `${q.courtErrorPx.toFixed(1)} px`}, ${q.passDiffCm === null ? 'not measured' : `${q.passDiffCm.toFixed(1)} cm`}, ${q.fitErrorCm.toFixed(1)} cm${c.looseMarking ? ' (marking too loose to trust)' : ''}` : '–'
    const pick = c.pick === 'own' ? 'picked own' : c.pick === 'stock' ? 'picked stock' : c.pick === 'unsure' ? "can't tell" : '–'
    return `| ${c.clip} | ${NAMES[c.angle]} | ${c.answer ?? '–'} | ${frames} | ${ms} | ${c.positionsInTime} of 5 | ${c.sureWrong.join(', ') || 'none'} | ${c.solid} of 30 | ${pick} | ${quality} |`
  })
  const behind = r.clips.filter((c) => c.angle === 'behind' || c.angle === 'behind-right')
  const side = r.clips.filter((c) => c.angle === 'side')
  const group = (name: string, g: ClipReport[]) =>
    `- ${name}: "yes" on ${g.filter((c) => c.answer === 'yes').length} of ${g.length}, in time on ${g.filter((c) => c.inTime).length} of ${g.length}.`
  return [
    `**Result: ${r.result}**`,
    '',
    `- (a) "That's my swing" on ${r.mySwing} of ${SWING_BAR.clips} clips (needs ${SWING_BAR.mySwing}).`,
    `- (b) Backswing, contact and follow-through all in time on ${r.clipsInTime} of ${SWING_BAR.clips} clips (needs ${SWING_BAR.clipsInTime}).`,
    `- (c) Sure parts that were wrong: ${r.sureWrong} (needs ${SWING_BAR.sureWrong}).`,
    group('Behind angles together (spec angle A)', behind),
    ...(side.length ? [group('Side-on (spec angle B)', side)] : []),
    '',
    'Positions are in the order ready / backswing / contact / follow-through / recovery. Errors are Claude minus owner.',
    'Quality is court error, gap between the two marking passes, and fit error.',
    '',
    '| Clip | Angle | Answer | Frames | ms | In time | Sure but wrong | Drawn solid | Which is yours | Quality |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...rows,
    '',
    fixes.length
      ? `After fixes (does not change the result): ${fixes.map((f) => `${f.clip} ${f.answer ?? 'not judged'}, ${f.sureWrong} sure-but-wrong`).join('; ')}.`
      : 'After fixes: no fix round yet.',
    '',
  ].join('\n')
}
