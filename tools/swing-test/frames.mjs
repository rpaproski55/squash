#!/usr/bin/env node
/*
 * Exact frames for the swing test. Frames are the clip's own, never resampled,
 * because the pass bar is two frames.
 *
 *   node tools/swing-test/frames.mjs probe <clip> <c1|c2|c3> <behind|behind-right|side>
 *   node tools/swing-test/frames.mjs all   <id> <startFrame> <endFrame>
 *   node tools/swing-test/frames.mjs crop  <id> <frame> <x> <y> <size>
 *   node tools/swing-test/frames.mjs sheet <id> <startFrame> <endFrame> <x> <y> <size>   every frame, numbered, for picking positions
 *   node tools/swing-test/frames.mjs match <id> <fingerprint.json>   ({ "time": s, "fingerprint": base64 })
 *   node tools/swing-test/frames.mjs host  <id>   a copy to publish beside the page, instead of match
 *
 * Everything goes to .video-test/swing/<id>/ (gitignored). Needs ffmpeg and ffprobe.
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'

const ROOT = process.env.SWING_DATA ?? resolve(import.meta.dirname, '..', '..', '.video-test', 'swing')
const MAX_SECONDS = 30
const MIN_FPS = 24
const FP_W = 64
const FP_H = 36

const fail = (msg) => { console.error(msg); process.exit(1) }
const run = (cmd, args, encoding = 'utf8') =>
  execFileSync(cmd, args, { encoding, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 })

const dirOf = (id) => join(ROOT, id)
const readInfo = (id) => {
  const file = join(dirOf(id), 'info.json')
  if (!existsSync(file)) fail(`Probe ${id} first.`)
  return JSON.parse(readFileSync(file, 'utf8'))
}
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n')
const clipOf = (id) => {
  const name = readdirSync(dirOf(id)).find((f) => /^clip\./.test(f))
  if (!name) fail(`No clip stored for ${id}.`)
  return join(dirOf(id), name)
}
const frameName = (n) => `f${String(n).padStart(5, '0')}.jpg`

function probe(clip, id, angle) {
  if (!existsSync(clip)) fail(`No such file: ${clip}`)
  if (!['c1', 'c2', 'c3'].includes(id) || !['behind', 'behind-right', 'side'].includes(angle)) fail('Usage: probe <clip> <c1|c2|c3> <behind|behind-right|side>')
  mkdirSync(dirOf(id), { recursive: true })
  // old frames and crops would be read as this clip's
  if (readdirSync(dirOf(id)).some((f) => /^clip\./.test(f))) fail(`${dirOf(id)} already holds a clip. Move that folder aside first.`)
  const copy = join(dirOf(id), `clip${extname(clip).toLowerCase() || '.mp4'}`)
  copyFileSync(clip, copy)
  const out = JSON.parse(run('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height:stream_side_data=rotation:frame=best_effort_timestamp_time:format=duration',
    '-of', 'json', copy,
  ]))
  const stream = out.streams?.[0]
  if (!stream) fail('No video stream found in that file.')
  const stamps = out.frames.map((f) => Number(f.best_effort_timestamp_time)).filter(Number.isFinite)
  if (stamps.length < 2) fail('Could not read the frame times.')
  const frameTimes = stamps.map((t) => Math.round((t - stamps[0]) * 1e6) / 1e6)
  const span = frameTimes[frameTimes.length - 1]
  const fps = Math.round(((frameTimes.length - 1) / span) * 100) / 100
  const duration = Number(out.format?.duration) || span + 1 / fps
  if (duration > MAX_SECONDS) fail(`This clip is ${Math.round(duration)} s long. Trim it to ${MAX_SECONDS} s or less.`)
  if (fps < MIN_FPS - 0.1) fail(`This clip is ${fps} fps. It needs at least ${MIN_FPS}.`)
  const rotation = Math.abs(Number(stream.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0))
  const turned = rotation % 180 === 90
  const info = {
    id, angle,
    width: turned ? stream.height : stream.width,
    height: turned ? stream.width : stream.height,
    fps, frameTimes, duration,
  }
  writeJson(join(dirOf(id), 'info.json'), info)
  console.log(`${id}: ${info.width}x${info.height}, ${fps} fps, ${frameTimes.length} frames, ${duration.toFixed(2)} s`)
}

function all(id, start, end) {
  const info = readInfo(id)
  const a = Math.max(0, Number(start))
  const b = Math.min(info.frameTimes.length - 1, Number(end))
  if (!Number.isInteger(a) || !Number.isInteger(b) || b < a) fail('Usage: all <id> <startFrame> <endFrame>')
  const dir = join(dirOf(id), 'frames')
  mkdirSync(dir, { recursive: true })
  run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', clipOf(id), '-vf', `select='between(n,${a},${b})'`,
    '-fps_mode', 'passthrough', '-q:v', '2', '-start_number', String(a), join(dir, 'f%05d.jpg')])
  console.log(`${b - a + 1} frames in ${dir}`)
}

function crop(id, frame, x, y, size) {
  const info = readInfo(id)
  const n = Number(frame)
  const source = join(dirOf(id), 'frames', frameName(n))
  if (!existsSync(source)) all(id, n, n)
  const s = Math.round(Math.min(Number(size), info.width, info.height))
  const clamp = (v, max) => Math.round(Math.min(max, Math.max(0, v)))
  const box = { frame: n, x: clamp(Number(x), info.width - s), y: clamp(Number(y), info.height - s), size: s }
  if (![box.x, box.y, box.size].every(Number.isFinite)) fail('Usage: crop <id> <frame> <x> <y> <size>')
  const dir = join(dirOf(id), 'crops')
  mkdirSync(dir, { recursive: true })
  const out = join(dir, frameName(n))
  run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', source, '-vf',
    `crop=${s}:${s}:${box.x}:${box.y},scale=1000:1000:flags=lanczos,drawgrid=w=100:h=100:t=1:c=white@0.25`, '-q:v', '2', out])
  // the crop actually used, so marks are converted with the right numbers
  const file = join(dirOf(id), 'crops.json')
  const crops = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []
  writeJson(file, [...crops.filter((c) => c.frame !== n), box].sort((p, q) => p.frame - q.frame))
  console.log(`${out}  (x ${box.x}, y ${box.y}, size ${box.size})`)
}

/** Contact sheets of every frame in a range, so no position is picked between frames nobody looked at. */
function sheet(id, start, end, x, y, size) {
  const info = readInfo(id)
  const a = Math.max(0, Number(start))
  const b = Math.min(info.frameTimes.length - 1, Number(end))
  const s = Math.round(Math.min(Number(size), info.width, info.height))
  const clamp = (v, max) => Math.round(Math.min(max, Math.max(0, v)))
  const [left, top] = [clamp(Number(x), info.width - s), clamp(Number(y), info.height - s)]
  if (![a, b, s, left, top].every(Number.isInteger) || b < a) fail('Usage: sheet <id> <startFrame> <endFrame> <x> <y> <size>')
  const dir = join(dirOf(id), 'sheets')
  mkdirSync(dir, { recursive: true })
  const name = `s${String(a).padStart(5, '0')}`
  run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', clipOf(id), '-vf',
    `select='between(n,${a},${b})',crop=${s}:${s}:${left}:${top},scale=400:400,drawtext=text='%{eif\\:n+${a}\\:d}':x=6:y=6:fontsize=28:fontcolor=yellow:box=1:boxcolor=black,tile=5x4`,
    '-fps_mode', 'passthrough', '-q:v', '2', join(dir, `${name}-%02d.jpg`)])
  console.log(`${Math.ceil((b - a + 1) / 20)} sheet(s) of frames ${a} to ${b}: ${join(dir, name)}-*.jpg`)
}

