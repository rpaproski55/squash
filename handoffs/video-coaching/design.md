Status: built · 2026-12-04 · builder (claude-sonnet-5-5); design approved by the owner, architect (claude-opus-5-5)

# Video coaching: design

Reads with `spec.md` (approved, amended 2026-12-04) and `docs/PRODUCT_BRIEF.md`
section 12.

## 0. Owner decisions taken for this design (2026-12-04)

- **Where the test runs:** Claude Code on the owner's own computer. Clips stay
  on that machine; only extracted frames go to Claude.
- **In-app analysis path:** *test only for now.* Design and run the
  feasibility test; design the in-app analysis after the results. Section 6
  records the recommended direction so the test measures the right thing, but
  it is not to be built.
- **Camera:** clips are filmed from behind the court, through the glass.

## 1. Approach

Two pieces of work, built in this order, then a gate.

| Part | What | Why now |
|---|---|---|
| A | **Focus change**: switch off match logging, the level suggestion and the Levels tab; home screen goes video-first (its "before my first clip" state). | Spec outcomes 6 and 7, Experience 1 and 6. Independent of how analysis runs. |
| B | **Feasibility kit**: a frame extractor, a coaching prompt, two Claude Code skills (`/analyse-clip`, `/rate-clip`), a findings schema and an accuracy scorer with a pass bar. | The owner's condition: prove the coaching on 3 to 5 of their clips before the full build. |
| Gate | Owner runs the test (section 5). Pass: a new design session designs the in-app path (section 6). Fail: section 5.6. | Accuracy over flash. |

How the analysis works, in one picture: Claude sees images, not video. The
kit turns a clip into **contact sheets** (a grid of 9 small frames covering
3 seconds) for the overview, then Claude asks for **zoom frames** (full-size,
10 per second) around the moments it wants to check. Think of a coach first
skimming the tape on fast-forward, then pausing and scrubbing frame by frame
where something looks off. Every finding must cite timestamps and be
re-checked on zoom frames before it is reported.

Rejected, one line each:
- *Sending the whole video to a model:* Claude takes images only; a video
  model (Muse) is the spec's fallback, only if Claude cannot do the job.
- *Uniform frames only (e.g. 2 fps across the clip):* misses the ball and
  wastes tokens on dead time; the two-pass skim-then-zoom is cheaper and sees
  more.
- *Pose estimation (MediaPipe) feeding Claude numbers:* more build before we
  know the basic idea works; kept as the first fallback (5.6).
- *Building the in-app bridge or a server now:* owner chose test first.
- *Committing clips, frames or per-clip findings:* the repo is **public**;
  they stay on the owner's computer (section 7).

## 2. Part A: the focus change

### 2.1 Feature switches

New file `src/features.ts`. Build-time constants, one place, easy to flip
back. Not a user setting: nobody but the owner should switch them, and a
setting UI is work for no one.

```ts
/**
 * Switches for features hidden by the focus change (docs/PRODUCT_BRIEF.md,
 * section 12). Hidden, not deleted: code, tests and logged data stay. Flip a
 * value to true to bring a feature back.
 */
export const FEATURES = {
  /** Match logging, match history and trends, loss reasons in the focus list. */
  matches: false,
  /** The level-change suggestion on Today and Progress. */
  levelSuggestion: false,
  /** The Levels tab in the tab bar. The #/levels route stays reachable from Progress so a level can still be picked. */
  levelsTab: false,
} as const

export type Features = { [K in keyof typeof FEATURES]: boolean }
```

Rules:
- Nothing is deleted: `MatchForm`, `MatchHistory`, `LevelSuggestionCard`,
  `matchStats.ts`, `levelSuggestion.ts` and their tests stay and keep passing.
- Dexie schema unchanged. Logged matches stay in IndexedDB, untouched.
- When `matches` is off, logged matches are **not used** anywhere (the focus
  list gets `[]`), so old loss reasons cannot steer the home screen.

### 2.2 Where each switch applies

