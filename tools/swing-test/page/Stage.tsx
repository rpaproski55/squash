/** One mannequin on the court, drawn by the app's own renderer. */
import { useCallback, useEffect, useRef } from 'react'
import type { FrameState } from '../../../src/anim/render/types'
import type { Camera, FigurePose } from '../../../src/anim/types'
import { useStageCanvas } from '../../../src/ui/useStageCanvas'

interface Props {
  camera: Camera
  pose: FigurePose
  unsure?: FrameState['unsure']
  label: string
}

export function Stage({ camera, pose, unsure, label }: Props) {
  const latest = useRef<Props>({ camera, pose, unsure, label })
  latest.current = { camera, pose, unsure, label }
  const parts = useRef<ReturnType<typeof useStageCanvas> | null>(null)
  const redraw = useCallback(() => {
    const p = parts.current
    if (!p?.renderer.current || !p.colors.current) return
    const { camera, pose, unsure } = latest.current
    p.renderer.current.draw({ t: 0, tau: 0, camera, figures: [pose], colors: p.colors.current, size: p.size.current, unsure, faceUnknown: true })
  }, [])
  parts.current = useStageCanvas(redraw)
  useEffect(redraw)
  return <canvas ref={parts.current.canvasRef} role="img" aria-label={label} />
}
