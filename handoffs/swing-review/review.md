Status: reviewed · 2026-12-25 · critic (claude-opus-5-6)

# Swing test: review

Reviewed `origin/main...b7bba47` against `spec.md`, `design.md` and
`build-notes.md`. Scope is the standalone test tool. The owner's acceptance and
the gate are not reopened. `src/swing/` is weighted most, because the in-app
build will depend on it.

## Verdict

**Approve with fixes.** The tool did its job, and nothing personal is committed.
Fix F1 to F4 before the in-app build reuses `src/swing/`: in each, bad input
gives a wrong swing or camera while the quality numbers look fine. No blockers.

## Checks run

| Check | Result |
|---|---|
| `npm test` | 16 files, 141 tests pass |
| `npx tsc -b`, `npm run build` | pass |
| `e2e.mjs` in a fresh folder | passes, no page errors |
| `e2e.mjs` in a folder used before | fails (F10) |
| Renderer against `main` | same canvas calls in all four app cameras, 39 poses each |
| App bundle | no `src/swing` strings found |
| Privacy | no clips, frames, marks, notes or height in the diff or the branch's history; largest file is 30 KB of text. The 175 cm in `e2e.mjs` and 1.75 m in `synthetic.ts` are made-up test values. |

Probes used made-up swings only. Not checked: a real phone, the private page, or
its database.

## Findings

**[F1] major: the reach fix can sink the mannequin 13 m under the floor**
- Where: `src/swing/fit.ts:320-335` (`reachFeet`)
- Problem: it lowers the pelvis until the legs reach. When the feet are too far
  apart sideways, lowering makes the reach worse, so it runs away for 20 passes
  and returns without an error.
- Evidence: verified. Side-on, 6 cm noise, plants placed as the marking guide
  says: 1 of 12 seeds gave a pelvis at -13.3 m. The feet were 1.95 m apart
  between marked frames. Fit error still read 4.0 cm and the camera gate passed.
- Suggested check: cap the total drop, then shorten the step or fail. Test
  `synthetic({ angle: 'side', seed: 3, noiseCm: 6, hidden: 0 })` with one-frame
  plants added on every other marked frame, and assert a sane pelvis height.

**[F2] major: the camera gate passes cameras that are badly wrong**
- Where: `src/swing/calibrate.ts:43-69`
- Problem: the gate checks the marked points only. It counts points but not
  their spread, so points on one wall, or repeats of one point, pass.
- Evidence: verified. With the six front-wall points and 1 to 2 px of noise, the
  gate read 0.6 to 2.3 px (limit 8), but a point where the player stands was
  about 200 px off or worse. One camera landed at y 5.2 instead of 12.4. Six
  copies of one point scored 0.000 px. Six spread-out points were 1 to 6 px off.
- Suggested check: require distinct points at different depths, and reject a
  camera the marks do not pin down. Test the front-wall-only case.

**[F3] major: missing or out-of-range numbers get past the gate and freeze**
- Where: `src/swing/fit.ts:111-129`, `src/swing/calibrate.ts:52-68`,
  `tools/swing-test/run.mjs:78,91`
- Problem: marks and events are never validated, and the gate tests
  `error > 8`, which is false for NaN (and for null once saved as JSON).
- Evidence: verified by running the solver and that comparison; `freeze` itself
  was not run on such a file. A court list with no `x` values gives an error of
  NaN, which is not refused; so does one missing `x`, for one of 13 points. A
  follow-through frame past the clip's end gives `t: null, sure: true` with a
  passing camera error, and the saved swing crashes when drawn. "Ready" after
  contact is accepted.
- Suggested check: validate inside `fitSwing` (finite, in range, events in a
  legal order) and write the gate as `!(error <= 8)`. Test each case.

**[F4] major: a foot in the air is placed on the floor, too far away**
- Where: `src/swing/fit.ts:132-165`, `tools/swing-test/marking-guide.md` (Plants)
- Problem: every ankle mark used for a foot is cast onto the floor plane. A
  lifted foot therefore lands well beyond its true spot, with zero lift. The
  guide's one-frame plants for moving feet do exactly this.
- Evidence: verified. From behind, 3 cm noise, eight seeds: the worst 3D ankle
  error rose from 1.0 to 1.3 m to 1.3 to 1.6 m when the guide was followed. Error
  from the clip's own view stayed near 2 cm, so the overlay cannot show it.
  Median error for the head, hip and hand barely changed.
