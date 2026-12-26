/** The fit takes seconds: off the main thread, so the page stays alive. */
import { fitSwing } from '../swing/fit'
import type { ClipInfo, Marks } from '../swing/types'

export interface FitRequest { info: ClipInfo; marks: Marks; height: number }

const scope = self as unknown as { onmessage: (e: MessageEvent<FitRequest>) => void; postMessage: (m: unknown) => void }
scope.onmessage = ({ data }) => {
  try {
    scope.postMessage({ swing: fitSwing(data.info, data.marks, data.height, { pullFeet: true }) })
  } catch (e) {
    scope.postMessage({ error: e instanceof Error ? e.message : String(e) })
  }
}
