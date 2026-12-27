# Where things stand

(Update at the end of every stage: what's done, what's next, what waits on the owner.)

## Milestones (owner, 2026-12-16)
Used in session names: `<Stage> · <Type> · <Topic>`, Type one of Spec,
Design, Planning, Build, Review. Mapped from `docs/PRODUCT_BRIEF.md`:
- **M0**: product brief (discovery).
- **M1**: build steps 1 and 2: scaffold, content, the straight drive.
- **M2**: the animation rework (`docs/animation/PLAN.md`).
- **M3**: build steps 3 and 4: core loop and progress.
- **M4**: the video focus (brief section 12): video coaching, swing review.
- **M5**: build step 5, breadth. **M6**: build step 6, polish.
- **Later**: future direction, not scheduled (for example rally recreation).

## Done (on main)
- Build steps 1 to 4 of `docs/PRODUCT_BRIEF.md`: content, the straight drive,
  the core loop (focus list, drill and match logging) and progress.
- The animation rework, tracked in `docs/animation/`.

## Next in the brief
- On hold: video coaching comes first (brief section 12). Step 5, breadth,
  follows.

## Features in progress
- **app-tabs** (`handoffs/app-tabs/build-notes.md`): built 2026-12-27 at the
  owner's request. Four tabs, one job each: Today, Swing review, Practice,
  Progress. **Next:** the owner tries it. Builds on the swing-review pull request.
- **swing-review, in the app**: design approved by the owner 2026-12-25
  (`handoffs/swing-review/design-app.md`). The owner chose to run the whole app
  as a private page inside Claude first. Step 0's gate passed 2026-12-27: 59 s
  of tracking on the owner's phone, limit 90 s. The same day the owner lifted
  step 1's bar as a gate: ship something that gives an output, then refine.
  A first version of steps 2 to 4 is built (`build-notes.md`, "First version in
  the app"): pick, tap, review, rate, top point on Today, saved in the page.
  The first two phone reviews had no replay (2026-12-27); now there is one even
  when the court lines cannot be read, see build-notes. **Next:** the owner tries
  the same clips again; faults are read from the page's `swingLogs`. **Left out so far:** habits and "film it again", the
  Progress card, the cue in the drill sheet, moving a moment by hand, backhand.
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
- **swing-review** (`handoffs/swing-review/`, first drafted as
  rally-recreation): spec approved 2026-12-16. Scope narrowed to swing
  review: a clip of one of the owner's shots becomes the app's mannequin, side by
  side with the clip, with key positions, metrics and feedback. Both filming
  angles (behind the glass, side-on inside the court); the owner taps the
  shot. Design of the standalone swing test
  approved by the owner 2026-12-23 (`handoffs/swing-review/design.md`): Claude marks joints
  on the clip's frames, code solves them into a normal pose clip, and the
  existing mannequin replays it beside the clip on a private page. The first try
  counts; one fix round is recorded separately. **Built 2026-12-23**
  (`build-notes.md`): checked end to end on made-up clips only, never on real
  footage. Round 1 (2026-12-24) stopped after one
  real clip: the owner recognised the swing, but three positions were too far
  out. The owner loosened the gate (design.md "Round 2 gate") and position
  picking now uses every frame. Round 2 (2026-12-25): one clip passed, one missed by
  a frame; the owner accepted the test as it stands, no third clip. The app
  design is next, in its own thread. Test code reviewed
  2026-12-25 (`review.md`): approve with fixes. The fixes are in (`build-notes.md`);
  a moving foot's depth is still not measured (F4).
  In-app design follows that acceptance. Rally recreation is deferred to a possible later feature
  (outline kept at the bottom of the spec).

## Parked ideas (future, once the core is fleshed out and robust)
- **Engaging rally visualization** (Solo Squash reel, 2026-12-16): a rally
  rendered as an engaging animation, the way the game shows it. The appeal
  is the visualization and experience, not a playable game. The owner is
  unsure it matches the vision; revisit later.
- **Ball landing tracking and ball-travel visualization** (AlchemistAI
  table tennis tracker reel, 2026-12-16): track where balls land, show
  clearly where the ball is travelling, and gather analysis from it
  (landing map, rally and match stats). Sits alongside the deferred rally
  recreation outline in the swing-review spec.
