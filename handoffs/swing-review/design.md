Status: built · 2026-12-23 · builder (claude-sonnet-5-6); design by claude-opus-5-6, approved by the owner
2026-12-23

# Design: swing-review, the standalone swing test

Covers only the test the spec asks for before any in-app work: 3 clips, one
forehand straight drive each, replayed by the existing mannequin and judged by
the owner. Metrics, feedback and the in-app build are designed after a pass.

## Owner decisions (2026-12-23)

- **Where:** clips are uploaded to the project thread. Judging happens on a
  private page that plays the video from the owner's own device.
- **Which attempt counts:** the first. One fix round from the owner's notes
  follows and is recorded separately. It can never turn a fail into a pass.
- **Clips:** the owner has two back angles (straight behind, and behind from
  the right). The test uses one of each, plus **one new side-on clip** (spec
  angle B), because the spec requires both angles.

## Approach

**Claude marks, code solves.** Think of a tailor: Claude puts pins on the
photo, and the code cuts the cloth to fit the pins.

1. Claude marks court points once per clip. Code works out where the phone was.
2. Claude marks 16 joints on about 18 frames, twice, independently.
3. Code finds the pose that lands on those marks from that camera, and writes
   it as a normal `FigureClip`.
4. The existing solver and renderer play it, by default **from the clip's own
   camera position**, beside the video.

Rejected:
- *Claude writes the pose tracks directly* (yaw, lean, hand positions): nothing
  to check them against, and small errors in angles look like a different swing.
- *A pose-estimation library (MediaPipe and similar):* the owner chose Claude
  first. If Claude's marks fail, a library can replace step 2 only; steps 1, 3
  and 4 stay.
- *Retiming the stock forehand to the clip:* it would always look like a good
  drive, and would pass without showing the owner's swing.
- *Running on the owner's Mac:* the owner chose the thread.

### What a simulation showed

Before writing this, the approach was simulated: the stock forehand was
altered at random, seen through each camera, marked with random error, then
solved. No real footage was used, so read these as best-case numbers.

| Marking error per joint | Position error seen from the clip's camera | True 3D error, behind | True 3D error, side-on |
|---|---|---|---|
| 3 cm | 2.5 cm | 6 cm | 10 cm |
| 6 cm | 4.5 cm | 10 cm | 14 cm |
| 10 cm | 6.5 cm | 14 cm | 16 cm |

With no marks at all, the stock swing is about 15 cm off. What follows:

- **The replay is trustworthy from the clip's own angle, and a guess from any
  other.** So that angle is the default, it is the one judged, and other views
  say they are a guess.
- **At about 10 cm of marking error the marks add no 3D information.** So
  marking is measured (two passes) and reported.
- **Pinning planted feet to the floor matters most.** In the behind views it
  cut 3D error by about a third.
- **Smoothing between frames halves the wobble** (9 to 5 cm between key frames)
  and does not hurt accuracy. The simulated swings were smooth, so real gains
  will be smaller.

## Architecture

```
owner: trimmed clip ──upload──▶ thread ──▶ frames ──▶ Claude's marks (2 passes)
owner: page, pick same file, tap the shot ──db──▶      │
                                                calibrate ▶ fit ▶ checks ▶ freeze
page: mark 5 positions ▶ pick yours from two ▶ replay + verdict ◀──db── swing
                                                │
                                        score ▶ swing-test.md (numbers only)
```

- Pure logic: `src/swing/` (typechecked and unit tested; the app never imports
  it, so the app bundle does not change).
- Command line and page: `tools/swing-test/`.
- Everything personal: `.video-test/swing/` (already gitignored) and the
  private page's database. Never committed.

### Coordinates and time

- Court space and the clip frame are those in `src/anim/README.md`.
- Times are **real seconds from contact** (contact = 0). The stock clip runs in
  slowed scene time; this one does not.
- Joint marks are 0 to 1000 inside a square crop. Code converts them to full
  frame pixels with the stored crop. Claude never does that arithmetic.
- `L` and `R` are the player's own left and right, not the screen's.

### Types (`src/swing/types.ts`)

