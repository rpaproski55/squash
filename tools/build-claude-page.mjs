#!/usr/bin/env node
// The whole app as a private page inside Claude, ready to publish: dist-page/
// The installed build has no body tracker files, because a review needs Claude.
import { execFileSync } from 'node:child_process'
import { cpSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const run = (...args) => execFileSync(args[0], args.slice(1), { cwd: root, stdio: 'inherit' })
run('node', 'tools/fetch-pose-model.mjs')
run('npx', 'vite', 'build', '--mode', 'preview-page', '--outDir', 'dist-page', '--emptyOutDir', '--logLevel', 'warn')
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm', 'pose_landmarker_heavy.wasm']) cpSync(join(root, '.pose-model', f), join(root, 'dist-page', 'pose', f))
