/** A 64 x 36 greyscale of the frame on screen, so ffmpeg can find the same frame. */
export function fingerprint(video: HTMLVideoElement): string {
  const W = 64
  const H = 36
  const K = 10
  const canvas = document.createElement('canvas')
  canvas.width = W * K
  canvas.height = H * K
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  let bytes = ''
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let sum = 0
      for (let j = 0; j < K; j++) {
        for (let i = 0; i < K; i++) {
          const o = ((y * K + j) * canvas.width + x * K + i) * 4
          sum += 0.299 * px[o] + 0.587 * px[o + 1] + 0.114 * px[o + 2]
        }
      }
      bytes += String.fromCharCode(Math.round(sum / (K * K)))
    }
  }
  return btoa(bytes)
}
