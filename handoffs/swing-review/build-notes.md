Status: built · 2026-12-23 · builder (claude-sonnet-5-6)

# Build notes: swing-review test

Built as designed. Nothing in the app changes on screen, and the app bundle
holds nothing from `src/swing/`. **No real footage was used.**

## Checks

- `npm test`: 16 files, 140 tests passed.
- `npm run build` and `npx tsc -b`: pass.
- `node tools/swing-test/e2e.mjs`: passes. Three made-up clips go through probe,
  tap, match, camera gate, plan, crops, fit, overlay, freeze, every page step, a
  fix round and score, in headless Chromium at 390 px and 1280 px, light and
  dark. Video and mannequin showed the same frame after 20 random seeks on each.
- The private page is published with `{ db: {} }`, owner only. Its database is
  empty. It has not been opened on a phone.

On made-up marks with 6 cm of error, the median over five swings per camera is
within the design's limits (6 cm from the clip's view, 12 cm in 3D, 10° chest
turn). Single swings can be worse: one side-on case was 15 cm off in 3D.

## For the reviewer and owner

- **The bar's part (c) can pass with nothing to test.** A part is solid only when
  both marking passes agree within 6 cm. In the made-up run, with 6 cm of
  marking error, most of the mannequin was drawn faded. If real marking is that
  loose, almost nothing can be tapped as wrong. The bar is unchanged; the record
  now also prints how many parts were drawn solid (of 30) per clip.
- The made-up marks are random error only. Real marking can be biased in the
  same way in both passes, which this cannot show.

## Deviations

1. **Renderer clips to the near plane.** The side-on camera stands inside the
   court, so part of the court is behind it. Without clipping it drew garbage.
   Views with everything in front are unchanged.
2. **Legs have to reach.** The fit penalises over-stretched limbs on marked
   frames, then lowers the pelvis a few cm where a foot mid-step between two
   marked frames would be out of reach. Needed for the 1.04 stretch limit.
3. **Plants with a hidden ankle** use the toe marks. A plant with neither is
   dropped.
4. **26-frame cap.** A long window needs more frames at the designed spacing, so
   the spacing outside backswing to follow-through is widened until it fits.
5. **Accuracy tests use the median of five altered swings** per camera, not one.
6. **Test noise:** "6 cm of noise" is read
   as the typical distance off, not 6 cm on each axis.
7. **Page details:** split into a few more files than listed (`App.tsx`,
   `steps.tsx` and helpers). The height field sits below the clip so both
   pictures fit on a phone. In step 6 the solid parts are buttons to tap, not
   the mannequin itself. After tapping, Claude sets `started` on the clip to lock
   it. The swing document also carries `aspect` and `hash`.
8. **Small additions:** `run.mjs camera` (the gate and moved-phone check before
   marking joints), `load.mjs`, `e2e.mjs`, `src/swing/synthetic.ts`.
9. `vite.config.ts` for the page avoids Node imports so it typechecks without
   `@types/node`.

## After the build (2026-12-24)

The owner asked for this to be simpler: they hand over a clip and Claude runs the
test. Added: `frames.mjs host` and a `video` field on `clips/<id>`, so Claude can
publish a copy of the clip beside the private page. The owner then chooses no
file, taps nothing and types no height. They still mark the five moments before
any replay is shown, so the bar is unchanged.

This departs from the design's "plays the video from the owner's own device": a
copy of the clip would sit in the owner-only page until the round ends. Asked in
the thread; the owner then sent clips and asked Claude to take the action, so the
first real clip is loaded in. `npm run build`,
`tsc` and `e2e.mjs` pass; the copy was checked to keep every frame time. H.264
playback on a real phone is not checked.

## First real clip (c1, straight behind)

Camera gate passed (3.5 px). Passes differ by 0.9 cm, fit error 4.9 cm.

- **Plants are needed for moving feet too.** With plants only for the two
  stances, the feet were interpolated across the whole approach (fit 9.7 cm).
  One-frame plants on every other marked frame fixed it (5.6 cm). The marking
  guide should say so.
