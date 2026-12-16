Status: approved · 2026-12-16 · spec (spidey, from the owner's reels and brief;
reviewed with the owner 2026-12-15 to 2026-12-16, scope
narrowed to swing review; approved by the owner 2026-12-16)

# Swing review (video to visual), with rally recreation deferred

## Scope decision (owner, 2026-12-15)
This feature builds **swing review only**. Rally recreation (both players and
the ball across a rally) is a possible second feature, specced in its own
session if the owner still wants it after swing review. Its outline is kept
at the bottom of this file so the idea isn't lost.

## Why
The owner shared a reel (Blake Harkness, 2026-12-12) showing a
video-understanding model watching a volleyball rally and recreating it as a
3D animated diagram: every player's position and the ball tracked, phases
labeled. A second reel (softgirlnocode, 2026-12-13) shows "Swing Lab", a golf
swing analyzer: upload a swing video and get a reconstructed 3D avatar beside
the original, the swing path and key positions, metrics like torso lean and
head height, timing, and plain-language feedback ("Give your hands room on
the downswing"). The owner said the second fits most precisely: generate a
visual of my individual swing, analyse it, and give visual review and
feedback on it.

Video coaching (in progress) returns text findings. Swing review is the
visual counterpart for a single shot: what my body and racket did, shown in
the app's own animation, with the moments that matter marked. The app
already has the drawing engine (declarative shot format, pose clips, an IK
mannequin, cameras). What is new is deriving swing data from real video.

## Outcomes
1. For a single shot of mine, I get a reconstructed visual of my swing (the
   app's mannequin) next to the original clip.
2. I can step through key positions: ready, backswing, contact,
   follow-through, recovery. The reconstruction and the clip stay in sync.
3. The swing view shows plain metrics (for example preparation timing,
   contact point, base at contact, how early I recovered) and feedback tied to
   a position ("at contact your weight was on your back foot"), each point
   linking to the matching animation and drill.
4. Every metric and feedback point carries how sure the app is. What the
   footage can't show (for example racket face at contact, when the racket
   is a blur) is shown as unknown, not guessed.
5. I can rate the reconstruction and each feedback point (right, partly,
   wrong, optional note), the same way as video coaching, so success can be
   measured and refined.

## Experience
1. From a video-coaching result, or from a clip I add, "Review my swing"
   opens the swing view. If the clip has more than one shot (a rally, or a
   set of practice drives), I tap the moment of the shot I want reviewed.
2. The original clip and the reconstructed mannequin, with key positions on
   a timeline under them. Tap a position to jump both to it.
3. Metrics and feedback under the timeline. Each links to the animation and
   drill.
4. The mannequin's camera can switch (side, behind, front), since the
   reconstruction is data, not footage.

Phone-first, as the rest of the app.

## Constraints
- Builds on video coaching: same upload, same analysis pipeline, same
  owner-first testing and rating. Video coaching's feasibility round 1
  passed on 2026-12-06 (branch `claude/video-coaching-design`), so it does
  not block a swing test.
- **Standalone swing test first (owner, 2026-12-16):** before any in-app
  work, run a test outside the app on a few of the owner's clips: Claude
  produces body positions for one shot, the existing mannequin plays them
  back, the owner judges. The in-app build uses video coaching's pipeline
  and is designed only after the test passes.
- **Swing test pass bar (owner, 2026-12-16):** 3 of the owner's clips, one
  shot each. Pass when (a) in at least 2 of 3 the owner says "that's my
  swing" watching the mannequin replay beside the clip, (b) the key
  positions (ready, backswing, contact, follow-through, recovery) land
  within about 2 frames of where the owner would put them, and (c) nothing
  marked sure is clearly wrong (unknowns are fine). This judges whether the
  swing reads as the owner's, not exact accuracy. Metrics and feedback are
  tested in a second round after a pass.
- **Filming angles (owner, 2026-12-16):** both angles are accepted and
  processed. Usually one clip comes from one angle, not both at once.
  A, behind the back glass: mostly games. B, inside the court, phone low
  against the opposite side wall level with the service box, side-on: mostly
  solo practice. 60 fps where the phone allows. The swing test includes at
  least one clip from each angle and reports results per angle; if only one
  angle passes, that angle can go first.
- **Shot choice (owner, 2026-12-16):** clips may hold several shots. The
  owner taps the shot to review, in the test and the first version. Claude
  suggesting or finding shots is a later addition.
- **Shots (owner, 2026-12-16):** the swing test uses the forehand straight
  drive only. The first version covers forehand and backhand straight
  drives (the app has a forehand drive pose clip today, no backhand). Other
  shots come with breadth (brief build step 5). The owner is right-handed;
  nothing is hardcoded to one hand, and left-handers come later through the
  existing mirror support.
- **Metrics (owner, 2026-12-16):** chosen after the swing test. Starting
  shortlist for round 2, for a drive: preparation (racket up before the ball
  bounces), contact point (level with or just ahead of the front foot), base
  at contact (knees bent, stable stance), head still through contact, and
  recovery (how soon the player heads back to the T). Golf-style precise
  measures such as torso lean or head height in centimetres are treated as
  noise. The owner's round 2 ratings decide what stays.
- **Layout (owner, 2026-12-16):** the reconstruction sits side by side with
  the original clip, for both angles. An overlay on the clip is a possible
  later upgrade.
- **Model (owner, 2026-12-15):** Claude for the prototype, both to judge what
  happened and to produce the frame-by-frame body positions that drive the
  mannequin. The owner has seen this work well. The success test below
  checks it; if it fails, the design may propose another way to get
  positions, for the owner to decide.
- **Accuracy (owner, 2026-12-15):** the ball and racket move faster than a
  phone captures cleanly. Make it as good as possible, mark what is unsure,
  and refine through evaluation as with video coaching.
- **Coaching judgements** (for example "late preparation") are judgements,
  not measurements. They are allowed, labelled as judgements, and refined
  through the owner's ratings.
- Reuse the existing animation engine and mannequin. Do not build a second
  renderer.
- Privacy: same as video coaching. Clips are personal data, owner-only for
  now.
- Cost: not a concern for the test version.

## Out of scope
- Rally recreation (deferred to a possible second feature, see below).
- Opponent scouting.
- Real-time analysis while playing.
- Photorealistic video generation. The reconstruction is the app's coded
  animation.
- Replacing text findings. This sits alongside them.

## Decisions log
- 2026-12-15, Q1 (own play or opponents first?): own play, for coaching.
  Opponent scouting stays out.
- 2026-12-15, Q1a (which level first?): swing review. Rally recreation is a
  separate feature, later, if wanted.
- 2026-12-15, accuracy: as good as the footage allows, unsure parts marked,
  refined by evaluation.
- 2026-12-15, model: Claude for frame reading, judgement and positions in
  the prototype; evaluated, not assumed.
- 2026-12-15, "out of position" and similar calls: coaching judgements,
  labelled as such, refined by ratings.
- 2026-12-16, Q2 (wait for video coaching or prototype now?): standalone
  test now. Nothing in video coaching blocks it.
- 2026-12-16, Q3 (what must the test show?): the swing test pass bar under
  Constraints.
- 2026-12-16, Q4 (filming): both angles, behind the glass (games) and
  side-on inside the court (practice), one per clip.
- 2026-12-16, Q5 (one shot per clip?): clips may hold several shots; the
  owner taps the one to review.
- 2026-12-16, Q6 (which shots first?): forehand drive for the test; both
  straight drives for the first version. Owner is right-handed.
- 2026-12-16, Q7 (which metrics?): decided after the test; starting
  shortlist under Constraints.
- 2026-12-16, Q8 (side by side or overlay?): side by side.
- 2026-12-16: spec approved by the owner.

## Open questions
None. All answered 2026-12-16; see the decisions log.

## Later: rally recreation (not in this feature)
Kept from the first draft for a future spec. Add a rally clip and get a
recreation in the app's animation: both players' movement, the ball's path,
each shot labeled (type, landing, who was out of position), scrub shot by
shot, camera switching, and patterns such as repeatedly leaving the back
left open. Open points for that spec: how accurate positions must be, one
rally per clip or splitting long clips, and filming the whole court.