| File | Change |
|---|---|
| `src/ui/nav.ts` (new) | Move `TABS` here. `export function visibleTabs(f: Features = FEATURES)` returns the tabs without `levels` when `!f.levelsTab`. Pure, tested. |
| `src/App.tsx` | Use `visibleTabs()`. Route `levels` still renders `<Levels />` (reachable from Progress). Add route `film` → `<Filming />`. `logSession` keeps its signature; when `!FEATURES.matches`, it always opens drill mode. |
| `src/ui/LogSheet.tsx` | Render the Drill/Match `Segmented` and the `MatchForm` branch only when `FEATURES.matches`; otherwise the drill form only, title "Log a drill score". |
| `src/screens/Today.tsx` | Rewritten as the video-first home (2.3). Pass `FEATURES.matches ? matches : []` to `focusList`. No level suggestion card when `!FEATURES.levelSuggestion`. "Pick your level" card removed. |
| `src/screens/Progress.tsx` | `MatchesCard` and `MatchHistory` only when `FEATURES.matches`; `LevelSuggestionCard` only when `FEATURES.levelSuggestion`. The existing link to `#/levels` stays, labelled "Your level: {level ?? 'not set'}", so drill targets can still be chosen. |
| `src/screens/SkillScreen.tsx` | Add the "Analyse a clip" entry (2.4). No other change. |

Resolved ambiguity: the spec hides "the Levels tab", but the level picker
lives only on the Levels screen and drill targets depend on it. Decision: the
**tab** goes; the screen stays reachable from Progress. Level stays optional.

### 2.3 Home screen (video-first)

Two states. Part A builds state 1 only; state 2 is specified so the layout
does not change when findings arrive, and is built with the in-app analysis.

**State 1: no analysed clip yet (build now).** Top to bottom:

1. Header: eyebrow date (as now), title **"Your coaching"**.
2. **Hero card, "Analyse a clip"** (accent background, camera icon, large):
   - Title "Analyse a clip". Line: "Film a rally or a drill set. The app
     finds one to three things to work on, each tied to a moment in your
     clip."
   - A tag **"In testing"** and a faint line: "Clip analysis is being tested
     on your clips first. Film them like this so they're ready."
   - Primary button **"How to film"** → `#/film`.
   - No button pretends to upload. When analysis ships, this card's button
     becomes "Analyse a clip" (state 2); the card is the same component.
3. Section heading **"Practise meanwhile"**, faint line "From your drill
   scores". Then the focus list exactly as today (`FocusCard`, up to 3 items,
   rules 2 and 3 plus the "keep it sharp" fallback, since matches are `[]`).
4. Card **"Practised today?"** with one button "Log a drill score" (the
   Match button goes when `!FEATURES.matches`).

**State 2: has findings (spec'd, build later).** Hero card stays at the top,
smaller (one line + "Analyse a clip" button). Below it, **"From your last
clip"** with the clip date, then one card per finding: title, reason, moment
chips ("0:14"), an "Unsure" tag when confidence is low, buttons "See it"
(skill page, i.e. the animation) and "Drill" (opens the log sheet for its
drill). Findings whose area has no skill page show the area's `tip` (the same
fallback `FocusCard` uses today). The "Practise meanwhile" section is removed
in this state: findings replace the focus list (spec Experience 6).

Motion: reuse the stagger already used for focus cards (`y: 8`, 0.05 s per
item). Reduced motion handled by the existing `MotionConfig reducedMotion="user"`.

### 2.4 Filming guide

New content file `src/content/filming.ts` (data, own words) and screen
`src/screens/Filming.tsx` at `#/film`. Reused by the test (the owner films
with it) and later by the upload flow.

```ts
export interface FilmingTip { title: string; detail: string }
export const FILMING = {
  intro: 'A steady phone behind the court sees what a coach would: where the ball lands and how you move.',
  tips: [
    { title: 'Behind the back wall', detail: 'Phone on the glass, centred, as high as you can get it: a clip-on mount or a tripod at head height or above.' },
    { title: 'Whole court in view', detail: 'Landscape. Front wall, tin and both side walls in frame, plus the service boxes.' },
    { title: 'Steady and bright', detail: 'No hand-holding. 1080p; 60 fps if your phone offers it. Lights on full.' },
    { title: '30 to 90 seconds', detail: 'One drill set or two to four rallies. Trim the dead time before sending.' },
    { title: 'Stand out', detail: 'In a game, wear a colour your opponent is not wearing. You will say which player you are.' },
  ],
  avoid: ['Zooming in during the clip', 'Filming through a dirty or scratched part of the glass', 'Clips longer than 3 minutes'],
} as const satisfies { intro: string; tips: FilmingTip[]; avoid: readonly string[] }
```

