Status: approved · 2026-12-25 · architect (claude-opus-5-6); approved by the owner
2026-12-25

# Design: swing review in the app

Follows the standalone test (`design.md`, `swing-test.md`). Reads with `spec.md`.
Needs the code in PR 3 (`src/swing/`) merged first.

## Where we start from

- The owner accepted the test on 2026-12-25 at **one pass and one miss of two**
  swings in round 2. It is an accepted result, not a pass of the original bar.
  The scores stay as recorded.
- Owner decisions: ready and recovery may be loose; behind angles are enough for
  now; other angles come when they are needed.
- **None of the test ran by itself.** Claude, in a session, chose the swings,
  found contact, marked court points, planted feet, marked joints twice and
  fixed marks after looking at an overlay. The app has to do all of that.

### What was measured for this design

A body tracker that runs in a browser (MediaPipe Pose Landmarker) was run on the
three swings already judged (round 1 clip 1, round 2 clips 1 and 2), starting
from one simulated tap on the player at contact.

| Question | Result |
|---|---|
| Does it find the player? | Around the swing, yes on all three. About a second before contact it jumped to the opponent on two of three, where the players crossed. |
| Is the body right? | By eye, often closer to the video than the test's replay, legs and head above all. |
| Is the hitting arm right at contact? | Heavy model: 2 of 3. Full model: 1 of 3. The arm was drawn hugging the body. |
| Does it know when it is wrong? | **No.** It gave the wrong wrist a visibility of 1.0. |
| Does it see the racquet? | No. It has no such point. |
| Can code find the backswing from its wrist? | Within 1 frame of the agreed frame on all three. |
| Can code find the follow-through? | Within 1 frame on round 2, 2 to 3 frames early on two runs. |
| Can sound find contact? | No. One hit had a clear sound within a frame; another had none. |

Three swings, and the timing rules were tuned on the same three, so this shows
what is possible, not how often it works. Speed was about 0.1 s a frame on a
server; a phone has not been timed.

**So:** the tracker is good at the body and blind to the racquet; Claude reads
the arm and racquet but is slow. Use both, and let each check the other.

## Approach

Think of two line judges. When both call the same spot, it is drawn solid. When
they differ, it is drawn faded.

1. The player picks a clip and **taps themselves at the moment they hit the
   ball**. That one tap gives the time, the shot and which player they are.
2. The **tracker**, on the device, follows them for 1.3 s before and 2.5 s after.
3. **Claude** reads cropped stills: court lines, the key moments, then joints
   and racquet.
4. The test's own solver and renderer turn both sets of marks into the replay.
5. **Claude** writes one to three coaching points from the stills and the
   measured numbers. Each names a lesson cue already in the app.
6. The top point becomes the first item on Today, with its drill. After practice
   the app asks for a new clip and compares.

This also mends the test's weakest spot: its two "independent" passes were the
same model twice, so their agreement said little.

**Where it runs (owner, 2026-12-25):** the
whole squash app is published as a private page inside Claude. Claude calls use
the owner's own plan. No server and no key. This extends the choice made for
video coaching on 2026-12-06.

Rejected:
- *Installed app plus a small server now:* the right home for a product, but it
  adds an account, a key and a bill before the automatic version is proven. The
  `Reader` interface below is the only part that would change.
- *Tracker only:* free and offline, but wrong at contact, the moment that
  matters most, and it sounds certain when it is.
- *Claude only, as in the test:* slower, and nothing independent to check it.
- *A separate swing page beside the app:* findings could not reach drills and
  progress without copying them by hand.
- *Finding shots automatically:* the spec leaves it for later, and one tap also
  answers "which one is you?".

## What the player sees

### 1. Today

The hero card becomes **"Review my swing"**, button "Choose a clip", with "How to
film" beside it. Outside Claude, the button is replaced by "Open the app in
Claude to review a swing".

Below it:
- **After a review:** "Work on this" is the first focus item (see The loop).
- **When it is time to check:** "You've practised this three times. Film it
  again and see what changed."

### 2. Pick the shot (`#/swing/new`)