```ts
import type { Camera, FigureClip, Vec2 } from '../anim/types'

export type Angle = 'behind' | 'behind-right' | 'side'
export const KEY_POSITIONS = ['ready', 'backswing', 'contact', 'follow', 'recovery'] as const
export type KeyPosition = (typeof KEY_POSITIONS)[number]
export const JOINTS = ['head', 'shoulderL', 'shoulderR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR',
  'toeL', 'toeR', 'elbowL', 'handL', 'elbowR', 'handR', 'racquetHead'] as const
export type Joint = (typeof JOINTS)[number]
export type Seen = 'seen' | 'blurred' | 'hidden'

/** One joint, 0..1000 in the crop. Hidden joints have no position. */
export interface Mark { x?: number; y?: number; seen: Seen }
export interface FrameMarks { frame: number; joints: Record<Joint, Mark> }
export interface Crop { frame: number; x: number; y: number; size: number } // full-frame pixels, square

export interface ClipInfo {
  id: 'c1' | 'c2' | 'c3'; angle: Angle
  width: number; height: number; fps: number
  /** Presentation time of every frame, seconds, first frame = 0. */
  frameTimes: number[]
  duration: number
}
export interface CourtMark { point: string; x: number; y: number } // full-frame pixels
/** A foot stays on one spot between two frames, inclusive. */
export interface Plant { foot: 'L' | 'R'; from: number; to: number }

export interface Marks {
  clip: string; round: 'first' | 'fix'
  court: CourtMark[]
  events: Record<KeyPosition, { frame: number; seen: Seen }>
  plants: Plant[]
  crops: Crop[]
  passes: [FrameMarks[], FrameMarks[]]
}

export const PARTS = ['head', 'torso', 'legs', 'offArm', 'hitArm', 'racquet'] as const
export type Part = (typeof PARTS)[number]
export interface SureKey { t: number; sure: Record<Part, boolean> }

export interface Swing {
  clip: string; round: 'first' | 'fix'; angle: Angle
  figure: FigureClip
  anchor: { x: number; y: number }
  /** Player height / mannequin height. */
  scale: number
  camera: Camera
  /** Video time of contact, seconds. */
  contactTime: number
  events: Record<KeyPosition, { frame: number; t: number; sure: boolean }>
  sure: SureKey[]
  quality: { courtErrorPx: number; passDiffCm: number; fitErrorCm: number }
  frameTimes: number[]; duration: number
  model: string; frozenAt: string
}
```

`FigureClip.stroke` is `'forehand'`, `stance` is `'classic'`, `id` is
`swing-<clip>-<round>`. The stance label is not used by the solver.

### The five positions, defined

Shown on the page and used by Claude, so both mark the same thing.

| Position | The frame where |
|---|---|
| Ready | the last still moment before the first move toward the ball |
| Backswing | the last moment before the racquet pushes forward into the ball; a loop that runs on into contact is already the swing (owner, 2026-12-25) |
| Contact | the ball is on the strings, or the nearest frame to it |
| Follow-through | the racquet stops moving away after the hit |
| Recovery | the front foot first leaves the floor to go back |

### Step 1: frames (`tools/swing-test/frames.mjs`)

The existing `tools/video-test/frames.mjs` resamples to a fixed rate, so its
frames are not the clip's real frames. The two-frame bar needs exact ones.

```
frames.mjs probe <clip> <c1|c2|c3> <behind|behind-right|side>
frames.mjs all   <id> <startFrame> <endFrame>       # full frames, exact
frames.mjs crop  <id> <frame> <x> <y> <size>        # 1000x1000, grid every 100
frames.mjs match <id> <fingerprint.json>            # tapped frame, see step 2
```

- `probe`: `ffprobe -select_streams v:0 -show_entries
  frame=best_effort_timestamp_time`, minus the first value. Writes `info.json`.
  Refuses over 30 s, or under 24 fps. Width and height are after rotation.
- `all`: `-vf "select='between(n,a,b)'" -fps_mode passthrough`, named
  `f00123.jpg` by frame number, `-q:v 2`.
- `crop`: `crop`, `scale=1000:1000:flags=lanczos`, `drawgrid=w=100:h=100`
  with white at 25%. The crop is clamped inside the frame. Size = 1.3 × the
  player's height in pixels, racquet included, constant for the clip.
- Copies the clip to `.video-test/swing/<id>/clip.<ext>` first and only reads
  the copy.