Screen: back link, title "How to film a clip", intro, a numbered list of
tips (cards), an "Avoid" list. A simple static diagram is welcome but not
required: an inline SVG of the court from behind with a phone icon at the
back wall, in the existing court colours. No new animation.

### 2.5 Entry on the skill page

`SkillScreen`: a small card under the drill block: "Want feedback on your
{skill name}? Film a clip" → `#/film`. Same "In testing" tag.

## 3. Part B: the feasibility kit

Lives in `tools/video-test/` (outside `src/`, so `tsc` and Vite ignore it)
and `.claude/skills/`. Shared types and the scorer live in `src/video/` so
the in-app build reuses them, and Vitest covers them.

### 3.1 Files

| File | Purpose |
|---|---|
| `src/video/types.ts` | The findings schema (3.2). Type-only. |
| `src/video/accuracy.ts` | Pure scorer and the pass bar (3.6). Only `import type` imports, so Node can run it with type stripping. |
| `src/video/accuracy.test.ts` | Tests (section 8). |
| `tools/video-test/frames.mjs` | Frame extractor (3.3). Node + `ffmpeg`/`ffprobe`. |
| `tools/video-test/score.ts` | Reads the local record, prints the report. `node --experimental-strip-types tools/video-test/score.ts` (Node ≥ 22.6). |
| `tools/video-test/coach-prompt.md` | The coaching instructions (3.4). Versioned. |
| `tools/video-test/coach-notes.md` | Lessons from ratings (3.7). Starts empty. |
| `tools/video-test/RUN.md` | Owner's step-by-step for a test round (section 5). |
| `.claude/skills/analyse-clip/SKILL.md` | `/analyse-clip <path>`: runs one analysis (3.5). |
| `.claude/skills/rate-clip/SKILL.md` | `/rate-clip <clipId>`: walks the owner through rating (3.6). |
| `.gitignore` | Add `.video-test/`. |

Local working folder (gitignored), per clip:
```
.video-test/<clipId>/probe.json
.video-test/<clipId>/sheets/sheet_000.jpg …  + sheets/index.md
.video-test/<clipId>/zoom/<start>-<end>/t012.40.jpg …
.video-test/record/<clipId>.json      # RatedClip: findings + ratings
```
`clipId` = clip file name without extension, lowercased, non-alphanumerics
→ `-`, plus `-2`, `-3` if taken.

### 3.2 Findings schema (`src/video/types.ts`)

```ts
import type { LevelId } from '../content/types'

export type Confidence = 'high' | 'medium' | 'low'
export type Rating = 'right' | 'partly' | 'wrong'
export type MomentsCheck = 'yes' | 'partly' | 'no'

/** A moment in the clip, in seconds from the start. */
export interface Moment { t: number; note: string }

export interface Finding {
  /** f1, f2, f3, in priority order. */
  id: string
  /** A FOCUS_AREAS id (src/content/focus.ts), or 'other' with the area named in the title. */
  areaId: string
  /** Short and plain, e.g. "Drives landing short". */
  title: string
  /** What was seen and why it matters, citing moments ("at 0:14 your drive landed in front of the service box"). */
  reason: string
  /** One to four moments that show it. */
  moments: Moment[]
  confidence: Confidence
}

export interface Analysis {
  schema: 1
  clipId: string
  clipSeconds: number
  view: 'behind' | 'side' | 'above' | 'other'
  kind: 'drill' | 'rally' | 'game' | 'unknown'
  /** How the player was identified, e.g. "player in the yellow shirt". */
  player: string
  level: LevelId | null
  /** findings: 1–3 findings. nothing-clear: 0 findings, nothing worth changing was visible. unusable: the clip cannot be judged (cannotSee says why). */
  verdict: 'findings' | 'nothing-clear' | 'unusable'
  findings: Finding[]
  /** What this camera angle or clip could not show (e.g. "racquet face at contact"). */
  cannotSee: string[]
  /** The owner's own guess, asked before the analysis (optional; guards against being anchored by the result). */
  ownerExpectation?: string
  model: string
  /** First 8 hex characters of sha256(coach-prompt.md + coach-notes.md). */
  promptVersion: string
  framesSeen: { sheets: number; zoom: number }
  minutesTaken: number
  createdAt: string
}

export interface FindingRating {
  findingId: string
  rating: Rating
  /** Do the cited moments show what the finding says? */
  momentsCheck: MomentsCheck
  note?: string
}

export interface RatedClip {
  analysis: Analysis
  ratings: FindingRating[]
  /** For nothing-clear and unusable verdicts: does the owner agree? */
  verdictAgree?: boolean
  /** The most important thing the owner thinks the analysis missed, if any. */
  missed?: string
  ratedAt: string
}
```