- File picker, then the video with a scrubber, previous and next frame.
- One instruction: **"Stop where you hit the ball, then tap yourself."**
- A ring appears where they tapped. Button: "Review this shot".
- Side is Forehand. Backhand is shown as "Coming next" (see Scope).
- First time only: height, in cm, with "Used only to size the figure." Saved.

### 3. Reading (same screen)

Three lines that tick off as they finish: "Following you", "Reading the swing",
"Building your replay". A Stop button. If the page is closed, the review is
lost, and the screen says "Keep this open". Nothing else is asked.

### 4. The review (`#/swing/<id>`)

Top to bottom:
1. **Clip and mannequin side by side**, synced as in the test page: stacked on
   an upright phone, video on top. Play, scrub, speed, frame steps, view switch.
2. **Moment chips:** Backswing, Contact, Follow-through. Ready and Recovery sit
   smaller, marked "about". A chip whose time is unsure has a dot and "Check
   this". **"Move"** beside the selected chip steps it a frame at a time; moving
   one refits the replay without calling Claude.
3. **"Work on this"**: the one main point. Title, one or two sentences, a chip
   that jumps to the moment, "Sure", "Fairly sure" or "A guess", and two
   buttons: **"See it"** (the lesson, opened at that cue) and **"Practise"**
   (the drill).
4. **"Also noticed"**: at most two more, same form, smaller.
5. **"Measured"**: the numbers below, each with what it means.
6. **"Couldn't see"**: always includes the racquet face.
7. **Rate it:** under each point, Right, Partly, Wrong. Optional, one tap each.
   Under the replay: "Is this your swing?" Yes, Partly, No.

A later visit has the replay and the findings. The video is not stored, so it
offers "Choose the clip again" to watch them together.

### What it says when it can't

| Case | What happens |
|---|---|
| Two people cross and the tracker is unsure | The replay starts after that point. "You crossed with another player here, so the replay starts at 0:07." |
| Court lines can't be read | No mannequin. The tracked figure is drawn over the clip, with findings. "I couldn't place the court, so there's no replay." |
| Tracker and Claude disagree on the arm at contact | Arm faded, and no point may rest on it |
| Player not found at the tap | "I couldn't find you there. Tap your shirt." |
| Not a forehand drive | "This looks like a different shot." No findings. The player may continue for the replay only |
| Usage limit or lost connection | Finished steps are kept in memory; "Try again" resumes |

## The loop: from a clip to getting better

```
clip ─▶ finding ─▶ Today: "Work on this" ─▶ drill with that cue ─▶ scores
  ▲                                                                   │
  └──── "Film it again": better, same or can't tell ◀── 3 sessions or 14 days
```

**A finding is one of the lesson's cues.** Claude picks from this list and may
not invent another. That is what makes every point lead somewhere.

| Point id | Says | Lesson cue (`straight-drive`) | Focus area | How it is judged |
|---|---|---|---|---|
| `prep-late` | Racquet back late | 0, Racquet up early | straight-drive | Claude's judgement |
| `contact-behind` | Ball hit behind the front foot | 1, Side-on | straight-drive | Claude's judgement, never "Sure" from behind |
| `contact-cramped` | Ball too close to the body | 1, Side-on | straight-drive | Claude's judgement |
| `base-high` | Standing tall at contact | 1, Side-on | straight-drive | Judgement plus knee band |
| `head-moves` | Head moving through contact | 1, Side-on | straight-drive | Measured |
| `finish-wrap` | Finish wraps round the body | 2, Aim above the line | straight-drive | Claude's judgement |
| `recover-slow` | Slow back to the T | 4, Straight back | movement-t | Measured |

**One swing is not a habit.** The biggest risk is an app that rewrites your
training because of one odd shot. So:

- Seen in one swing: "In this swing". It can lead Today, worded as something to
  check.
- Seen in at least 2 of the last 3 reviewed swings: "A habit". It outranks
  everything else.
- "Review another shot from this clip" sits at the end of every review, and
  reuses the court reading, so the second swing is quicker.
- A point rated Wrong never reaches Today or Progress.