### Step 2: the tapped shot

The page saves the tapped time and a **fingerprint** of the frame on screen:
64 × 36 greyscale, base64. A browser and ffmpeg can disagree on where time zero
is by a frame or two, which would wreck the two-frame bar. `match` compares the
fingerprint (mean and spread normalised) with the frames within 0.25 s, takes
the closest, and stores `offset = browser time − ffmpeg time` in `info.json`.
The page applies the offset. If the best match is not clearly better than frames
5 or more away (difference under 80% of theirs), stop and ask the owner to tap again.

Claude then finds true contact within 0.5 s of the tapped frame.

### Step 3: marking

- **Window:** 2.5 s before contact to 2.0 s after, cut to the clip.
- **Frames to mark:** the 5 positions, every frame within 2 of contact, then
  at most 0.1 s apart from backswing to follow-through and at most 0.25 s apart
  elsewhere. At most 26 frames. `plan.ts` picks them.
- **Pass 1** in time order. **Pass 2** in shuffled order, writing to a new file
  without opening pass 1.
- `seen`: the joint itself is visible. `blurred`: smeared or partly covered,
  position is a best estimate. `hidden`: do not guess, leave it out.
- **Court points:** at least 6 of the named points below, on one sharp frame,
  using crops.

`src/swing/courtPoints.ts` names them from `COURT`: `front-left-floor`,
`front-right-floor`, `tin-left`, `tin-right`, `service-left`, `service-right`,
`short-left`, `short-right`, `T`, `boxL-front`, `boxL-back`, `boxL-back-wall`,
`boxR-front`, `boxR-back`, `boxR-back-wall`, `back-left-floor`,
`back-right-floor`, `back-left-out`, `back-right-out`. (`boxR-front` is where
the right box's inner line meets the short line; `-back` its back inner corner;
`-back-wall` where its back line meets the side wall.) Always mark the **centre**
of a painted line, which is what `COURT` measures to in the renderer.

### Step 4: camera (`src/swing/calibrate.ts`)

```ts
export function calibrate(court: CourtMark[], angle: Angle, w: number, h: number):
  { camera: Camera; errorPx: number }
```

Seven unknowns (position, yaw, pitch, roll as `up`, horizontal `fov`), solved by
least squares through the existing `makeProjector`, so the replay camera and the
solver cannot disagree. Start from: behind `[3.2, 12, 1.6]`, behind-right
`[5.8, 12, 1.6]`, both yaw 0; side `[0.2, 7, 0.6]`, yaw 90°. Start fov 60.
Residuals are in units of 4 px at 1920 wide. Bounds: fov 25 to 110, z 0 to 5.

**Gate:** median error ≤ 8 px (scaled to 1920 wide). If over, re-mark once. If
still over, the clip is unusable: the owner may replace it with one from the
same angle, and that is recorded.

### Step 5: the solve (`src/swing/lsq.ts`, `src/swing/fit.ts`)

`lsq.ts` is a small Levenberg-Marquardt solver, numeric derivatives (step
1e-4), no dependency:

```ts
export function solve(residuals: (p: number[]) => number[], start: number[], maxIter?: number): { p: number[]; cost: number }
```

`fit.ts`:

```ts
export function fitSwing(info: ClipInfo, marks: Marks, playerHeight: number): Swing
```

In order:

1. Average the two passes per joint. A joint counts if at least one pass has a
   position. Weight: `seen` in both 1, any `blurred` 0.4, only one pass 0.4.
