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
