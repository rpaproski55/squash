/**
 * What a swing review may say. Every point is one of the straight drive's
 * lesson cues (src/content/skills.ts), so every point leads somewhere.
 */
export const POINT_IDS = ['prep-late', 'contact-behind', 'contact-cramped', 'base-high', 'head-moves', 'finish-wrap', 'recover-slow'] as const
export type PointId = (typeof POINT_IDS)[number]

export interface SwingPoint {
  id: PointId
  title: string
  skillId: string
  /** Which of the skill's cues it is. */
  cue: number
  /** A FOCUS_AREAS id. */
  areaId: string
  drillId: string
  /** Raised only when the number agrees, not on Claude's judgement alone. */
  measured: boolean
}

const drive = { skillId: 'straight-drive', drillId: 'drive-streak' }

export const SWING_POINTS: SwingPoint[] = [
  { id: 'prep-late', title: 'Racquet back late', cue: 0, areaId: 'straight-drive', measured: false, ...drive },
  { id: 'contact-behind', title: 'Ball hit behind the front foot', cue: 1, areaId: 'straight-drive', measured: false, ...drive },
  { id: 'contact-cramped', title: 'Ball too close to the body', cue: 1, areaId: 'straight-drive', measured: false, ...drive },
  { id: 'base-high', title: 'Standing tall at contact', cue: 1, areaId: 'straight-drive', measured: false, ...drive },
  { id: 'head-moves', title: 'Head moving through contact', cue: 1, areaId: 'straight-drive', measured: true, ...drive },
  { id: 'finish-wrap', title: 'Finish wraps round the body', cue: 2, areaId: 'straight-drive', measured: false, ...drive },
  { id: 'recover-slow', title: 'Slow back to the T', cue: 4, areaId: 'movement-t', measured: true, ...drive },
]

export const getSwingPoint = (id: PointId) => SWING_POINTS.find((p) => p.id === id)!
