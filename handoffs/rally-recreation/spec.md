Status: draft · 2026-12-14 · spec (spidey, from the owner's reels and brief;
awaiting owner approval; amended the same day to fold in swing review)

# Rally recreation and swing review (video to visual)

## Why
The owner shared a reel (Blake Harkness, 2026-12-12) showing a
video-understanding model watching a volleyball rally and recreating it as a
3D animated diagram: every player's position and the ball tracked, phases
labeled (serve, reception, set, dig). The caption's pitch: analyse the other
team live to find weaknesses and inform strategy.

The owner likes the idea for this project, especially generating a visual
game video from real footage.

A second reel the same day (softgirlnocode, 2026-12-13) shows "Swing Lab",
a golf swing analyzer: upload a swing video and get a reconstructed 3D
avatar beside the original, the swing path and key positions (top,
pre-impact), metrics like torso lean and head height, timing, and
plain-language feedback ("Give your hands room on the downswing"). The
owner said this fits even more precisely: generate a visual of my
individual swing, analyse it, and give visual review and feedback on it.

Video coaching (in progress) returns text findings. This feature is the
visual counterpart at two levels: the rally (where everyone was, where the
space was) and the swing (what my body and racket did). Turn an uploaded
clip into a watchable recreation in the app's own animation, so the player
sees their play from angles the phone never captured, with the moments
that matter marked. The app already has the drawing engine (declarative
shot format, 3D ball waypoints, pose clips, an IK mannequin, cameras).
What is new is deriving rally and swing data from real video.

## Outcomes
1. I can add a clip of a rally (the same upload as video coaching) and get
   back a visual recreation of that rally in the app's animation: both
   players' movement, the ball's path, each shot in sequence.
2. Each shot in the recreation is labeled (shot type, where it landed, who
   was out of position), so the rally reads like the reel's phase labels.
3. I can scrub or step through the recreation shot by shot, and jump from a
   shot to the matching finding, skill page and drill.
4. For a single shot of mine, I get a reconstructed visual of my swing next
   to the original clip: racket path, body position through the swing, and
   key positions I can step through (ready, backswing, contact,
   follow-through, recovery).
5. The swing view shows plain metrics (for example torso lean, head
   position, timing to contact, how early I recovered to the T) and
   feedback tied to a position ("at contact your racket face was open"),
   each point linking to the matching animation and drill.
6. The recreation shows what the camera could not: court position at each
   shot, who controlled the T, where the space was. Weaknesses and patterns
   (for example, repeatedly leaving the back left open) are visible, not
   just described.
7. Where the model is unsure (an occluded player, a guessed position), the
   recreation says so instead of presenting a guess as fact.

## Experience
1. From the video-coaching result, "See the rally" opens the recreation.
2. The rally plays in the app's animation with a timeline of shots. Tap a
   shot to pause there and see its label and the linked finding.
3. Tap a shot of mine to open the swing view: the original clip and the
   reconstructed swing side by side, key positions on a timeline, metrics
   and feedback under it.
4. The camera can switch (behind court, side, top-down), since the
   recreation is data, not footage.
5. A short "what this shows" summary under the player: the pattern worth
   fixing, linked to the drill.

Phone-first, as the rest of the app.

## Constraints
- Builds on video coaching: same upload, same analysis pipeline, same
  owner-first testing. This feature starts after video coaching's
  feasibility test shows the analysis is trustworthy. Recreating a rally
  from a misread clip teaches the wrong lesson.
- Model: Claude for the test version, as in video coaching. Accuracy over
  flash; unsure parts are marked.
- Reuse the existing animation engine and shot format, including the
  mannequin for swing review. Do not build a second renderer.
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
- Which shots get swing review first? (The straight drive already has the
  full animation.)
- Which swing metrics actually matter at the owner's level, and which are
  noise?
- Swing view side by side with the original clip, or overlaid on it?