### 3.3 Frame extractor (`tools/video-test/frames.mjs`)

Plain Node ESM, no dependencies; shells out to `ffprobe`/`ffmpeg` with
`execFileSync` (arguments as an array, never a shell string). Exits with a
clear message if `ffmpeg` is missing ("Install it: `brew install ffmpeg`").

```
node tools/video-test/frames.mjs probe  <clip>                      → prints and writes probe.json {clipId, seconds, width, height, fps}
node tools/video-test/frames.mjs sheets <clip>                      → sheets at 3 fps, 3×3 tiles, one sheet = 3 s
node tools/video-test/frames.mjs zoom   <clip> <start> <end> [fps]  → full frames, default 10 fps, max 4 s and 40 frames per call
```

- `probe` rejects clips over 180 s ("Trim it to 90 seconds or less").
- `sheets`: filter `fps=3,scale=640:-2,drawtext=…,tile=3x3`, JPEG quality
  `-q:v 3`. Each tile carries its timestamp burned in (`drawtext`
  `text='%{pts\:hms}'`, top-left, white on a dark box). If the ffmpeg build
  has no `drawtext` (check `ffmpeg -filters`), skip it; `index.md` is the
  source of truth either way: one line per sheet,
  `sheet_007.jpg  0:21.0–0:24.0  tiles left→right, top→bottom, every 0.33 s`.
- `zoom`: `-ss <start> -to <end>`, `fps=<fps>,scale='min(1280,iw)':-2`,
  file names carry the time to 0.01 s (`t012.40.jpg`). Refuses windows over
  4 s; Claude asks for several windows instead.
- Prints the output folder and the file list so the skill can read them.

### 3.4 Coaching prompt (`tools/video-test/coach-prompt.md`)

The builder writes it from this outline, in plain words. It is the product's
core, so the outline is binding:

1. **Role and stakes.** You are a careful squash coach reviewing a club
   player's clip. Wrong advice that sounds right teaches bad habits; saying
   "nothing clear" or "I can't see that from here" is a good answer.
2. **Inputs.** Contact sheets with timestamps; zoom frames on request; the
   player description; their level if known; the view (behind the glass).
3. **What you can judge from behind** (prioritise these): where drives and
   cross-courts land (length: behind the service box or short), width and
   tightness to the side wall, height above the tin, balls in the tin,
   recovery to the T after each shot, court position, shot choice in rallies.
   **What you mostly cannot** (say so, do not guess): grip, racquet face at
   contact, wrist, swing detail on the far side of the body.
4. **Method.** (a) Skim every sheet; list rallies or drill reps with times.
   (b) Pick up to five candidate patterns. (c) For each, request zoom frames
   at the moments that would prove or disprove it, and look. (d) Keep only
   patterns seen at least twice, or once unmistakably. (e) Rank by what would
   help the player most, keep at most three.
5. **Areas.** Map each finding to one of these ids (the eight
   `FOCUS_AREAS`, listed with names in the prompt): `straight-drive`,
   `consistency`, `front-court`, `movement-t`, `width`, `serve-return`,
   `fitness`, `patience`; else `other`.
6. **Confidence.** high: seen clearly several times. medium: seen, but the
   angle or frame rate leaves some doubt. low: a suspicion worth checking;
   the app will mark it "unsure".
7. **Output.** Only the `Analysis` JSON (schema pasted into the prompt from
   `src/video/types.ts`). Reasons in second person, one or two sentences,
   each citing at least one moment as m:ss.
8. **Player level.** If given, judge against that level; do not list faults
   that are normal at it.
9. Then the contents of `coach-notes.md` under "Lessons from past ratings".

### 3.5 `/analyse-clip <path>` skill

