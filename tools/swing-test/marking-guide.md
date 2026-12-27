# Marking guide (design.md step 3)

Claude marks, code solves. Be a camera, not a coach: mark what is in the
picture, not where a good player would be.

## Court points (`court.json`)

`[{ "point": "short-right", "x": 1512, "y": 803 }, …]`, full-frame pixels, at
least 6, all from one sharp frame, using crops. Mark the **centre** of a painted
line. Names are in `src/swing/courtPoints.ts`. Spread them out, and include some
that are not on the floor (tin, service line, back wall out line) when visible.

`boxR-front` is where the right box's inner line meets the short line, `-back`
its back inner corner, `-back-wall` where its back line meets the side wall.

If the phone may have moved, mark the same points on the last frame of the
window too (`court-end.json`).

## The five positions (`events.json`)

**Look at every frame.** Find contact first, then run
`frames.mjs sheet <id> <from> <to> <x> <y> <size>` from 3 s before contact to
1.5 s after, and read all of it in order. Picking from a sampled sheet put
ready, backswing and recovery 8 to 26 frames out on the first real clip.

`{ "ready": { "frame": 90, "seen": "seen" }, … }`

The owner's page shows the same definitions (`src/swing/positions.ts`); change both together.

| Position | The frame where |
|---|---|
| ready | walking back from contact, the first pause before the move to **this** ball |
| backswing | the last frame before the racquet pushes forward into the ball (owner, 2026-12-25). A loop that runs on into contact without stopping is already the forward swing |
| contact | the ball is on the strings, or the nearest frame to it |
| follow | the end of the swing: the hitting hand has come round in front of the body and has slowed down |
| recovery | the front foot first leaves the floor on the step that carries the body back to the T; a follow-through step does not count |

Mark a position `seen` only when you can name it to within 2 frames for
backswing, contact and follow (6 for ready and recovery). Otherwise `blurred`,
which the page does not claim as sure.

## Joints (`pass1.json`, `pass2.json`)

`[{ "frame": 120, "joints": { "head": { "x": 512, "y": 188, "seen": "seen" }, … } }]`

- All 16 joints on every frame in the plan. `x` and `y` are 0 to 1000 inside
  that frame's crop, read off the grid. Never convert to frame pixels yourself.
- `L` and `R` are the player's own left and right, not the screen's. From
  behind they match the screen; check anyway on every frame after the turn.
- `head` is the centre of the head. `toe` is the tip of the shoe. `hand` is the
  wrist. `racquetHead` is the centre of the strings.
- `seen`: the joint itself is visible. `blurred`: smeared or partly covered,
  the position is a best estimate. `hidden`: do not guess, give no position.
- Pass 1 goes in time order. Pass 2 goes in the plan's shuffled order, into a
  new file, without opening pass 1.

## Plants (`plants.json`)

`[{ "foot": "L", "from": 96, "to": 150 }]`: that foot stays on one spot between
those two frames. While a foot is moving, add one-frame plants on every other
marked frame, or it slides between stances. A one-frame plant is a foot in the air: its depth is not measured, so the legs are drawn unsure there. Each plant must include at least one marked frame with that
ankle or toe visible, and plants of one foot must not overlap.

## Crops (`crops.json`)

Written by `frames.mjs crop`. Size is 1.3 × the player's height in pixels,
racquet included, the same for every frame of a clip.