2. `scale = playerHeight / 1.745` (the mannequin's standing height, from `BODY`).
   The figure is scaled about the anchor before projecting.
3. **Feet first.** For each `Plant`, the median ankle mark is cast onto the plane
   z = ankle height × scale. That is its spot. `footL` and `footR` tracks get two equal keys
   per plant and nothing in between, so the format's own step lift applies. If
   a foot is not planted at the window's ends, its position there is cast to the
   floor from the nearest mark. `toeL`, `toeR` are solved with the pose.
4. **Prior.** The stock forehand, retimed so its five positions land on this
   clip's (step 6). It only fills what the marks do not show.
5. **Each marked frame** solves every channel except the feet. Residuals:
   - joint: pixel distance ÷ (6 cm in pixels at that depth), × weight;
   - prior: difference ÷ the widths below;
   - from the second sweep, smoothing: difference from the time-weighted
     average of the neighbours (both measured relative to the prior) ÷ 0.5
     prior widths.
   Four sweeps over the frames; at most 12 solver steps each.

   | Channel | Prior width |
   |---|---|
   | pelvisOffset | 0.15 m |
   | pelvisHeight | 0.12 m |
   | hipYaw, chestYaw | 35° |
   | lean | 15° |
   | toeL, toeR | 40° |
   | handR, handL | 0.20 m |
   | racquetDir, racquetFace | 0.7 |
   | elbowR | 0.6 |

6. Write keys at the marked times. Directions are normalised. The contact key of
   the arc tracks carries `'peak'`. `start` and `end` are the first and last
   marked frames. `anchor` starts 0.6 m to the right of the front foot's spot at
   contact and level with it; after the solve, shift the foot keys and the anchor so the
   racquet head at contact is above the clip origin. `contactHeight` = that
   racquet head's height.

The swing is **not** corrected to look better: no snapping to the stock contact,
no racquet-speed rule. A late or cramped swing must stay late or cramped.

### Step 6: the stock swing, retimed (`src/swing/stock.ts`)

`retimeStock(events): FigureClip` maps `FOREHAND_DRIVE`'s key times piecewise
linearly from its own positions (ready −1.86, backswing −0.34, contact 0,
follow-through 0.40, recovery 0.42) to the clip's. When follow-through and
recovery are closer than one frame in the clip, use one frame. Outside the ends,
shift without stretching. Used as the prior and in the "which is yours" check.

### Step 7: what counts as sure (`src/swing/sure.ts`)

A **joint** is sure at a frame when both passes say `seen`, the passes agree
within 6 cm, and the solved joint lands within 8 cm of the mark (all as seen
from the clip's camera). A **part** is sure when all its joints are:

| Part | Joints |
|---|---|
| head | head |
| torso | shoulders, hips |
| legs | knees, ankles |
| offArm | elbowL, handL |
| hitArm | elbowR, handR |
| racquet | handR, racquetHead |

Between marked frames a part is sure only if it is sure on both sides. A
position (an event) is sure when Claude marked it `seen`. **The racquet face is
never sure:** no phone clip shows it, so it is always drawn as unknown.

`quality.passDiffCm` is the median distance between the passes. Over 8 cm, the
record says "marking too loose to trust" beside the clip. The clip is still judged.

### Step 8: self-check, then freeze

`overlay.mjs` draws the solved skeleton over each marked frame (HTML and SVG,
screenshotted with the preinstalled Playwright). Claude looks for swapped left
and right, a joint on the wrong person, or a wrong plant, and may correct marks
**once**. Then `freeze` validates and hashes the swing into
`.video-test/swing/<id>/first.json`. No change after that. Only then is it sent
to the page.

### The page (`tools/swing-test/page/`)

A private artifact built from the repo's own code with a second Vite config. It
uses `useStageCanvas`, `placeFigure`, `solveFigure` and `CanvasStageRenderer`,
so there is one renderer. Storage is the artifact's `db`:

| Doc | Written by | Holds |
|---|---|---|
| `settings/player` | page | height in cm |
| `clips/<id>` | page | angle, duration, tapped time, fingerprint |
| `swings/<id>` , `swings/<id>-fix` | Claude | `Swing`, plus the time offset |
| `judgements/<id>`, `judgements/<id>-fix` | page | the owner's answers |

The video is chosen with a file input and played from a `blob:` URL. It is
never uploaded by the page and must be picked again after a reload. A file whose
duration differs from the saved one by more than 0.1 s is refused: "This isn't
the same clip."

**Per clip, in this order. Each step unlocks the next. Step 1
can be redone until Claude starts; the answers in 3 to 6 are final:**

1. **Pick and tap.** Choose the clip, scrub, press "This is the shot".
2. **Wait.** "Claude is working on this one."
3. **Mark the five positions**, stepping frame by frame, definitions beside the
   buttons. The replay stays locked and nothing of Claude's timing is shown, so
   neither side can copy the other.
4. **Which one is yours?** Two mannequins, A and B in random order: the owner's
   swing and the retimed stock swing, from the clip's camera, backswing − 0.3 s to
   follow-through + 0.2 s, pelvis at the same place at contact. No video on
   this step. Answers: A, B, can't tell. The result is shown only in the report.
5. **Watch side by side**, then answer "Is that your swing?": yes, partly, no,
   with an optional note. **Only yes counts as "that's my swing".**
6. **Check the sure parts.** At each of the five positions, tap any solid part
   that is clearly wrong, or "nothing wrong".

**Why step 4 exists.** Any tidy forehand may look like "my swing" beside your
own video. If you cannot tell yours from the stock one, a yes in step 5 is weak.
It does not change the spec's pass bar. It is printed next to the result.

## Visual and motion spec

- **Layout:** video and mannequin side by side at 700 px and wider. On a phone
  held upright, stacked, video on top, both visible without scrolling; the page
  suggests turning the phone. Both boxes use the clip's aspect ratio, so the two
  pictures line up.
- **Clock:** the video leads. `requestVideoFrameCallback` gives the frame's
  `mediaTime`; the mannequin is drawn at `mediaTime − offset − contactTime`. If the
  callback is missing, use `currentTime` in `requestAnimationFrame`.
- **Controls:** play, scrub, speed (1×, ½×, ¼×; default ½×), previous and next
  frame, and five position chips under the timeline that jump both pictures.
  Seek to a frame's time plus 40% of the gap to the next, so it cannot land on
  the previous frame. No easing on seeks. 44 px targets.
- **Views:** Clip angle (default), Side, Behind, Front. Off the clip angle a
  label reads "From here, depth is a guess." Cameras aim at the pelvis at
  contact, 0.95 m high, fov 30: Side is 6 m toward the left wall, Behind 6 m
  toward the back wall, Front 6 m toward the front wall, all at 1.5 m high.
- **Unsure parts:** drawn at 35% opacity, with the words "Faded = not sure" under
  the picture. The racquet ring is always dashed and unfilled, with "Racquet
  face can't be read from video" in the same line.
- **Colours and type:** tokens from `src/styles.css`, light and dark.
- **Reduced motion:** no autoplay, no interface transitions. The video plays only when
  asked.
- **Budget:** one figure solve and one draw per video frame (two in step 4).

## Changes, file by file

| File | Change | What |
|---|---|---|
| `src/swing/types.ts` | create | The types above |
| `src/swing/courtPoints.ts` | create | Named court points |
| `src/swing/lsq.ts` | create | Least-squares solver |
| `src/swing/calibrate.ts` | create | Camera from court marks |
| `src/swing/plan.ts` | create | Which frames to mark; shuffled order for pass 2 |
| `src/swing/stock.ts` | create | Retimed stock swing |
| `src/swing/fit.ts` | create | Marks to `Swing` |
| `src/swing/sure.ts` | create | Sure and unsure parts |
| `src/swing/scale.ts` | create | `scalePose` (below) |
| `src/swing/bar.ts` | create | Pass bar and report |
| `src/swing/*.test.ts` | create | Tests below |
| `src/anim/render/types.ts` | modify | Optional `unsure` and `faceUnknown` on `FrameState` |
| `src/anim/render/canvas.ts` | modify | Fade unsure parts, dashed ring |
| `tools/swing-test/frames.mjs` | create | Step 1 and `match` |
| `tools/swing-test/run.mjs` | create | `plan`, `fit`, `freeze`, `score` |
| `tools/swing-test/overlay.mjs` | create | Self-check pictures |
| `tools/swing-test/marking-guide.md` | create | Marking rules and definitions, from step 3 |
| `tools/swing-test/page/{index.html,main.tsx,page.css}` | create | The page |
| `tools/swing-test/vite.config.ts` | create | Builds the page |
| `tools/swing-test/RUN.md` | create | The run, and the shot list below |
| `.claude/skills/replay-swing/SKILL.md` | create | `/replay-swing <id>`: steps 1 to 8 |
| `handoffs/swing-review/swing-test.md` | create | The record: numbers only |
| `tsconfig.json` | modify | Add `tools/swing-test` to `include` |

No new dependencies. Nothing in the app changes on screen.

**`src/anim/render/types.ts`**

```ts
/** Parts of the first figure that are not certain: drawn faded. */
unsure?: ReadonlySet<'head' | 'torso' | 'legs' | 'offArm' | 'hitArm' | 'racquet'>
/** The string-bed angle is unknown: the ring is dashed and has no strings fill. */
faceUnknown?: boolean
```

**`src/anim/render/canvas.ts`**: each entry in `figureParts` gains a `part`.
The two torso bars, the torso capsule and the neck are `torso`; the head dot is
`head`. `drawFigure` sets `globalAlpha` to 0.35 for an unsure part and restores 1
after it. `drawRacquet(rq, alpha, faceUnknown)` multiplies its own 0.22 fill by
`alpha`; with `faceUnknown` it skips the fill and strokes the ring with dash
`[4, 4]`. With both fields absent, the output must not change.

**`src/swing/scale.ts`**

```ts
/** Scale a placed figure about its anchor on the floor. The racquet keeps its real length. */
export function scalePose(f: FigurePose, anchor: { x: number; y: number }, s: number): FigurePose
```

Scale every joint, then rebuild `racquet.head` and `racquet.butt` from the
scaled hand with `BODY.racquetReach` and 0.07. `fit.ts` and the page both use it.

**`tools/swing-test/run.mjs`**: the anim code uses imports without file
extensions, which plain Node refuses. Load it through Vite, already installed
(checked on this repo with Vite 8):

```js
const server = await createServer({
  root, configFile: false, appType: 'custom', logLevel: 'error',
  server: { middlewareMode: true, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true },
})
try { const { fitSwing } = await server.ssrLoadModule('/src/swing/fit.ts') /* … */ } finally { await server.close() }
```

**`tools/swing-test/vite.config.ts`**: root `page/`, `base: './'`, React plugin,
no PWA, `build.minify: false`, output `.video-test/swing/page/`. The page
carries no swing data in its files. Publish it as a new private artifact, then
declare `{ db: {} }`.

### The pass bar (`src/swing/bar.ts`)

```ts
export const SWING_BAR = { clips: 3, mySwing: 2, frames: 2, positionsPerClip: 4, clipsInTime: 2, sureWrong: 0 } as const
export function report(swings: Swing[], judgements: Judgement[]): SwingReport // pass | fail | incomplete
```

First round only, all three must hold:

- **(a)** "yes" on at least 2 of 3 clips.
- **(b)** on at least 2 of 3 clips, at least 4 of the 5 positions are within 2
  frames of the owner's, and contact is one of them.
- **(c)** no part drawn as sure was tapped as clearly wrong, on any clip. An
  event marked sure and more than 6 frames out also counts as wrong.

`incomplete` until all three clips are judged. The report also prints, without
gating: results per angle, position errors in ms, "which is yours" answers, and
the three `quality` numbers. The two behind angles are listed separately and
together as spec angle A.

A clip replaced at the camera gate keeps its place in the 3. If no usable
replacement comes, it counts as a "no".

### Round 2 gate (owner, 2026-12-24)

Replaces (b) and the timing half of (c) above; (a) is unchanged.

- **(b)** on at least 2 of 3 clips, backswing, contact and follow-through are
  **all** within 2 frames. Ready and recovery are reported, not counted.
- **(c)** a sure position is wrong beyond 6 frames for those three, and beyond
  15 (half a second) for ready and recovery.
- **Clips:** three fresh ones, all from behind. Side-on waits until it is needed.
- Round 1 keeps its result. Clip 1 can check the method but proves nothing,
  because its answers have been seen.

### The fix round

After all three first tries are judged and scored, Claude reads the notes,
re-marks, and sends `swings/<id>-fix`. The owner repeats steps 5 and 6 only.
The report has a separate "after fixes" line and never changes the result.

## What the owner films and sends

In `RUN.md`, in plain words:

- **Two you have:** one forehand straight drive from straight behind, one from
  behind right. Pick shots where your whole body and the racquet stay in view
  and nobody crosses in front of you.
- **One to film, side-on:** phone low against the **left** wall, level with the
  service box, landscape, 1× lens, 60 fps, 1080p, bright. Right-wall side of the
  court in frame, with the right service box and the back right corner showing.
  Stand still for a second, hit one forehand drive down the right wall, and
  recover to the T.
- **Normal video, not slow motion.**
- **Trim** each to 5 to 10 seconds around the shot, keep that trimmed file, and
  upload **that same file** to the thread. Uploads are limited to 30 MB.

## Privacy

- The repo is public. Never commit clips, frames, crops, marks, swings,
  fingerprints, the owner's height or notes. They live in `.video-test/` and
  the private page.
- `swing-test.md` holds counts, errors and general lessons only.
- Never share the page. After the round, delete `.video-test/swing/` and tell
  the owner which uploaded clips they can remove from the project.
- Tests use made-up swings only.

## Tests

Unit (`npm test`):

- `lsq`: recovers a known curve; stops cleanly when a parameter has no effect.
- `calibrate`: for each of the three camera positions, 4 px of seeded noise
  gives a median error under 12 px for a point at `[5, 8, 0.9]`; swapped
  left and right points fail the 8 px gate.
- `fit`, using altered stock swings with 6 cm seeded marking noise and 12% of
  marks hidden, for each camera: median error from the clip's view ≤ 6 cm;
  median 3D error ≤ 12 cm; median chest turn error ≤ 10°.
- `fit`: a swing with the chest 30° more open than stock comes back at least
  20° more open (it is not pulled back to textbook).
- `fit`: planted feet do not move (exact), contact is at 0, and the output runs
  through `solveFigure` with no limb stretched past 1.04.
- `fit`: height 1.60 m and 1.95 m recover the same joint angles within 5°.
- `sure`: disagreeing passes, a blurred joint and a poor fit each make the part
  unsure; the gap beside an unsure frame is unsure.
- `stock`: the five positions land on the requested times; keys stay in order.
- `plan`: spacing rules, the 26-frame cap, all five positions included.
- `bar`: pass, each of (a), (b), (c) failing alone, incomplete, contact out of
  time fails the clip, and a good fix round does not turn a fail into a pass.
- Renderer: with a recording canvas stub, a frame without the new fields makes
  the same calls as before; with `unsure: racquet` only racquet calls are faded.

Existing figure and scene tests stay green. `npm run build` stays green and the app's
bundle contains nothing from `src/swing/`.

End to end, before the owner sees anything: a synthetic clip (the stock swing
drawn on a court from a known camera, encoded with ffmpeg) goes through all
steps with marks projected from the known pose. In a browser at 390 px and
1280 px, light and dark: every page step works, the locks hold, and the video
and mannequin show the same frame after 20 random seeks.

Smoke items for the owner:

1. The page opens on your phone and plays your trimmed clip.
2. Tapping the shot is saved after a reload.
3. Position chips move both pictures together.

## Risks and decisions made for ambiguities

- **Claude's marks may be too loose.** Not yet measured on real frames, and the
  main thing this test finds out. The two passes put a number on it.
- **Mistakes repeated in both passes look sure.** The two passes catch wobble,
  not bias. The overlay check and part (c) of the bar are the guard.
- **Racquet at 30 fps.** It can be a smear for several frames. Expect it faded
  around contact on older clips. That is a correct result, not a fault.
- **Two frames is a different time at each frame rate:** 67 ms at 30 fps,
  33 ms at 60. The spec says frames, so frames are used; ms are also printed.
- **"Within about 2 frames"** became 4 of 5 positions on 2 of 3 clips, because
  ready and recovery have soft edges. Contact always has to hit.
- **Three clips is a small sample.** One clip per angle shows whether an angle
  can work, not how often.
- **Lens distortion** is not modelled. The 0.5× lens bends lines; the camera
  gate catches it.
- **HEVC clips may not play in every browser.** The page then says to export as
  "Most Compatible" and to re-upload the new file, since the two must match.
- **A moving phone** breaks the fixed camera. Mark court points on the first and
  last frames of the window; more than 8 px of movement makes the clip unusable.

## If it fails

- (a) fails with good marking numbers: the mannequin lacks something (likely
  foot pitch or head turn, both listed as weak spots in `POSES.md`).
- Marking numbers are poor: propose a pose-estimation library for step 2 only.
- Only one angle works: that angle goes first, as the spec allows.

## Questions for the owner

None. The owner approved the design on 2026-12-23, including how "within about 2
frames" is scored and the extra "which one is yours?" step.