`.claude/skills/analyse-clip/SKILL.md` (`disable-model-invocation: true`,
`argument-hint: "<path to clip>"`). Steps it gives Claude:

1. Run `frames.mjs probe`. Stop on errors.
2. Ask the owner, in one message: which player are you (colour), drill or
   rally/game, your level (optional), and "what do you expect it to find?"
   (optional). Wait.
3. Note the start time. Read `coach-prompt.md` and `coach-notes.md`; compute
   `promptVersion` (`shasum -a 256` of the two files concatenated, first 8).
4. Run `frames.mjs sheets`; Read every sheet image and `index.md`.
5. Follow the prompt's method, calling `frames.mjs zoom` as needed. Budget:
   at most 12 zoom windows per clip.
6. Write `.video-test/record/<clipId>.json` as a `RatedClip` with the
   `Analysis` filled, `ratings: []`. `model` is the model the session runs
   on, as Claude Code reports it.
7. Show the owner the findings in plain text (title, reason, moments,
   confidence) and say: "Watch those moments, then run `/rate-clip <clipId>`."
   Do not discuss or defend the findings before they are rated.

### 3.6 `/rate-clip <clipId>` skill and the scorer

Rating, one question at a time (aim: under two minutes per clip):
- Per finding: right / partly right / wrong; do the moments show it
  (yes / partly / no); optional note.
- For `nothing-clear` or `unusable`: agree or not.
- Finally: "Anything important it missed?" (optional).
Writes `ratings`, `verdictAgree`, `missed`, `ratedAt` into the record, then
runs `score.ts` and shows the report.

`src/video/accuracy.ts`:

```ts
import type { RatedClip } from './types'

/** Pass bar for the feasibility test. Change numbers here only. */
export const PASS_BAR = {
  minClips: 3,
  /** Fewer findings than this and the round is inconclusive: film more clips. */
  minFindings: 8,
  /** Share of findings rated right or partly right. */
  rightOrPartly: 0.75,
  /** Share of findings rated fully right. */
  right: 0.4,
  /** Share of findings whose moments show the claim (yes = 1, partly = 0.5, no = 0). */
  moments: 0.8,
  /** High-confidence findings rated wrong. */
  maxHighConfidenceWrong: 0,
  /** nothing-clear or unusable verdicts the owner disagreed with. */
  maxDisagreedVerdicts: 1,
} as const

export interface AccuracyReport {
  clips: number
  usableClips: number
  findings: number
  right: number; partly: number; wrong: number
  /** Shares in 0–1; null when findings is 0. */
  rightOrPartlyShare: number | null
  rightShare: number | null
  momentsShare: number | null
  highConfidenceWrong: number
  disagreedVerdicts: number
  /** By confidence: how often each level was right or partly right (calibration). */
  byConfidence: Record<'high' | 'medium' | 'low', { findings: number; rightOrPartly: number }>
  result: 'pass' | 'fail' | 'inconclusive'
  /** One line per bar that was missed, or why it is inconclusive. */
  reasons: string[]
}

export function accuracy(clips: RatedClip[], bar = PASS_BAR): AccuracyReport
export function formatReport(r: AccuracyReport): string // Markdown table + result line
```

Rules:
- Only clips with `ratedAt` count. A finding without a rating is ignored.
- `unusable` clips count in `clips`, not in `usableClips`, and add to
  `disagreedVerdicts` only if `verdictAgree === false`.
- `inconclusive` when `usableClips < minClips` or `findings < minFindings`
  (reasons say which). Otherwise `pass` only if every bar holds; each missed
  bar adds a reason, e.g. `Right or partly right 68% (needs 75%)`.
- Shares are rounded only in `formatReport` (whole percent).

`tools/video-test/score.ts` reads every `.video-test/record/*.json`, calls
`accuracy` and prints `formatReport`. With `--md` it prints the block to
paste into `handoffs/video-coaching/feasibility.md` (3.8).

### 3.7 Learning from ratings (the spec's "self-learning")

Modest and inspectable: **a notes file the owner approves**, not training.

- `coach-notes.md` holds short lessons, one line each, e.g. "From behind,
  a drive that dies at the back wall can look short on the sheets: check zoom
  frames before calling length short." It is appended to the prompt.
