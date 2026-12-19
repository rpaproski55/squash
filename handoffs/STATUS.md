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
- **video-coaching**: spec approved 2026-12-04, then amended the same day:
  match logging, the level-change suggestion and the Levels tab are hidden
  and the home screen goes video-first (brief section 12). Design stage in
  progress in a separate session.
- **swing-review** (`handoffs/swing-review/`, first drafted as
  rally-recreation): spec approved 2026-12-16. Scope narrowed to swing
  review: a clip of one of the owner's shots becomes the app's mannequin, side by
  side with the clip, with key positions, metrics and feedback. Both filming
  angles (behind the glass, side-on inside the court); the owner taps the
  shot. Next: design stage, starting with a standalone swing test (3 clips,
  forehand drive, pass bar in the spec) before any in-app work. Waits on the
  owner to start design. Rally recreation is deferred to a possible later
  feature (outline kept at the bottom of the spec).
- Note: video coaching's later work (design, build, review, feasibility
  round 1 pass on 2026-12-06, artifact prototype) is on branch
  `claude/video-coaching-design`, not yet on main, so its entry above is
  out of date here.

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