**Practice carries the cue.** "Practise" opens the existing drive streak sheet
with a line at the top: "Think: racquet up early". The saved score remembers the
cue. Logging stays under a minute, and nothing extra is asked.

**Checking again.** After 3 scores with that cue, or 14 days, Today asks for a new
clip. The new review is told the old point and must answer *better*, *same* or
*can't tell*, with a moment. Two swings in a row without the point retire it:
"Racquet up early: fixed".

**Progress** gets a "Your swing" card: one row per point, a dot for each reviewed
swing (seen, not seen, couldn't tell), newest on the right. The measured numbers
sit under it as trends once there are three swings. Drill cards are unchanged.
The drive streak chart marks the scores logged with a cue.

**Rally coaching** (the video coaching page) stays separate for now. Its findings
use the same focus areas, so they can join Today through the same rule later.

## The numbers

Only what a behind clip can support. All use the refined moments.

| Shown | How | Limits |
|---|---|---|
| Forward swing, in ms | contact minus backswing | "± one frame", in ms at the clip's rate |
| Head movement, in cm | furthest ear-midpoint distance from contact, 3 frames either side at 30 fps (0.1 s), scaled by torso length | Repeated within 2 cm between two trackers. Camera view only. Compared with your own swings, not an ideal |
| Back near the T, in s | contact to the hips within 1.2 m of the T, on the court plane | "Not in the clip" if it ends or they are lost first |
| Knee bend | deep, medium, tall, from the front knee | No degrees: two trackers differed by 7 to 31° on the same frame. Shown only if tracker and Claude give the same band |

Bands for the front knee: deep under 115°, medium 115 to 145°, tall over 145°.
First drafts, like the drill targets. `head-moves` and `recover-slow` need three
of the player's own swings before they can be raised, and then only when this
swing is worse than their median by 30% or more.

## Follow-through, defined

This was left open by the test. The owner's three marks fall 4 to 5 frames after
contact at 30 fps, once the hand has come across and slowed, later than
"arm at full stretch".

> **Follow-through:** the end of the swing. The hitting hand has come round in
> front of the body and has slowed down.

It replaces the wording in `marking-guide.md`. Recorded results do not change.

## Architecture

```
                 device                                   Claude (sample)
clip ─▶ frames.ts ─▶ tracker.ts ─▶ track (every frame)
             │             │
             ├─ 1 frame + zooms ───────────────────────▶ readCourt ─▶ camera gate
             ├─ sheets, every frame near contact ──────▶ readMoments ─┐
             │             └─ moments.ts (code's own) ─▶ settle ◀─────┘
             ├─ crops of the planned frames ───────────▶ readJoints
             │                                              │
             └────────── combine.ts ◀── track + marks ◀─────┘
                              │
                        fitSwing ─▶ metrics.ts ─▶ coach ─▶ SwingReview ─▶ store
```

### Tracker (`src/review/tracker.ts`)

- `@mediapipe/tasks-vision`, pinned at 1.5.0 (Apache-2.0), loaded only on the
  swing routes. Model: `pose_landmarker_heavy` (float16, 30.6 MB). Its WASM and
  model are served as files beside the page, fetched by relative path, and
  downloaded by `tools/fetch-pose-model.mjs` (checks a pinned SHA-256; not
  committed).
- IMAGE mode, `numPoses: 2`, detection confidence 0.3, on a square crop of 768 px.
- Runs outward from the tapped frame, forwards then backwards:
  - first crop: centre on the tap, half-size 0.31 × frame height;
    choose the pose whose torso is nearest the tap;
  - then: crop half-size 0.8 × body height, centred on the last torso plus its
    velocity (0.6 new, 0.4 old);
  - accept the pose nearest that centre if within 0.22 body heights, else lost.
- **Body height** = 3.4 × shoulder-to-hip length, smoothed 0.95 / 0.05.
- **Stop rule.** The track ends, in that direction, at the first of: 4 lost frames
  in a row; another person's torso within 0.35 body heights; or the shirt and
  shorts colour (median Lab of two torso patches) moving more than 18 from the
  value at the tap for 3 frames. Everything beyond is thrown away. In the
  measurement, jumps to the opponent looked like good tracking, so a short
  honest replay beats a long wrong one.
- The track must reach 0.35 s before and 0.35 s after contact, or the review
  stops with the "couldn't find you" message.

```ts
export interface TrackedFrame { frame: number; px: Vec2[]; visibility: number[] } // 33 landmarks, full-frame pixels
export interface Track { frames: TrackedFrame[]; bodyPx: number; endedEarly?: { side: 'before' | 'after'; frame: number; why: 'crossed' | 'lost' } }
export function follow(src: FrameSource, tapFrame: number, tap: Vec2, on: (done: number, of: number) => void, signal: AbortSignal): Promise<Track>
```

### Frames (`src/review/frames.ts`)

No ffprobe here. The window (1.3 s before to 2.5 s after the tap) is played once,
muted, at 0.25×, collecting `mediaTime` from `requestVideoFrameCallback`. Gaps
over 1.6 × the median spacing are filled evenly, and those frames are never used
for a "sure" moment. Seeks land 40% into a frame (move `seekTime` and
`useFrameVideo` from the test page to `src/ui/frameVideo.ts`). If the browser
lacks the callback, stop: "Try Safari or Chrome, up to date."

### Claude's part (`src/review/reader.ts`)

```ts
export interface Reader {
  court(images: Blob[], ctx: CourtCtx): Promise<CourtMark[]>
  moments(sheets: Blob[], ctx: MomentCtx): Promise<{ shot: 'forehand-drive' | 'other'; events: Events }>
  joints(crops: Blob[], ctx: JointCtx): Promise<FrameMarks[]>
  coach(crops: Blob[], ctx: CoachCtx): Promise<Coaching>
}
export async function openReader(): Promise<Reader | null> // claude.use('sample'); null outside Claude
```

`src/review/claudeReader.ts` implements it with `sample.json`,
`modelTier: 'complex'`, `cache: false`, `signal`. Split images by
`limits().images.maxCount`; never assume a number. `court` and `moments` run
together, then `joints`, then `coach`: four calls when the limits allow, three
for another shot from the same clip.

| Call | Sees | Asked for |
|---|---|---|
| court | The tap frame, plus its four quarters enlarged | At least 6 named points (`courtPoints.ts`), centre of the painted line, or fewer if it can't see them |
| moments | Every frame from 14 before to 12 after contact at 30 fps (same time span at other rates), 6 to a sheet, numbered | Five moments with `seen` or `blurred`, and whether it is a forehand drive |
| joints | One 768 px crop per planned frame with a faint grid | The 16 joints, as `marking-guide.md` |
| coach | Crops at backswing, contact, follow-through and 2 either side; the numbers; which parts are sure; the previous point | `Coaching` |

Rules for every prompt:
- Text in `src/review/prompts/*.md`, imported raw. `promptVersion` is a hash of
  them all, stored with each review.
- **Claude is never shown the tracker's or the code's answer** in moments and
  joints. Agreement must mean something.
- Every reply is checked by hand-written validators in `validate.ts`: known ids,
  frames that were shown, numbers in range. A bad reply is asked for once more
  after the player presses "Try again", never in a loop.
- Text from Claude is rendered as text, never as HTML.

```ts
export interface Coaching {
  points: { id: PointId; title: string; reason: string; moment: KeyPosition; frame: number; confidence: 'high' | 'medium' | 'low' }[] // 0 to 3, most important first
  previous?: { id: PointId; verdict: 'better' | 'same' | 'cannot-tell'; frame: number }
  notSeen: PointId[]     // looked for, clearly not present
  cannotTell: PointId[]
}
```

Code then enforces, whatever Claude says: a point resting on a faded part is
dropped to low; `contact-behind` is capped at medium; measured points are removed
unless their number agrees; an empty list is a good answer, shown as "Nothing
stands out in this swing."

### Moments (`src/review/moments.ts`)

From the tracked hitting wrist, relative to the hip midpoint, in body heights,
median-filtered over 3 frames. `v[i]` is the speed from frame i to i+1. Windows
are given in frames at 30 fps and scaled by the frame rate.

- **Contact:** the tap. Claude may move it by up to 3 frames.
- **Backswing:** peak = largest `v` in the 12 frames before contact. Walk back from
  it while the previous step is at least 50% of the peak.
- **Follow-through:** peak = largest `v` in the 8 frames after contact. The first
  frame after that peak where `v` falls under 40% of it.

Settling, for each of the three: within 1 frame of each other, use Claude's and
call it sure. Otherwise use Claude's and mark it "Check this". A moment the player
moves is always sure, and is stored as theirs. Ready and recovery are Claude's
alone and never sure.

### Combining marks (`src/review/combine.ts`)

Builds the `Marks` that `fitSwing` already takes: pass one is the tracker, pass two
is Claude.

- Joint map: head = ear midpoint; hand = wrist; toe = foot index; rest direct.
  The tracker has no `racquetHead`.
- Tracker joints are `seen` at visibility 0.5 or more, else `blurred`.
- **Left and right:** if swapping the tracker's legs (or arms) on a frame brings
  them at least 30% nearer to Claude's, swap them.
- **Hitting elbow and hand:** if the two differ by over 12 cm, keep Claude's only,
  `blurred`. For any other joint that far apart, keep both, `blurred`.
- **Racquet head:** Claude's only. `partsSure` gains a per-joint
  `singleSource` flag: the racquet may be sure when Claude says `seen`, the
  hand is sure, and the head is 45 to 75 cm from the hand in the picture's scale
  or less if it points at the camera. Otherwise it is faded.
- **Plants:** an ankle moving under 0.012 body heights a frame for 4 frames or more is a
  plant; every other marked frame gets a one-frame plant. This replaces the hand
  marking in the test.
- `plan.ts` gains a `window` argument: 1.3 s before to 1.2 s after contact. The
  replay covers that. The rest of the track is used for recovery time only.

The camera gate stays at 8 px. The fit runs in a Web Worker so the page stays
responsive.

### Data

Dexie stays what the screens read. In Claude, the page's database is the lasting
copy, because browser storage inside a page can disappear.

```ts
// db.ts, version 3
export interface DrillResult { /* existing */ uid: string; cue?: PointId }
export interface SwingReview {
  id: string; at: number; side: Side
  /** Same for several shots from one clip. A hash of size, duration and first frame. */
  clipKey: string
  tapTime: number; promptVersion: string
  swing: Swing | null              // null when the court could not be read
  moments: Record<KeyPosition, { frame: number; sure: boolean; by: 'agreed' | 'claude' | 'player' }>
  metrics: { forwardMs: number; frameMs: number; headCm: number | null; backToTs: number | null; knee: 'deep' | 'medium' | 'tall' | null }
  coaching: Coaching
  ratings: Partial<Record<PointId, Rating>>
  isMine?: 'yes' | 'partly' | 'no'
  endedEarly?: Track['endedEarly']
}
```

- `version(3).stores({ drillResults: '++id, &uid, drillId, [drillId+side], at', swings: 'id, at, clipKey', outbox: '++n' })`,
  with an upgrade that gives existing scores a `uid`.
- `src/data/cloud.ts`: `startCloud()` runs when `claude.use('db')` resolves. It
  copies `drillResults/<uid>`, `matches/<uid>`, `settings/<key>` and `swings/<id>` into
  Dexie, then subscribes. Every write in `db.ts` goes to Dexie and to `outbox`; the
  outbox is sent in order and retried on the next write or reload. Deletes are
  sent as deletes. Matches get a `uid` the same way. Outside Claude nothing
  changes, and the outbox is not written.
- A cached or failed read never deletes local rows.
- **The clip and its frames are never saved.** Crops go to Claude for that review
  only.

### Focus list (`src/data/focus.ts`)

`focusList` gains `swings: SwingReview[]` and a first rule, `'swing'`:

1. Points still open (not retired, not rated Wrong), habits first, then the
   newest review's top point. At most **one** swing item, so drills keep a place.
2. Existing rules follow, unchanged.

`src/data/swingPoints.ts` holds the pure logic: `pointStates(swings)` gives
`open | habit | fixed` per point with its history, and `checkDue(point, results,
now)`. Constants sit together in `SWING_RULES` (`habitSeen: 2, habitOf: 3, fixedAfter:
2, checkAfterScores: 3, checkAfterDays: 14, ownBaseline: 3, worseBy: 0.3`).

`FocusItem` gains `cue?: PointId`; `LogSheet` gains `cue?: PointId` and passes it to
`logDrillScores`.

## Visual and motion

- Tokens and components from `src/styles.css`. Light and dark. 44 px targets.
- The replay follows `design.md`: the video leads, unsure parts at 35%, dashed
  racquet ring, "Faded = not sure".
- Reading: a tick draws in 0.2 s as each line finishes. No fake percentage; only
  tracking has a real count.
- "Work on this" uses the existing focus-card entrance (y 8, 0.2 s).
- Better, same or can't tell: a word and an icon, never colour alone.
- Reduced motion: no autoplay and no entrances.
- Budget: one figure solve and one draw per video frame.

## Scope of the first version

**In:** right-handed forehand straight drive, filmed from behind, one shot at a
time.

**Later, in this order:**
1. **Backhand straight drive.** The spec wants it in the first version, but the
   solver leans on a stock swing for what the video hides, and there is no
   backhand clip yet. It needs that animation designed first.
2. Side-on clips. `Angle` already has `side`; it needs its own check.
3. Finding shots automatically, then left-handers.
4. The installed app with a server, through `Reader`.

## Build order, with two gates

| Step | What | Gate |
|---|---|---|
| 0 | **Page check.** A private page that loads the tracker files, picks a clip and times 60 frames; prints `sample.limits()` | The owner opens it once on the phone they will use. Under 90 s for the full window, and images allowed. If the heavy model is too slow, use `full` and rerun step 1 |
| 1 | Pipeline without screens: `src/review/`, with a bare page that runs it | **Automatic bar, below** |
| 2 | Pick, read and review screens | |
| 3 | Data, sync, focus rule, cue in the drill sheet, Progress card | |
| 4 | Whole app published in Claude; `FEATURES.swingReview` on | |

Steps 0 and 1 come first because they can sink the idea. No screens before then.

### Automatic bar

Run with no help beyond the tap. Two sets:

- **Known swings:** the three already judged. A sanity check only, since the rules
  were tuned on them.
- **New swings:** three forehand drives from footage nobody has marked. About 30
  seconds of solo drives from behind is enough. The owner marks backswing,
  contact and follow-through before seeing the result.

Pass, on the new swings:
- (a) "Is this your swing?" is yes on at least 2 of 3;
- (b) backswing, contact and follow-through all within 2 frames on at least 2 of 3;
- (c) nothing solid is clearly wrong;
- (d) at least half the parts are solid at contact. The test drew about a third
  solid, which let (c) pass with little to check.

Coaching points are then judged on real use with `accuracy()` and `PASS_BAR`
from `src/video/accuracy.ts`: 8 rated points, 75% right or partly right, 40% right,
no "Sure" point rated wrong. Until that passes the card says **"In testing"**.

If the bar fails: on timing, the player confirms the three moments before the
replay is built. On the arm, Claude marks every frame within 5 of contact rather
than the planned ones. If neither helps, stop and talk to the owner.

## Changes, file by file

| File | Change | What |
|---|---|---|
| `src/review/{frames,tracker,moments,combine,metrics,reader,claudeReader,validate,run}.ts` | create | Above. `run.ts` orders the steps, keeps finished ones, reports progress |
| `src/review/fit.worker.ts` | create | `fitSwing` off the main thread |
| `src/review/prompts/{court,moments,joints,coach}.md` | create | Claude's instructions |
| `src/content/swingPoints.ts` | create | The seven points: id, title, skill, cue index, area, drill |
| `src/data/swingPoints.ts` | create | Habit, fixed, check due |
| `src/data/cloud.ts` | create | Sync with the page's database |
| `src/data/db.ts` | modify | Version 3, `uid`, `cue`, swings, outbox |
| `src/data/focus.ts`, `hooks.ts` | modify | The swing rule; `useSwings` |
| `src/swing/{plan,sure,types}.ts` | modify | `window` argument, `singleSource`, free clip ids |
| `src/ui/{frameVideo.ts,SwingStage.tsx}` | create | Moved from the test page, which then imports them |
| `src/screens/{SwingNew,SwingReview}.tsx` | create | Screens 2 to 4 |
| `src/screens/{Today,Progress,SkillScreen}.tsx` | modify | Hero, focus item, "Your swing" card, open at a cue (`#/skill/straight-drive?cue=0`) |
| `src/ui/{LogSheet,DrillProgress}.tsx` | modify | The cue line; marked scores |
| `src/App.tsx`, `src/features.ts` | modify | Routes; `swingReview: false` until step 4 |
| `tools/fetch-pose-model.mjs` | create | Model and WASM, checked by hash |
| `vite.config.ts` | modify | `preview-page` build copies the model files; the installed build leaves them out |
| `tools/swing-test/marking-guide.md` | modify | Follow-through wording |

The test's behaviour must not change: `src/swing/` tests stay green.

## Privacy

- The repo is public. No clips, frames, tracks, reviews, height or ratings in it.
  Tests use made-up tracks.
- The page is private to the owner. Stills go to Claude on their account. The
  video never leaves the device, unlike the test page, which held copies.
- Other people appear in rally clips. Crops follow the player, but an opponent
  can be in them. Another reason to prefer solo clips.
- When the test ends, remove its hosted clips. That is the owner's call.

## Tests

- `moments`: made-up wrist paths give the right frames at 30 and 60 fps; a loop
  running into contact is not a backswing; a flat path gives "Check this".
- `tracker`, with a fake detector: follows through a 3-frame gap; stops when a second
  torso comes near; stops on a colour change; never returns frames past a stop.
- `combine`: swapped legs are put right; an arm hugging the body loses to Claude's
  and is not sure; plants from still ankles; output runs through `fitSwing`.
- `metrics`: known heads, hips and knees give known values; missing data gives null.
- `validate`: each malformed reply is refused, including unknown points, unseen
  frames and more than 3 points.
- `run`: resumes after a failed call without repeating finished ones; Stop aborts;
  court failure still gives findings.
- Rules after `coach`: faded part lowers confidence; `contact-behind` never high.
- `swingPoints`: 1 of 1 is not a habit, 2 of 3 is; Wrong is ignored; two clear
  swings retire a point; "can't tell" does neither; check due at 3 scores or 14 days.
- `focus`: one swing item at most; existing tests unchanged with `swings: []`.
- `db`: the version 3 upgrade keeps every score and gives each a unique `uid`.
- `cloud`, with a fake database: two devices merge; offline writes arrive later;
  an empty cached read deletes nothing.
- Browser, 390 and 1280 px, light and dark, with a fake `Reader` and the synthetic
  clip from `e2e.mjs`: pick, tap, read, review, move a moment, rate, practise, see it on
  Today and Progress.

Owner's smoke check:
1. Choose a clip on your phone, tap yourself, and get a review without any help.
2. The top point is on Today; "Practise" shows its cue.
3. Log a score, reload, and it is still there on another device.

## Risks

- **Claude marking joints in one call is unproven.** In the test it had a session,
  tools and a second look. Step 1 finds out before screens are built.
- **Phone speed and memory** with a 30 MB model. Step 0 finds out.
- **Heavy use of the owner's plan:** about four image calls a review on the
  strongest model. Step 1 records what a review uses.
- **Contact point and depth are weak from behind.** Hence the caps. Side-on is
  what fixes it.
- **Advice from one swing.** Hence habits, "In testing" and ratings.
- **The Claude page needs a connection** and is separate from an installed copy.
  Scores already logged elsewhere do not move over.
- **Only one player's footage** has been seen, from one club.

## Questions for the owner

None open. The owner chose where it runs and approved the design on 2026-12-25.