- After each **round** (not after each clip), the owner asks the session:
  "propose coach notes from this round". Claude reads the records' wrong and
  partly ratings, notes and `missed`, and proposes at most five additions or
  edits. The owner approves each. The file changes, so `promptVersion`
  changes, so results stay traceable to the prompt that produced them.
- A round is measured with the notes frozen. Lessons apply from the next
  round; the pass decision never counts clips the notes were tuned on.
- Later, in the app, the same loop runs on in-app ratings; that is section 6.

Rejected: fine-tuning (no data, no access); adding rated examples as few-shot
images (token-heavy, revisit after round 1).

### 3.8 The record

`handoffs/video-coaching/feasibility.md` (committed, owner edits after each
round): date, model, `promptVersion`, number of clips by kind, the
`formatReport` block, calibration by confidence, the result, and general
lessons **without** personal detail beyond what the owner is happy to publish
(the repo is public). Per-clip records stay in `.video-test/record/`. This is
spec outcome 5's record for the test phase.

## 4. Data flow and order of events (one clip)

1. Owner films with the guide (`#/film`), copies the clip to the computer
   (e.g. `~/squash-clips/`, outside the repo).
2. `/analyse-clip ~/squash-clips/drive-set-1.mov` → probe → questions →
   sheets → skim → zoom windows → JSON record → plain-text findings.
3. Owner watches the cited moments on their own player.
4. `/rate-clip drive-set-1` → ratings saved → running report.
5. After 3 to 5 clips: `score.ts --md` → `feasibility.md` → commit.
6. After the round: optional coach-notes proposal (3.7); `rm -rf .video-test/<clipId>` frame folders.

## 5. The feasibility test

### 5.1 Clips (one round)

Four or five clips from behind the glass, 30 to 90 seconds each:
- **Two drill clips**: the drive streak drill, forehand and backhand. The
  owner knows the score, so length claims are easy to check.
- **Two rally or game clips** against a partner.
- **Optional fifth, a known-answer clip:** the owner deliberately plays a
  known fault (e.g. a set of short drives) without saying which. Tests
  whether the analysis finds what is really there.

### 5.2 Pass bar

All of, on the round's rated findings (`PASS_BAR` above):
- at least 3 usable clips and 8 findings, else **inconclusive** (film more);
- **≥ 75%** right or partly right;
- **≥ 40%** fully right (a pile of "partly" means vague advice);
- **≥ 80%** of cited moments show the claim (catches confident-sounding
  invention);
- **no** high-confidence finding rated wrong (confidence must mean
  something);
- at most **one** "nothing clear" or "unusable" verdict the owner disagrees
  with.

Also recorded, not gating: minutes per clip, frames seen, and the
known-answer clip's result. If the known-answer fault is not found at all,
say so in `feasibility.md` even on a pass; it weighs on the next design.

### 5.3 Who runs what

- Builder: Parts A and B, tests, and a dry run of the kit on a public
  sample squash clip *the builder does not commit* (or any short video) to
  prove the scripts and skills work end to end. The dry run's coaching
  quality is not judged.
- Owner: films, runs `/analyse-clip` and `/rate-clip` on their computer with
  Claude Code on the best model `/model` offers (thinking tier: this is
  judgement work), fills `feasibility.md`.

### 5.4 Prerequisites on the owner's computer

Claude Code, Node 22.6 or newer, `ffmpeg` (`brew install ffmpeg`), the repo
cloned. `RUN.md` lists them with the exact commands.

### 5.5 Round budget

One measured round. If it is **inconclusive**, add clips to the same round.
If it **fails by a small margin** (right-or-partly 60–74%, every other bar
met), allowed once: update coach notes, re-run on **new** clips as round 2.

### 5.6 If it fails

In order, each a small design of its own:
1. Camera: add a side-on second clip for swing findings, if the misses were
   about mechanics.
2. Pose data: MediaPipe pose keypoints per frame passed to Claude as numbers
   (movement and the T, lunges).
3. A video-native model (Muse), as the spec allows, on the same clips and
   the same rating flow, so results compare directly.
Stop and talk to the owner before any of these.

## 6. After a pass: recommended in-app direction (not to build now)

Recorded so the next design session starts from it; the owner decides then.

- **Frames on the phone, not video upload.** The app reads the clip with a
  `<video>` element and draws frames to a canvas: sheets first, then the
  zoom windows the model asks for. Clips never leave the phone.
