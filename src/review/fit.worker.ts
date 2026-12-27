/** The fit takes seconds: off the main thread, so the page stays alive. */
import { fitSwing } from '../swing/fit'
import type { Camera } from '../anim/types'
import type { ClipInfo, Marks } from '../swing/types'

export interface FitRequest { info: ClipInfo; marks: Marks; height: number; /** Set when the court could not be read. */ guessed?: Camera }

const scope = self as unknown as { onmessage: (e: MessageEvent<FitRequest>) => void; postMessage: (m: unknown) => void }
scope.onmessage = ({ data }) => {
  try {
    scope.postMessage({ swing: fitSwing(data.info, data.marks, data.height, { pullFeet: true, guessed: data.guessed }) })
  } catch (e) {
    scope.postMessage({ error: e instanceof Error ? e.message : String(e) })
  }
}
