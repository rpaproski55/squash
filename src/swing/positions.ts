/** The five positions in words. The owner's page and Claude's marking guide use the same ones. */
import type { KeyPosition } from './types'

export const POSITION_NAMES: Record<KeyPosition, [name: string, definition: string]> = {
  ready: ['Ready', 'Walking back from contact, the first pause before the move to this ball.'],
  backswing: ['Backswing', 'The last moment before the racquet pushes forward into the ball. A loop that runs straight into the hit counts as the swing.'],
  contact: ['Contact', 'The ball is on the strings, or the nearest frame to it.'],
  follow: ['Follow-through', 'The end of the swing. The hitting hand has come round in front of the body and has slowed down.'],
  recovery: ['Recovery', 'The front foot first leaves the floor on the step that carries the body back to the T. A follow-through step does not count.'],
}
