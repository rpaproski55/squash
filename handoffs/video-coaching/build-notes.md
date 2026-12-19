Status: built · 2026-12-04 · builder (claude-sonnet-5-5)

# Video coaching: build notes

Built from `design.md` (approved), in the section 10 order. Part A (the focus
change) and Part B (the feasibility kit) are both done. The in-app analysis is
not built, as designed.

## What was built

- `src/features.ts`, `src/ui/nav.ts` (+ `nav.test.ts`): switches and
  `visibleTabs`. `App.tsx`, `LogSheet.tsx`, `Progress.tsx`, `Today.tsx` gated as
  in design 2.2; nothing deleted.
- `src/content/filming.ts`, `src/screens/Filming.tsx` (route `#/film`, with an
  inline SVG of the court from above and the phone on the back glass), the
  "Film a clip" card on the skill page, a `camera` icon.
- Today: state 1 of design 2.3 (hero card, "Practise meanwhile", "Practised
  today?").
- `src/video/types.ts`, `accuracy.ts`, `accuracy.test.ts` (11 tests),
  `focus.test.ts` (+1).
- `tools/video-test/`: `frames.mjs`, `score.ts`, `coach-prompt.md`,
  `coach-notes.md`, `RUN.md`; skills `.claude/skills/analyse-clip` and
  `rate-clip`; `handoffs/video-coaching/feasibility.md` (template);
  `.gitignore` gets `.video-test/`.

## Checks

`npm test`: 8 files, 89 tests passed. `npm run build`: tsc and vite build
passed (PWA precache 11 entries). `node --check tools/video-test/frames.mjs`:
ok. `node --experimental-strip-types tools/video-test/score.ts` on Node
v22.23.5 with no record folder prints the report with `Result: inconclusive`
(and with one synthetic record, it reads and scores it).

Final output (tail):

```
 Test Files  8 passed (8)
      Tests  89 passed (89)

✓ built in ~350ms
PWA v2.0.0  mode generateSW  precache 11 entries (636.28 KiB)
```

## Dry run of frames.mjs

On a synthetic 10 s, 1280x720, 30 fps ffmpeg `testsrc` clip (nothing from a
real clip; all generated files deleted afterwards, `.video-test/` is
gitignored):

- `probe`: `{clipId: "test", seconds: 10, width: 1280, height: 720, fps: 30}`,
  wrote probe.json.
- `sheets`: 4 sheets (`sheet_000.jpg` to `sheet_003.jpg`) covering 0:00 to
  0:10 in 3 s steps, last one partial; timestamps burned in and read correctly
  (checked sheet_001: 00:00:03.000 to 00:00:05.667); `index.md` lists them.
- `zoom 2.5 4.5`: 20 frames `t002.50.jpg` to `t004.40.jpg`. `zoom 0 6` refused
  (over 4 s); `zoom 0 4 20` refused (80 frames, limit 40); `probe` on a missing
  file gives a clear error.

The skills were not run end to end here (they need an interactive Claude Code
session and a real clip); the scripts they call were.

## Screenshots (390x844, light and dark)

`handoffs/video-coaching/screenshots/`: today, filming, progress, skill,
levels, log-sheet, each `-light.png` and `-dark.png`. Tab bar shows Today and
Progress only; no horizontal scroll; no console errors. Full-page captures show
the fixed tab bar mid-page; that is a capture artefact.

## Deviations

1. **Levels route highlight.** With the Levels tab hidden, the Progress tab is
   highlighted while on `#/levels`, and the Film screen highlights Today.
   Small, so the tab bar never shows nothing active.
2. **Progress "Your level" row** now reads "Your level: {level or not set}"
   with a one-line hint underneath ("Tap to pick one" / "Tap to change it").
   Design asked for the label only.
3. **`accuracy()` / `formatReport()` take `bar` as `typeof PASS_BAR`** (so tests
   or tools can pass a different bar). Same default.
4. **A rating whose `findingId` matches no finding is ignored** (needed to look
   up confidence). A finding without a rating is ignored, as designed.
5. **frames.mjs:** `zoom` uses `-ss` before `-i` with `-t` (same window as
   `-ss/-to`); clip ids are reused when probe.json shows the same source file
   (the design only said `-2`, `-3` if taken); `probe.json` also stores
   `source` (absolute path, local only); sheets are numbered from
   `sheet_000`; if `drawtext` fails the sheets are made without timestamps and
   `index.md` says so.
6. **coach-prompt.md:** the `Analysis` schema is pasted from `types.ts` with
   `LevelId` written out as its string union, since the prompt cannot import
   it.
7. **Records mark "not yet rated" with `ratedAt: ""`** (the type needs a
   string); the scorer treats an empty value as unrated.
8. `feasibility.md` is a template with a "Not run yet" decision line.
9. **Today, state 1:** hero uses new CSS classes (`.card.hero`, `.hero-*`) in
   `styles.css`; the focus list header reuses `section-title`. The hero's
   second button text is "How to film" as designed.

Nothing here changes what the owner sees beyond the design's smoke check list.

## Left undone / for the reviewer and owner

- Owner smoke check step 7 (flip `FEATURES.matches` to true) was not run in a
  browser; typecheck and the existing match tests pass with the code paths
  intact.
- The two skills have not been exercised on a real clip. The owner's first run
  of `tools/video-test/RUN.md` is that test.