- Why it matters: base at contact and recovery are on the metrics shortlist.
- Suggested check: solve lift for moving feet, or mark them unsure in 3D. Do not
  derive foot metrics from unplanted feet until then. Test ankles mid-step.

**[F5] minor: no second pass reads as perfect agreement**
- Where: `src/swing/fit.ts:302`, `src/swing/calibrate.ts:37-41`
- Problem: `median([])` is 0, so `passDiffCm` is 0 when there is nothing to
  compare. A copied pass also scores 0 and makes more parts solid.
- Evidence: verified. An empty pass 2 gives 0 cm. Copying pass 1 gives 0 cm and
  79 sure parts instead of 19. The build notes already say the real second pass
  was weaker than designed.
- Suggested check: return null for "not measured". Decide in the app design what
  replaces two passes, since "sure" depends on it.

**[F6] minor: the owner and Claude used different definitions of two positions**
- Where: `tools/swing-test/page/steps.tsx:12,16`,
  `tools/swing-test/marking-guide.md` (The five positions)
- Problem: the design says both use the same words. For recovery, the guide
  excludes a follow-through step and the page does not. For ready, the guide
  says the first pause walking back from contact; the page says the last still
  moment. Not in `build-notes.md`. Backswing does match the new definition.
- Evidence: verified by reading. It may explain part of the 12-frame recovery
  gap on clip 2; that link is not proven.
- Suggested check: keep one set of definitions in `src/swing/` for both.

**[F7] minor: scoring again deletes the owner's acceptance**
- Where: `tools/swing-test/run.mjs:108-109`, `handoffs/swing-review/swing-test.md`
- Problem: `score` replaces everything after `<!-- results -->`, and the Outcome
  section sits after it.
- Evidence: verified on a copy: the section was gone.
- Suggested check: move Outcome above the marker, or add an end marker.

**[F8] minor: clean-up does not cover the hosted clip copies**
- Where: `tools/swing-test/RUN.md` (After the round),
  `tools/swing-test/page/App.tsx:1`
- Problem: clips are now copied beside the private page, but RUN.md's clean-up
  only names the local folder and the uploads. Only the skill file says to remove
  the copies. The page's header comment still says the file stays on the device.
- Evidence: verified by reading. Whether the copies are still there was not
  checked.
- Suggested check: add the copies and the page's database to the clean-up, and
  confirm with the owner now that the test is over.

**[F9] minor: reusing a clip id can mix two clips**
- Where: `tools/swing-test/frames.mjs:36-40,43-48,92`
- Problem: `probe` leaves the old clip, frames and crops in place. If the file
  type differs, the old clip is still the one read.
- Evidence: verified. After probing a 640x480 `.mp4` over a 320x240 `.mov`, new
  frames still came from the `.mov`. The skill says to move the folder aside, but
  nothing enforces it.
- Suggested check: make `probe` refuse a folder that already holds a clip.

**[F10] polish: the end-to-end check fails on its second run**
- Where: `tools/swing-test/e2e.mjs:190`
- Problem: it stops at "already frozen" if its output folder was used before,
  which looks like a broken build.
- Evidence: verified: failed in a used folder, passed in a new one.
- Suggested check: clear its own data folder first, or say so in the usage line.

## Spec fit

| Item | Result |
|---|---|
| Reconstruction beside the clip | Met |
| Step through five positions, in sync | Met; 20 random seeks per made-up clip matched |
| Unsure parts shown, not guessed | Met from the clip's angle. Solid legs can still be far off in depth (F4) |
| Owner can judge it | Met |
| Side-on angle | Not tried on real footage. The owner deferred it; F1 showed up there |
| Metrics and feedback | Out of scope for the test |

Deviations are documented, except F6.

## Missing tests

- The reach fix with feet far apart (F1), and ankles mid-step (F4).
- Court points that are repeated or on one plane (F2).
- Missing, non-finite, out-of-range or out-of-order input (F3).
- An empty second pass (F5).
- `calibrate` on a portrait clip. A noise-free one worked when tried here, but no
  test covers it.

## Owner smoke check

1. On your phone, switch a replay to Side and watch your feet while you move.
   They may slide or land too far away (F4). The clip's own angle should look right.
2. Say whether the clip copies on the private page can be deleted now (F8).
