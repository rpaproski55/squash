/** A small Levenberg-Marquardt least-squares solver with numeric derivatives. */

const STEP = 1e-4

const costOf = (r: number[]) => r.reduce((s, v) => s + v * v, 0)

/** Solve A x = b for a symmetric positive definite A (Cholesky). Null if it is not. */
function cholesky(A: number[][], b: number[]): number[] | null {
  const n = b.length
  const L = A.map(() => new Array<number>(n).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i][j]
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]
      if (i === j) {
        if (!(s > 0)) return null
        L[i][i] = Math.sqrt(s)
      } else L[i][j] = s / L[j][j]
    }
  }
  const y = new Array<number>(n)
  for (let i = 0; i < n; i++) {
    let s = b[i]
    for (let k = 0; k < i; k++) s -= L[i][k] * y[k]
    y[i] = s / L[i][i]
  }
  const x = new Array<number>(n)
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i]
    for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k]
    x[i] = s / L[i][i]
  }
  return x
}

export function solve(residuals: (p: number[]) => number[], start: number[], maxIter = 50): { p: number[]; cost: number } {
  let p = start.slice()
  let r = residuals(p)
  let cost = costOf(r)
  let lambda = 1e-3
  const n = p.length
  for (let iter = 0; iter < maxIter && cost > 1e-20; iter++) {
    const J: number[][] = [] // J[param][residual]
    for (let j = 0; j < n; j++) {
      const q = p.slice()
      q[j] += STEP
      const rq = residuals(q)
      J.push(rq.map((v, i) => (v - r[i]) / STEP))
    }
    const JTJ = J.map((a) => J.map((b) => a.reduce((s, v, i) => s + v * b[i], 0)))
    const g = J.map((a) => -a.reduce((s, v, i) => s + v * r[i], 0))
    let improved = false
    while (lambda < 1e9) {
      // the small constant keeps a parameter with no effect from making the system singular
      const A = JTJ.map((row, i) => row.map((v, k) => (i === k ? v + lambda * (v + 1e-6) : v)))
      const d = cholesky(A, g)
      if (d) {
        const q = p.map((v, i) => v + d[i])
        const rq = residuals(q)
        const c = costOf(rq)
        if (c < cost) {
          const gain = (cost - c) / cost
          p = q
          r = rq
          cost = c
          lambda = Math.max(1e-7, lambda / 4)
          improved = gain > 1e-9
          break
        }
      }
      lambda *= 8
    }
    if (!improved) break
  }
  return { p, cost }
}