- **A small server holding the key:** a Cloudflare Worker (free tier) with a
  Claude Console API key as a secret (billed separately from the owner's
  plan; console.anthropic.com, `ant auth login` for local work). The app
  never holds the key. Two-step protocol: sheets in → windows requested →
  zoom frames in → `Analysis` JSON out, using `claude-opus-5-5` with
  structured output against the same schema and the same prompt file.
- **Identity:** a single passcode stored as a Worker secret and entered once
  on the phone. Enough for one tester; real accounts only when opening up.
- **Waiting state that can be left:** needs the Worker to queue the job and
  keep the result for a short time (e.g. Workers KV, 24 h). The design must
  weigh this against "keep the app open while it runs".
- **On the phone:** Dexie version 3 adds `analyses` and `ratings` tables
  storing the `Analysis` and `FindingRating` types above; the home screen's
  state 2 reads the latest analysis; `accuracy()` powers a small accuracy
  card (spec outcome 5) on Progress.
- Cheaper interim the owner declined for now: a manual bridge (export a frame
  pack, run `/analyse-clip`, import the JSON).

## 6b. Prototype as a Claude artifact (approved by the owner 2026-12-06)

Round 1 passed. The owner chose to prototype in-app analysis as a Claude
artifact, opened in the Claude desktop app, instead of the server in
section 6. It replaces section 6 for now; section 6 stays the route for
putting analysis inside the squash PWA later.

Owner decisions: results may arrive while the page is open (leaving and
coming back comes later); one user, no passcode; no API key, analysis runs on
the owner's own plan through the artifact's `sample` capability.

**Flow (one clip).**
1. Pick a video file; fill in who you are (clothing), kind (rally, drill,
   game), level (optional) and "what do you expect?" (optional, asked first).
2. On the device, a `<video>` and a canvas cut contact sheets: 3x3 tiles,
   time burned on each tile, 3 tiles a second. If the clip needs more sheets
   than `sample.limits().images.maxCount` allows, tiles are spaced further
   apart to fit. The video is never uploaded.
3. Call 1 (`sample.json`, `modelTier: "complex"`, sheets as images): the
   coaching prompt and coach notes, verbatim, plus "do method steps 1 and 2;
   reply with rallies and up to 5 candidate patterns, each with the zoom
   windows (at most 2 s) that would prove or disprove it". At most 8 windows.
4. The page cuts each window at 4 frames a second into 2x2 grids (large
   tiles, time on each) and sends them in call 2 with call 1's notes: "do
   method steps 3 to 5; every cited moment must lie in a window you were
   shown; reply with verdict, findings and cannotSee". The page fills the
   bookkeeping fields of `Analysis` itself.
5. Results: findings with moment chips that seek the video, then the same
   rating questions as `/rate-clip`. Records (`RatedClip`, no media) go to
   the artifact's `db`, so a Claude session can read them back.
6. A running report uses the `accuracy()` rules and pass bar, scored only
   on the newest prompt version (review F1).

**Files.** `tools/video-test/artifact/page.html` (template) and `build.mjs`,
which injects `coach-prompt.md` and `coach-notes.md` verbatim, so the
`promptVersion` (sha-256 of the two, first 8 hex) matches the files. The
built page is published as an artifact, not committed.

**Not in the prototype:** leaving and coming back, more than one user, links
into the squash PWA, skill pages from findings.

**Risks.** iPhone HEVC `.mov` may not decode in every viewer (the page says
to re-export as "Most Compatible"); the per-call image cap is only known at
run time; each clip spends two complex-tier calls of the owner's usage.

## 7. Privacy

- Clips stay on the owner's computer. Frames go to Anthropic only through
  the owner's own Claude Code session.
- Nothing personal is committed: `.video-test/` is gitignored; frames,
  per-clip records and notes stay local. `feasibility.md` holds aggregate
  numbers and general lessons.
- After a round, delete the frame folders (`RUN.md` says how). Keep
  `record/` until the in-app design is done, then delete or keep as the owner
  prefers.
- `coach-notes.md` is committed and goes into a public repo: lessons must be
  general ("check zoom frames before calling length"), never about the owner
  personally. The `/analyse-clip` and notes-proposal steps say so.