- **Marking corrected once** after the overlay: the far hip, hidden behind the
  body when side-on, had been estimated instead of marked `hidden`.
- **Frozen twice.** The first freeze came before that correction. It was deleted
  and redone before anything reached the owner or the page.
- **Pass 2 is weaker than designed.** The same model marked it straight after
  pass 1, so the 0.9 cm agreement understates the real marking noise.
- **Most parts draw faded,** so pass-bar part (c) is a weak test on this clip.

## Review fixes (2026-12-25, builder, claude-sonnet-5-6)

All ten findings in `review.md` were worked. Old frozen swings are unchanged.

- F1: the pelvis drop is limited (0.3 m, never below 0.4 m). A leg still more
  than 1.15 times its length is now an error.
- F2: camera marks must be distinct and include two points at least 4 m back
  from the front wall. This is a rule of thumb, not an uncertainty estimate.
- F3: `src/swing/validate.ts` checks marks before fitting; a gate value that is
  not a number fails.
- F4: **only partly solved.** A foot's depth while moving is still not measured.
  Legs are now drawn unsure there and `sure[].planted` says which feet stand,
  so the app build can leave foot metrics out. Solving lift stays open.
- F5: `passDiffCm` is null for an empty or copied second pass, and nothing is
  drawn sure. What replaces two passes is still an app design question.
- F6 to F10: one set of definitions (`src/swing/positions.ts`), an end marker
  keeps notes after the results, the clean-up lists the hosted copies, `probe`
  and the end-to-end check refuse a used folder.

# In the app: build steps 0 and 1 (2026-12-26, builder, claude-opus-5-6)

Status: built, **both gates still open**. Design: `design-app.md`. No app
screens were built. The playbook asks for a workhorse model here; this ran on a
stronger one, and the owner was told.

- **Step 0**, the private page "Swing review check": times the tracker on a phone
  and prints the image limits. **Gate open:** it has not run on the owner's phone.
  On a desktop with no graphics chip the whole window took 111 s with the
  heavy model and 51 s with the lighter one, which says little about a phone.
- **Step 1**, `src/review/`: the whole pipeline, and a "Review this shot" button
  on the same page. The player marks backswing, contact and follow-through
  first, then judges the replay and its solid parts. All of it is saved to the
  page's database (`reviews`, `tracks`). **Gate open:** the automatic bar needs
  three new solo swings.

## What was tried on the three known swings

A plumbing check, not the bar. The builder stood in for the page's Claude call,
on stills from the same prompts, and had already seen the owner's marks, so
agreement on the moments means nothing here.

| Swing | Tracked | Court | Replay |
|---|---|---|---|
| Round 1, clip 1 | to 0.5 s after contact | passed (2.7 px) | yes; median fit 6.8 cm; at contact it matches the video by eye |
| Round 2, clip 1 | reaches contact on both sides | passed | not run: joints were not marked |
| Round 2, clip 2 | to 1.2 s after contact | passed | not run: joints were not marked |

It found four real faults, all fixed: the tracker stopped at an opponent standing
behind the player; it made up legs hidden behind the door frame; one lifted foot
dragged the whole body 35 cm off; and one bad foot meant no replay at all.

**The bar's part (d) looks tight.** Side-on at contact, the far shoulder, hip and
arm are behind the body, and a part is solid only when every joint in it is seen.
So torso and off arm will nearly always be faded, which leaves four parts of six
at best, and three are needed. On the one full run only the head was solid; the
hitting arm and racquet missed by 0.3 cm. The rule is unchanged.

## Deviations

1. `follow` takes the detector as an argument, so tests need no model.
2. The tracker ignores a person whose torso is under 0.9 of the player's usual
   one: they are further away. It also stops after three frames of legs
   it can hardly see. **An opponent in the same colours is still a risk**; solo
   clips avoid it.
