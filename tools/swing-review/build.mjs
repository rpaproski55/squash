#!/usr/bin/env node
// The check page, ready to publish: .video-test/review/page/
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..', '..')
const run = (...args) => execFileSync(args[0], args.slice(1), { cwd: root, stdio: 'inherit' })
run('node', 'tools/fetch-pose-model.mjs', '--full')
run('npx', 'vite', 'build', '-c', 'tools/swing-review/vite.config.ts', '--logLevel', 'warn')
const madeUp = join(root, '.video-test', 'review', 'made-up.mp4')
if (!existsSync(madeUp)) run('node', 'tools/swing-review/made-up-clip.mjs', madeUp)
cpSync(madeUp, join(root, '.video-test', 'review', 'page', 'made-up.mp4'))
cpSync(join(root, '.pose-model'), join(root, '.video-test', 'review', 'page', 'pose'), { recursive: true })
