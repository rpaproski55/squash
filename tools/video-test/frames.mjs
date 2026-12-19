#!/usr/bin/env node
/*
 * Frame extractor for the video coaching feasibility test.
 *
 *   node tools/video-test/frames.mjs probe  <clip>
 *   node tools/video-test/frames.mjs sheets <clip>
 *   node tools/video-test/frames.mjs zoom   <clip> <start> <end> [fps]
 *
 * Output goes to .video-test/<clipId>/ (gitignored). Needs ffmpeg and ffprobe
 * (macOS: brew install ffmpeg). No other dependencies.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, extname, join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..', '..', '.video-test')
const MAX_CLIP_SECONDS = 180
const SHEET_FPS = 3
const SHEET_TILES = 9 // 3 x 3
const SHEET_SECONDS = SHEET_TILES / SHEET_FPS
const ZOOM_MAX_SECONDS = 4
const ZOOM_MAX_FRAMES = 40
const ZOOM_DEFAULT_FPS = 10

const fail = (msg) => { console.error(msg); process.exit(1) }

function run(cmd, args) {
  try {
    return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 })
  } catch (e) {
    if (e.code === 'ENOENT') fail(`${cmd} was not found. Install it: \`brew install ffmpeg\``)
    const detail = String(e.stderr ?? e.message).trim().split('\n').slice(-6).join('\n')
    throw new Error(`${cmd} failed:\n${detail}`)
  }
}

const mmss = (s) => {
  const m = Math.floor(s / 60)
  const rest = s - m * 60
  return `${m}:${rest.toFixed(1).padStart(4, '0')}`
}

/** File name without extension, lowercased, non-alphanumerics to "-". */
const slug = (clipPath) => basename(clipPath, extname(clipPath)).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'clip'

/**
 * The folder id for a clip. The same file always gets the same id; a different
 * file with the same name gets -2, -3, ... (checked against the source path
 * stored in probe.json).
 */
function clipIdFor(clipPath) {
  const abs = resolve(clipPath)
  const base = slug(abs)
  for (let n = 1; ; n++) {
    const id = n === 1 ? base : `${base}-${n}`
    const probeFile = join(ROOT, id, 'probe.json')
    if (!existsSync(probeFile)) return id
    try {
      if (JSON.parse(readFileSync(probeFile, 'utf8')).source === abs) return id
    } catch { /* unreadable probe: treat as taken */ }
  }
}

function probe(clipPath) {
  if (!existsSync(clipPath)) fail(`No such file: ${clipPath}`)
  run('ffmpeg', ['-version'])
  const out = JSON.parse(run('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height,r_frame_rate:format=duration',
    '-of', 'json', clipPath,
  ]))
  const stream = out.streams?.[0]
  if (!stream) fail('No video stream found in that file.')
  const seconds = Number(out.format?.duration)
  if (!Number.isFinite(seconds) || seconds <= 0) fail('Could not read the clip length.')
  if (seconds > MAX_CLIP_SECONDS) fail(`This clip is ${Math.round(seconds)} s long. Trim it to 90 seconds or less (limit ${MAX_CLIP_SECONDS} s).`)
  const [num, den] = String(stream.r_frame_rate).split('/').map(Number)
  const info = {
    clipId: clipIdFor(clipPath),
    source: resolve(clipPath),
    seconds: Math.round(seconds * 100) / 100,
    width: stream.width,
    height: stream.height,
    fps: den ? Math.round((num / den) * 100) / 100 : num,
  }
  const dir = join(ROOT, info.clipId)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'probe.json'), JSON.stringify(info, null, 2) + '\n')
  return info
}

/** Loads probe.json for the clip, probing first if needed. */
function ensureProbe(clipPath) {
  const id = clipIdFor(clipPath)
  const file = join(ROOT, id, 'probe.json')
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : probe(clipPath)
}

const hasFilter = (name) => {
  try { return new RegExp(`\\b${name}\\b`).test(run('ffmpeg', ['-hide_banner', '-filters'])) } catch { return false }
}

