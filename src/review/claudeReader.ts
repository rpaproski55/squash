/** The Reader inside a Claude page: `claude.use('sample')`, on the player's own plan. */
import { getSwingPoint } from '../content/swingPoints'
import { QUARTERS } from './images'
import { atFps, CONTACT_SHIFT } from './moments'
import type { Metrics } from './metrics'
import coachText from './prompts/coach.md?raw'
import courtText from './prompts/court.md?raw'
import jointsText from './prompts/joints.md?raw'
import momentsText from './prompts/moments.md?raw'
import type { CoachCtx, JointCtx, MomentCtx, Reader } from './reader'
import { checkCoaching, checkCourt, checkJoints, checkMoments } from './validate'

interface Limits { images?: { maxCount: number } }
export interface Sample {
  json(input: string, options: { images: Blob[]; modelTier: 'complex'; cache: false; signal?: AbortSignal }): Promise<unknown>
  limits(): Promise<Limits>
}

/** FNV-1a: the same words give the same version. */
export function hash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16).padStart(8, '0')
}
export const promptVersion = hash([courtText, momentsText, jointsText, coachText].join('\n'))

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => String(values[key] ?? ''))

const KNEE_WORDS = { deep: 'deeply bent', medium: 'bent', tall: 'nearly straight' }
export function metricWords(m: Metrics): string {
  return [
    `- Forward swing: ${Math.round(m.forwardMs)} ms, give or take ${Math.round(m.frameMs)}.`,
    m.headCm === null ? '- Head movement: not measured.' : `- Head movement within 0.1 s of contact: ${m.headCm.toFixed(0)} cm.`,
    m.knee === null ? '- Front knee: not measured.' : `- Front knee at contact: ${KNEE_WORDS[m.knee]}.`,
    m.backToTs === null ? '- Back near the T: not in the clip.' : `- Back near the T: ${m.backToTs.toFixed(1)} s after contact.`,
  ].join('\n')
}

export const courtPrompt = (count: number) =>
  fill(courtText, {
    count,
    quarters: count > 1 ? `The others are quarters of it, enlarged, in this order: ${QUARTERS.slice(0, count - 1).join(', ')}. They overlap.` : '',
  })
export const momentPrompt = (c: MomentCtx) => fill(momentsText, { fps: Math.round(c.fps), tapped: c.tapped, shift: atFps(CONTACT_SHIFT, c.fps) })
export const jointPrompt = (c: JointCtx) => fill(jointsText, { count: c.frames.length, frames: c.frames.join(', ') })
export const coachPrompt = (c: CoachCtx) =>
  fill(coachText, {
    frames: c.frames.map((f) => `frame ${f.frame} (${f.label})`).join(', '),
    metrics: metricWords(c.metrics),
    unsure: c.unsure.length ? c.unsure.map((u) => `- ${u}`).join('\n') : '- Nothing.',
    previous: c.previous
      ? `\nLast time the main point was \`${c.previous}\` (${getSwingPoint(c.previous).title}). Say whether it is \`better\`, the \`same\`, or you \`cannot-tell\`, in \`previous\`, with the frame that shows it.\n`
      : '',
    previousShape: c.previous ? `, "previous": {"id": "${c.previous}", "verdict": "${['better', 'same', 'cannot-tell'].join(' | ')}", "frame": 34}` : '',
  })

const AT_ONCE = 3
const many = async <T, R>(items: T[], size: number, call: (part: T[], from: number) => Promise<R[]>): Promise<R[]> => {
  const out: R[] = []
  // a few at once: one by one is slow, and all together can run into a rate limit
  for (let i = 0; i < items.length; i += size * AT_ONCE) {
    const starts = Array.from({ length: AT_ONCE }, (_, k) => i + k * size).filter((from) => from < items.length)
    out.push(...(await Promise.all(starts.map((from) => call(items.slice(from, from + size), from)))).flat())
  }
  return out
}

export function claudeReader(sample: Sample, maxImages: number, signal?: AbortSignal): Reader {
  const ask = (prompt: string, images: Blob[]) => sample.json(prompt, { images, modelTier: 'complex', cache: false, signal })
  return {
    maxImages,
    // where few images are allowed, the enlarged quarters matter less than the whole
    court: async (images, ctx) => {
      const n = Math.min(images.length, maxImages)
      return checkCourt(await ask(courtPrompt(n), images.slice(0, n)), { ...ctx, regions: ctx.regions.slice(0, n) })
    },
    moments: async (sheets, ctx) => checkMoments(await ask(momentPrompt(ctx), sheets), ctx),
    joints: (crops, ctx) =>
      many(crops, maxImages, async (part, from) => {
        const c = { frames: ctx.frames.slice(from, from + part.length) }
        return checkJoints(await ask(jointPrompt(c), part), c)
      }),
    coach: async (crops, ctx) => {
      // the key moments come first in the list, but the coach sees the stills in time order
      const shown = ctx.frames.slice(0, maxImages).map((f, i) => ({ f, crop: crops[i] })).sort((a, b) => a.f.frame - b.f.frame)
      const c = { ...ctx, frames: shown.map((s) => s.f) }
      return checkCoaching(await ask(coachPrompt(c), shown.map((s) => s.crop)), c)
    },
  }
}

/** Null outside Claude, or where it cannot be shown pictures. */
export async function connect(): Promise<((signal: AbortSignal) => Reader) | null> {
  const claude = (globalThis as { claude?: { use(name: 'sample'): Promise<Sample | null> } }).claude
  const sample = (await claude?.use('sample').catch(() => null)) ?? null
  const limits = await sample?.limits().catch(() => null)
  const most = limits?.images?.maxCount
  return sample && most ? (signal) => claudeReader(sample, most, signal) : null
}
