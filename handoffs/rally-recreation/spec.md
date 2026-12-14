Status: draft · 2026-12-14 · spec (spidey, from the owner's reel and one-line
brief; awaiting owner approval)

# Rally recreation (video to visual rally)

## Why
The owner shared a reel (Blake Harkness, 2026-12-12) showing a
video-understanding model watching a volleyball rally and recreating it as a
3D animated diagram: every player's position and the ball tracked, phases
labeled (serve, reception, set, dig). The caption's pitch: analyse the other
team live to find weaknesses and inform strategy.

The owner likes the idea for this project, especially generating a visual
game video from real footage.

Video coaching (in progress) returns text findings. This feature is the
visual counterpart: turn an uploaded clip into a watchable recreation of the
rally in the app's own animation, so the player sees their rally from angles
the phone never captured, with the moments that matter marked. The app
already has the drawing engine (declarative shot format, 3D ball waypoints,
pose clips, cameras). What is new is deriving rally data from real video.

## Outcomes
1. I can add a clip of a rally (the same upload as video coaching) and get
   back a visual recreation of that rally in the app's animation: both
   players' movement, the ball's path, each shot in sequence.
2. Each shot in the recreation is labeled (shot type, where it landed, who
   was out of position), so the rally reads like the reel's phase labels.
3. I can scrub or step through the recreation shot by shot, and jump from a
   shot to the matching finding, skill page and drill.
4. The recreation shows what the camera could not: court position at each
   shot, who controlled the T, where the space was. Weaknesses and patterns
   (for example, repeatedly leaving the back left open) are visible, not
   just described.
5. Where the model is unsure (an occluded player, a guessed position), the
   recreation says so instead of presenting a guess as fact.

## Experience
1. From the video-coaching result, "See the rally" opens the recreation.
2. The rally plays in the app's animation with a timeline of shots. Tap a
   shot to pause there and see its label and the linked finding.
3. The camera can switch (behind court, side, top-down), since the
   recreation is data, not footage.
4. A short "what this shows" summary under the player: the pattern worth
   fixing, linked to the drill.

Phone-first, as the rest of the app.

## Constraints
- Builds on video coaching: same upload, same analysis pipeline, same
  owner-first testing. This feature starts after video coaching's
  feasibility test shows the analysis is trustworthy. Recreating a rally
  from a misread clip teaches the wrong lesson.
- Model: Claude for the test version, as in video coaching. Accuracy over
  flash; unsure parts are marked.
- Reuse the existing animation engine and shot format. Do not build a second
  renderer.
- Privacy: same as video coaching. Clips are personal data, owner-only for
  now.
- Cost: not a concern for the test version.

## Out of scope
- Real-time recreation while playing.
- Opponent scouting of other players (the reel's pitch). Owner-only first.
- Photorealistic video generation. The recreation is the app's coded
  animation.
- Replacing text findings. This sits alongside them.

## Open questions
- Which matters more first: my own rallies for coaching, or opponent
  rallies for strategy?
- How accurate does the recreation need to be to be useful: exact positions,
  or shot sequence and rough court position?
- One rally per clip, or should a longer clip split into rallies?
- Does this wait for video coaching to ship, or prototype in parallel on a
  few of the owner's clips?
