Status: approved · 2026-12-04 · spec (Claude Opus 5.5, from the owner's answers; approved by the owner; amended the same day with the focus change below)

# Video coaching

## Why
The owner wants the app to feel personal: a player uploads a clip of their own
squash, the app works out what to improve, and points them at the visuals and
drills to practise it. Today the guidance comes from drill scores and match
loss reasons only. Watching real play is the most direct evidence there is,
which fits the brief's rule that progress rests on evidence, not feelings.

The owner sees this as the app's natural next stage and accepts changing the
v1 rules it conflicts with (see Constraints).

## Outcomes
1. I can add a clip of my own play (a rally, a drill or a short game) from my
   phone.
2. Within a few minutes I get back one to three areas to improve, each with a
   plain-language reason tied to moments in my clip ("at 0:14 your drive
   landed in front of the service box").
3. Each area links to the skill page, animation and drill already in the app,
   and my latest findings are what the home screen shows.
4. I can rate each piece of feedback (right, partly right, wrong, with an
   optional note), and those ratings are stored so the coaching can be
   checked and improved over time.
5. Before anyone else uses it, there is a record showing how often my ratings
   say the feedback was right, so we know whether it is good enough to open
   up.
6. The app is focused on video coaching. Match logging, the level-change
   suggestion and the Levels tab are hidden from the app. Their code, tests
   and any data I already logged are kept, and they can be switched back on
   later.
7. Drill score logging and its progress view stay, so I can practise what a
   finding points me to and log the result.

## Experience
1. The home screen is video-first: a prominent "Analyse a clip" action, then
   my latest findings, each linking to its animation and drill. Also
   reachable from a skill page. Pick a video from the phone or record one.
2. Simple guidance on filming before upload: where to put the phone (for
   example, behind the court through the glass), how long a clip to send.
3. A waiting state that shows progress and can be left; the result appears
   when ready.
4. Result screen: one to three findings, each with the moment in the clip,
   the reason, and a button to the matching visual and drill. Findings the
   app is unsure about say so.
5. Under each finding: right / partly / wrong, and an optional note.
6. The findings replace the old focus list on the home screen. Before my
   first clip, the home screen explains the feature and how to film.

Phone-first, as the rest of the app.

## Constraints
- **Primary user and tester is the owner.** Build for one person first and get
  the coaching right before opening it to others. Nothing should be
  hardcoded to the owner, so opening up later is not a rewrite.
- **Rule changes the owner has accepted:** analysis may need a server, an
  internet connection, and some form of identity. The rest of the app
  (drills, logging, animations) should keep working offline.
- **Model:** use Claude for the test version. The owner also has credits for
  the Muse model family; use it only if Claude cannot do the job.
- **Cost:** not a concern for the test version.
- **Accuracy over flash.** The brief's warning applies: feedback that sounds
  right but is wrong teaches bad habits. Unsure findings must say so, and
  "nothing clear to fix" is an acceptable answer.
- **Visuals that exist today:** only the straight drive has a full skill page
  and animation. Other focus areas exist in the loss-reason mapping
  (`src/content/focus.ts`) without visuals. Findings outside the straight
  drive need a sensible destination until breadth (build step 5) adds them.
- Privacy: clips are of the owner for now; still treat them as personal data
  (who can see them, how long they are kept).

## Out of scope
- Deleting the hidden features (match logging, level-change suggestion,
  Levels tab). They are switched off, not removed.
- Skill scores or ratings from video (a later addition the owner wants).
- Other players, sharing, coaches.
- Real-time analysis while playing.
- Payments and cost controls.

## Open questions
- What the feasibility test must show before the full build starts (for
  example: on 3 to 5 of the owner's clips, the owner rates most findings
  right or partly right).
- How "self-learning" from ratings should work in practice: the owner wants
  graded feedback to improve future coaching. The design should propose
  something concrete and modest.
