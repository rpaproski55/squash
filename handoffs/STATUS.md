# Where things stand

(Update at the end of every stage: what's done, what's next, what waits on the owner.)

## Done (on main)
- Build steps 1 to 4 of `docs/PRODUCT_BRIEF.md`: content, the straight drive,
  the core loop (focus list, drill and match logging) and progress.
- The animation rework, tracked in `docs/animation/`.

## Next in the brief
- On hold: video coaching comes first (brief section 12). Step 5, breadth,
  follows.

## Features in progress
- **video-coaching**: spec approved 2026-12-04, then amended the same day:
  match logging, the level-change suggestion and the Levels tab are hidden
  and the home screen goes video-first (brief section 12).
  Design drafted 2026-12-04 (`handoffs/video-coaching/design.md`): Part A,
  the focus change and the filming guide; Part B, a feasibility kit run in
  Claude Code on the owner's computer, with a pass bar. In-app analysis is
  designed only after the test passes.
  Design approved by the owner 2026-12-04. Built 2026-12-04 (`build-notes.md`):
  Part A and the feasibility kit are done, tests and build green.
  Reviewed 2026-12-04 (`review.md`): approve with fixes. The owner chose a
  simpler path (2026-12-05): only two fixes were made (report a finding only
  after checking it on zoom frames; save ratings as exact words). The other
  review findings are deferred.
  Feasibility round 1 run 2026-12-06 in a cloud session: 4 clips, 8 findings,
  **pass** (narrow; see `feasibility.md`). Coach notes written from the
  ratings (`tools/video-test/coach-notes.md`), applied from the next round.
  Owner chose to prototype the in-app analysis as a Claude artifact on their
  own plan (design.md section 6b). Built 2026-12-06:
  `tools/video-test/artifact/` (page template + build script). Published as a
  private artifact; tested with a stubbed Claude and a synthetic video, not
  yet on a real clip. Next: owner runs real clips through it.