function sheets(clipPath) {
  const info = ensureProbe(clipPath)
  const dir = join(ROOT, info.clipId, 'sheets')
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })

  const stamp = "drawtext=text='%{pts\\:hms}':x=6:y=6:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=4"
  const chain = (withStamp) => [`fps=${SHEET_FPS}`, 'scale=640:-2', ...(withStamp ? [stamp] : []), 'tile=3x3'].join(',')
  const extract = (withStamp) => run('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y', '-i', resolve(clipPath),
    '-vf', chain(withStamp), '-q:v', '3', '-fps_mode', 'vfr', '-start_number', '0', join(dir, 'sheet_%03d.jpg'),
  ])
  let stamped = false
  if (hasFilter('drawtext')) {
    try { extract(true); stamped = true } catch { /* fall through to unstamped */ }
  }
  if (!stamped) extract(false)

  const files = readdirSync(dir).filter((f) => /^sheet_\d+\.jpg$/.test(f)).sort()
  const lines = files.map((f, i) => {
    const start = i * SHEET_SECONDS
    const end = Math.min(start + SHEET_SECONDS, info.seconds)
    return `${f}  ${mmss(start)}–${mmss(end)}  tiles left→right, top→bottom, every ${(1 / SHEET_FPS).toFixed(2)} s`
  })
  const note = stamped ? 'Each tile has its time burned in at the top left.' : 'No timestamps on the tiles (this ffmpeg has no drawtext): use the times below.'
  writeFileSync(join(dir, 'index.md'), `# Contact sheets for ${info.clipId}\n\n${note}\n\n${lines.join('\n')}\n`)
  return { dir, files: [...files.map((f) => join(dir, f)), join(dir, 'index.md')], count: files.length }
}

function zoom(clipPath, startArg, endArg, fpsArg) {
  const start = Number(startArg)
  const end = Number(endArg)
  const fps = fpsArg === undefined ? ZOOM_DEFAULT_FPS : Number(fpsArg)
  if (![start, end, fps].every(Number.isFinite) || start < 0 || fps <= 0) fail('Usage: zoom <clip> <start seconds> <end seconds> [fps]')
  if (end <= start) fail('The end must be after the start.')
  if (end - start > ZOOM_MAX_SECONDS + 1e-9) fail(`Window is ${(end - start).toFixed(1)} s; the limit is ${ZOOM_MAX_SECONDS} s per call. Ask for several windows instead.`)
  const frames = Math.ceil((end - start) * fps - 1e-9)
  if (frames > ZOOM_MAX_FRAMES) fail(`That would be ${frames} frames; the limit is ${ZOOM_MAX_FRAMES} per call. Lower the fps or shorten the window.`)

  const info = ensureProbe(clipPath)
  const dir = join(ROOT, info.clipId, 'zoom', `${start}-${end}`)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  run('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y', '-ss', String(start), '-i', resolve(clipPath), '-t', String(end - start),
    '-vf', `fps=${fps},scale='min(1280,iw)':-2`, '-q:v', '2', '-frames:v', String(frames), join(dir, 'f%03d.jpg'),
  ])
  const files = readdirSync(dir).filter((f) => /^f\d+\.jpg$/.test(f)).sort().map((f, i) => {
    const name = `t${(start + i / fps).toFixed(2).padStart(6, '0')}.jpg`
    renameSync(join(dir, f), join(dir, name))
    return join(dir, name)
  })
  return { dir, files, count: files.length }
}

function report({ dir, files, count }) {
  console.log(`Folder: ${dir}`)
  console.log(`${count} file(s):`)
  for (const f of files) console.log(`  ${f}`)
}

const [cmd, clip, ...rest] = process.argv.slice(2)
if (!['probe', 'sheets', 'zoom'].includes(cmd) || !clip) {
  fail('Usage:\n  frames.mjs probe  <clip>\n  frames.mjs sheets <clip>\n  frames.mjs zoom   <clip> <start> <end> [fps]')
}
try {
  if (cmd === 'probe') {
    const info = probe(clip)
    console.log(JSON.stringify(info, null, 2))
    console.log(`Written to ${join(ROOT, info.clipId, 'probe.json')}`)
  } else if (cmd === 'sheets') report(sheets(clip))
  else report(zoom(clip, ...rest))
} catch (e) {
  fail(e.message)
}