3. MediaPipe reports usage to Google by default. That address is refused.
4. The model files are named `.wasm`: the page host would not serve `.task`.
5. The timing covers the whole window, not 60 frames, and also times the lighter
   model. It stops after 60 frames when the total would pass 240 s.
6. The moment sheets add six wider stills, because ready and recovery fall
   outside the design's range.
7. Court answers name the image they were read from and are mapped back.
8. Back to the T is measured from the ankles on the floor, not the hips: the
   hips' plane is edge-on to a low camera. It is empty when hitting from the T.
9. The front knee angle is as seen from the camera, not in 3D.
10. Crops fit the body and the racquet's reach, with room for unseen legs.
11. **Plants.** A plant is an ankle staying within 0.035 body heights of one spot,
    letting the tracker slip for two frames. Moving feet get no one-frame plant
    except at contact. Round 1 needed those by hand; from the tracker they made
    the fit worse (8.2 cm against 6.8 cm).
12. Where the tracker scores a joint under 0.5 and Claude saw it elsewhere,
    Claude's mark is used and the part is faded.
13. `fitSwing` has a `pullFeet` option, used only here: a foot out of the leg's
    reach is brought in and the legs fade, instead of an error. The swing test
    still refuses it.
14. If the arm is disputed at contact, points resting on it are dropped; other
    faded parts drop a point to a guess. "Standing tall" is dropped when the knee
    is clearly bent.
15. Extra files: `images.ts`, `rules.ts`, `testTrack.ts`, and `dry.mjs`, which runs
    a clip on a computer with the answers given by hand.

## Checks

- `npm test`: 25 files, 251 tests passed. `npx tsc -b`, `npm run build`: pass.
- `node tools/swing-test/e2e.mjs`: passes, so the old swing test still works.
- `check.mjs` on the built page at 390 px, in both modes: no page errors. The
  timing mode made no requests to other sites. The review ran through to saved
  with kept answers; a real Claude call from the page has not been made.

## The page after its first try on a phone (2026-12-26)

The owner opened it in the Claude iPhone app, chose a clip and no video appeared.
The page had saved the image limits (4 at a time) and nothing else, so the cause
is **not proven**. The likely one: an iPhone can load nothing until a video plays.

- The speed check is one Start button on a made-up clip (`made-up-clip.mjs`).
  No video to choose, no tap. It times the same crop on every frame, not `follow`.
- `src/review/openVideo.ts` plays a chosen clip for a moment to make it show, tries
  a copy if the link fails, and offers a button where the phone wants a tap. Each
  try is saved, so a failure can be read without asking the owner. Not yet seen
  working on an iPhone.
- One step shows at a time. The numbers go to the database, not on screen.
- With 4 images at once, the court question now sends the whole frame and the two
  lower quarters first, and its words match what is sent. Before, the lower right
  quarter would have been dropped.
- `pullFeet` could give up with several feet out of reach; it now goes on longer.
- `npm test`: 26 files, 257 tests passed. Type check, build, the swing-test
  end-to-end check and both modes of `check.mjs` pass, in Chromium only.

## Step 0 gate: passed (2026-12-27)

On the owner's iPhone, in the Claude app: whole window **59 s** with the heavy
model on the GPU (limit 90 s; 114 frames, 90 ms each, first look 30 s), lighter
model about 27 s, GPU and CPU 1.1% of body height apart, 4 images at a time.
The heavy model stays. Caveat: the made-up clip had somebody found on 52 of 114
frames; the time per frame is from those. Claude's own time is not in the 59 s.
The owner's clip opened as well (1080p .mov, first try).

The first review on the phone stopped with "couldn't find you" after the marks.
Cause **not known**: that message covered three different failures and the
page saved no detail. On a desktop the likely clip works for taps all over the
body. Since then:
- Each failure has its own words, and its numbers are saved (`why`, `seen`).
- Nobody in the first square: a wider and a narrower one are tried (new, not in the design).
- "Try again" could only repeat the same answer. "Back to my video" allows a new
  tap, and keeps the three marks if the time is unchanged.
