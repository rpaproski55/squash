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
  Reviewed 2026-12-04 (`review.md`): approve with fixes. Part A works at
  phone width, light and dark; switching matches and the suggestion back on
  restores them with old data intact. Before round 1: fix F1 (score one round
  at a time), F2 (every reported moment checked on zoom frames) and F4
  (validate records) in a workhorse `/build video-coaching` session; F3 and
  F5–F9 are small and can go in the same session. Then the owner runs the
  test per `tools/video-test/RUN.md` and records it in `feasibility.md`.
