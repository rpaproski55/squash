import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openFile, show, type Attempt } from './openVideo'

/** A video that behaves as told, for each source it is given. */
function fake(act: (v: Record<string, unknown>, src: string) => void, play: () => Promise<void> = async () => {}) {
  const v: Record<string, unknown> = { src: '', readyState: 0, videoWidth: 0, videoHeight: 0, error: null, play, pause: vi.fn() }
  v.load = () => {
    Object.assign(v, { readyState: 0, videoWidth: 0, error: null })
    act(v, v.src as string)
  }
  return v as unknown as HTMLVideoElement
}
const opens = (v: Record<string, unknown>) => Object.assign(v, { readyState: 4, videoWidth: 1920, videoHeight: 1080 })
const refuse = () => Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' }))
const file = { size: 1000 } as File

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:clip', revokeObjectURL: () => {} })
  vi.stubGlobal('FileReader', class {
    result = 'data:clip'
    onload = () => {}
    readAsDataURL() { queueMicrotask(() => this.onload()) }
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const settle = async <T>(p: Promise<T>) => {
  await vi.advanceTimersByTimeAsync(60_000)
  return p
}

describe('opening a video', () => {
  it('is open once there is a picture, and stops it playing', async () => {
    const video = fake(opens)
    expect(await settle(show(video, 'link', 'x'))).toMatchObject({ ended: 'open', size: '1920x1080' })
    expect(video.pause).toHaveBeenCalled()
  })
  it('asks for a tap when the phone will not play without one', async () => {
    expect(await settle(show(fake(() => {}, refuse), 'link', 'x'))).toMatchObject({ ended: 'needs-tap', error: 'NotAllowedError' })
  })
  it('does not ask for a tap when the picture came anyway', async () => {
    expect(await settle(show(fake(opens, refuse), 'link', 'x'))).toMatchObject({ ended: 'open' })
  })
  it('says so when nothing ever comes', async () => {
    expect(await settle(show(fake(() => {}), 'link', 'x'))).toMatchObject({ ended: 'stalled' })
  })
  it('tries a copy when the link fails, and notes both', async () => {
    const notes: Attempt[] = []
    const video = fake((v, src) => (src.startsWith('data:') ? opens(v) : Object.assign(v, { error: { code: 4, message: 'no' } })))
    expect((await settle(openFile(video, file, (a) => notes.push(a)))).ended).toBe('open')
    expect(notes.map((n) => [n.how, n.ended])).toEqual([['link', 'error'], ['copy', 'open']])
  })
  it('does not copy a very large file', async () => {
    const video = fake((v) => Object.assign(v, { error: { code: 4, message: 'no' } }))
    const notes: Attempt[] = []
    await settle(openFile(video, { size: 1e9 } as File, (a) => notes.push(a)))
    expect(notes).toHaveLength(1)
  })
})