/** Zero mean, unit spread, so brightness and contrast differences do not count. */
function normalise(bytes) {
  const mean = bytes.reduce((s, v) => s + v, 0) / bytes.length
  const spread = Math.sqrt(bytes.reduce((s, v) => s + (v - mean) ** 2, 0) / bytes.length) || 1
  return Array.from(bytes, (v) => (v - mean) / spread)
}

function match(id, file) {
  const info = readInfo(id)
  const tap = JSON.parse(readFileSync(file, 'utf8'))
  const want = normalise(Buffer.from(tap.fingerprint, 'base64'))
  if (want.length !== FP_W * FP_H) fail('That fingerprint is the wrong size.')
  const near = info.frameTimes.map((t, n) => ({ t, n })).filter(({ t }) => Math.abs(t - tap.time) <= 0.25)
  if (!near.length) fail('The tapped time is outside the clip.')
  const [a, b] = [near[0].n, near[near.length - 1].n]
  const raw = run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', clipOf(id), '-vf',
    `select='between(n,${a},${b})',scale=${FP_W}:${FP_H}:flags=area,format=gray`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-'], null)
  const size = FP_W * FP_H
  const diffs = near.map(({ n }, i) => {
    const got = normalise(raw.subarray(i * size, (i + 1) * size))
    return { n, d: got.reduce((s, v, k) => s + Math.abs(v - want[k]), 0) / size }
  })
  const best = diffs.reduce((p, q) => (q.d < p.d ? q : p))
  const far = diffs.filter((x) => Math.abs(x.n - best.n) >= 5)
  if (!far.length || best.d >= 0.8 * Math.min(...far.map((x) => x.d))) {
    fail(`No clear match (best ${best.d.toFixed(4)}). Ask the owner to tap the shot again, on a frame where they are moving.`)
  }
  info.offset = Math.round((tap.time - info.frameTimes[best.n]) * 1e6) / 1e6
  writeJson(join(dirOf(id), 'info.json'), info)
  console.log(`Tapped frame is ${best.n}. Offset (browser - ffmpeg) ${info.offset.toFixed(4)} s.`)
}