## 8. Tests

`src/video/accuracy.test.ts` (Vitest, no DOM), with a small `clip()` builder:
1. Empty input → `inconclusive`, reasons mention clips and findings.
2. 3 clips, 8 findings: 5 right, 2 partly, 1 wrong, all moments yes, no
   high-wrong → `pass`; shares 0.875 / 0.625 / 1.
3. Same but 4 right, 1 partly, 3 wrong → `fail`, reason
   `Right or partly right 63% (needs 75%)`.
4. 8 partly, 0 right → `fail` on `right` only.
5. Moments: 4 yes, 4 no → share 0.5 → `fail` on moments; `partly` counts 0.5.
6. One high-confidence finding rated wrong, all else passing → `fail`.
7. Two `nothing-clear` clips with `verdictAgree: false` → `fail` on verdicts;
   one is fine.
8. `unusable` clip: counts in `clips`, not `usableClips`; 2 usable → `inconclusive`.
9. Unrated clip (`ratedAt` missing) and unrated finding are ignored.
10. `byConfidence` counts per level.
11. `formatReport` contains the result word and whole-percent shares.

`src/ui/nav.test.ts`:
12. `visibleTabs({ ...FEATURES, levelsTab: false })` has no `levels`;
    with `true` it has Today, Levels, Progress in that order.

`src/data/focus.test.ts` (existing, add one):
13. `focusList` with `matches: []` and no results returns the straight drive
    with the "Not practised yet" reason (what the home shows with matches off).

Existing tests for matches and the level suggestion stay and must pass.

Builder checks: `npm test`, `npm run build`, and `node --check
tools/video-test/frames.mjs`; a dry run of `frames.mjs probe|sheets|zoom` on
any short video (not committed).

## 9. Owner smoke check

At phone width, light and dark:
1. Tab bar shows Today and Progress only.
2. Today: "Your coaching", the Analyse-a-clip hero with "In testing", How to
   film, Practise meanwhile with drill focus, one "Log a drill score" button.
   No match button, no level suggestion, no pick-level card.
3. How to film reads well at the court.
4. Log sheet: drill only, no Drill/Match switch.
5. Progress: drill cards and "Your level" link; no matches, no suggestion.
   The link opens Levels and picking a level still works.
6. Skill page: the "Film a clip" card.
7. Flip `FEATURES.matches` to `true` locally: match logging and history come
   back with old data intact. Flip back.
8. On your computer: `/analyse-clip` on one clip, then `/rate-clip`, and see
   the running report.

## 10. Build order

1. `src/features.ts`, `src/ui/nav.ts` + test, the gating edits (2.2). Commit.
2. `filming.ts`, `Filming.tsx`, route, skill-page card. Commit.
3. Today rewrite (2.3 state 1) + focus test. Check at phone width. Commit.
4. `src/video/types.ts`, `accuracy.ts` + tests. Commit.
5. `frames.mjs`, `score.ts`, `.gitignore`. Dry run. Commit.
6. `coach-prompt.md`, `coach-notes.md` (empty heading), the two skills,
   `RUN.md`, `feasibility.md` template. Commit.
7. `build-notes.md`, `STATUS.md`.

## 11. Risks

- **The ball is tiny on a phone clip.** At 640-px tiles a squash ball may be
  a few pixels; landing spots may come from zoom frames only. The test is
  what tells us; `moments` share and the known-answer clip are the probes.
- **Plausible generic advice** ("get back to the T faster") rated "partly
  right" because it is always somewhat true. Guarded by the `right ≥ 40%`
  bar, the moments check, and the owner's expectation written first.
- **Owner as the only judge.** One club player rating their own coaching is
  a weak ground truth. Acceptable for the test; before opening up, a coach
  rating a sample is worth suggesting.
- **Token cost per clip** in the owner's plan: ~20–30 sheets plus up to
  ~12 × 40 zoom frames could hit usage limits. The zoom budget caps it;
  minutes and frames are recorded to size the API cost later.
- **Hiding by constants** means a code change to switch back. Intended.

## 12. Open questions for the owner

None block the build. Worth a look:
1. The repo is public: happy with aggregate results in `feasibility.md`, or
   keep even those local?
2. Would a club coach rate the same 3 to 5 clips once? It would make the
   pass decision much more trustworthy.
