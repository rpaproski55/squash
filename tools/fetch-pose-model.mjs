#!/usr/bin/env node
/*
 * Puts the body tracker's files where a page build can copy them. Not committed.
 *
 *   node tools/fetch-pose-model.mjs [outDir] [--full]     (default: .pose-model/)
 *
 * The WASM comes from the pinned npm package, the model from Google's public
 * bucket. Both are checked against a pinned SHA-256. --full adds the lighter
 * model, for timing it beside the heavy one. The models are saved as .wasm, a
 * file type every host serves; they are not WebAssembly.
 */
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const args = process.argv.slice(2)
const out = args.find((a) => !a.startsWith('--')) ?? join(root, '.pose-model')
const MODELS = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker'
const WASM = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')

const FILES = [
  { name: 'vision_wasm_internal.js', from: WASM, sha: '67b4ad679449712b3711f2979a580f893980e05e6ccec74c89149094387ed8b4' },
  { name: 'vision_wasm_internal.wasm', from: WASM, sha: '19a52123f13011bc106556d5c40f5deda922e01220ebb9acca9b2c7292bd0122' },
  { name: 'pose_landmarker_heavy.wasm', from: `${MODELS}/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task`, sha: '64437af838a65d18e5ba7a0d39b465540069bc8aae8308de3e318aad31fcbc7b' },
  ...(args.includes('--full')
    ? [{ name: 'pose_landmarker_full.wasm', from: `${MODELS}/pose_landmarker_full/float16/1/pose_landmarker_full.task`, sha: '5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1' }]
    : []),
]

const shaOf = (bytes) => createHash('sha256').update(bytes).digest('hex')

mkdirSync(out, { recursive: true })
for (const f of FILES) {
  const to = join(out, f.name)
  if (existsSync(to) && shaOf(readFileSync(to)) === f.sha) continue
  if (f.from === WASM) copyFileSync(join(WASM, f.name), to)
  else {
    const res = await fetch(f.from)
    if (!res.ok) throw new Error(`${f.name}: ${res.status} from ${f.from}`)
    writeFileSync(to, Buffer.from(await res.arrayBuffer()))
  }
  const got = shaOf(readFileSync(to))
  if (got !== f.sha) throw new Error(`${f.name} is not the pinned file (sha256 ${got}). Nothing should use it.`)
  console.log(`${f.name} ready`)
}