/**
 * An H.264 copy that any phone plays, with the same frames at the same times. No
 * B-frames, so the browser's clock starts where ffmpeg's does: the offset is 0
 * and the owner has no frame to tap.
 */
function host(id) {
  const info = readInfo(id)
  const out = join(dirOf(id), 'host.mp4')
  run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', clipOf(id), '-map', '0:v:0', '-an',
    '-vf', "scale='min(1280,iw)':-2", '-c:v', 'libx264', '-bf', '0', '-g', '15', '-crf', '23', '-pix_fmt', 'yuv420p',
    '-fps_mode', 'passthrough', '-enc_time_base', '-1', '-movflags', '+faststart', out])
  const stamps = run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'frame=best_effort_timestamp_time', '-of', 'csv=p=0', out])
    .split('\n').map((l) => parseFloat(l)).filter(Number.isFinite)
  if (stamps.length !== info.frameTimes.length) fail(`The copy has ${stamps.length} frames, the clip ${info.frameTimes.length}.`)
  const drift = Math.max(...stamps.map((t, i) => Math.abs(t - info.frameTimes[i])))
  if (Math.abs(stamps[0]) > 0.001 || drift > 0.002) fail(`The copy's frame times differ (start ${stamps[0]} s, up to ${drift.toFixed(4)} s).`)
  info.offset = 0
  writeJson(join(dirOf(id), 'info.json'), info)
  console.log(`${out}: ${stamps.length} frames, same times. Publish as clips/${id}.mp4 and set clips/${id} { "video": "./clips/${id}.mp4", "angle": "${info.angle}", "duration": ${info.duration.toFixed(3)} }.`)
}

const [cmd, ...args] = process.argv.slice(2)
const commands = { probe: [probe, 3], all: [all, 3], crop: [crop, 5], sheet: [sheet, 6], match: [match, 2], host: [host, 1] }
if (!commands[cmd] || args.length !== commands[cmd][1]) fail('Usage: frames.mjs probe|all|crop|sheet|match|host … (see the top of the file)')
try {
  commands[cmd][0](...args)
} catch (e) {
  fail(e.code === 'ENOENT' && e.path?.startsWith('ff') ? `${e.path} was not found. Install ffmpeg.` : String(e.stderr || e.message))
}