- The video is shown once more before tracking, in case the iPhone dropped its picture.
- `npm test`: 26 files, 258 tests passed; type check, build and `check.mjs` with a
  wrong tap first pass, in Chromium.

## First version in the app (2026-12-27)

The owner, after step 0: "we've tested enough", move on, and orient around
"shipping something that works and produces an output and then fixing it along
the way". So the automatic bar no longer holds up the screens.

Built: `#/swing/new`, `#/swing/<id>`, the hero and "Work on this" on Today,
saving, `tools/build-claude-page.mjs`, `FEATURES.swingReview` on.

Different from the design:
- **A review always ends in a result.** Losing the player, or marks from Claude
  that cannot be used, costs the replay and not the review: the stills still get
  coached, and every point is "A guess". The design stopped there.
- An unusable reply for the moments or the coaching is asked for once more by itself.
- Claude reads the court while the phone tracks, and up to three sets of joints at
  once: with 4 images a call, one review is about 8 calls.
- `src/data/{cloud,sync}.ts` have no outbox. Scores have the same key on every
  device, and whatever is missing on either side is copied at start. A score
  deleted on one device comes back if another still has it. Matches are not
  copied (the feature is off).
- "Work on this" is a card of its own, from the newest review. `focusList` is unchanged.
- The page keeps `swingLogs`: device, how the clip opened, time taken, why there
  was no replay. No picture and nothing private about the swing.
- The step 0 and 1 check page is gone from the repo; the app takes its place.
  `tools/swing-review/check.mjs` now goes through the app.

Not built yet: habits, fixed and "film it again" (`data/swingPoints.ts`), the
answer to last time's point, the Progress card, the cue in the drill sheet,
"Move" for a moment.

Checks: `npm test` 27 files, 266 tests passed. Type check, both builds and the
swing test's end-to-end check pass. `check.mjs` in Chromium with kept replies:
a full review with a replay, one with the tap on an empty corner (dark theme),
and the browser's storage wiped in between. **Not tried:** an iPhone, or a real
answer from Claude inside the page.

## After the owner's first two reviews (2026-12-27)

Both ended with no replay, on an iPhone. What the page's log says:

- Review 1: the player was followed fine. Claude gave 3 court points and 6 are needed.
- Review 2: no court points, and the track ended 4 frames after the hit (10 were needed).
  The same moment from a smaller copy of the clip tracks through in Chromium, with
  the old rules too, so **the cause on the phone is not known**.

Changed:
- The court no longer decides whether there is a replay. Too few points: Claude is
  asked once more on another frame and the two readings are put together. Still too
  few: `guessCamera` finds a likely camera from the points there are, how tall the
  player looks, and how the owner's clips were filmed (low, wide lens). The page says
  the place on court is a guess, and nothing is measured on the floor.
  This assumes the phone stays still for the whole window.
- One bad court point is left out; it used to throw away the whole reading.
- The track needs 0.1 s after the hit, not 0.35 s. The mannequin stops where the track does.
- Joints from Claude that cannot be used: the mannequin comes from the tracker alone.
- A moment on a frame that was skipped moves to the nearest one shown, as "about".
- Tracker: someone whose feet are further up the court no longer ends the track, and
  a torso little over half the player's size is not taken for them. The log now has the rule that
  ended each side, the court points, and what was left out.
- The court prompt asks for every point that can be seen.

The camera's starting values come from three clips by one player. Another lens is
covered by a made-up test only.

Checks: with no court points, all four real clips give a replay, 8 to 11 cm off the
marks (7 to 9 with a measured court, three clips). For the fourth, and for two of the others, the marks were the
tracker's own. `check.mjs` through the tabs build: clip 1 with 3 and with 0 points,
clip 2 with 0 points and no usable joints, and a tap on nobody.
**Not tried:** the new court prompt with a real answer from Claude, or an iPhone.
