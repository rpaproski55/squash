# Swing test record

Numbers only: counts, errors and general lessons. No clips, frames, marks,
heights or notes. Written by `tools/swing-test/run.mjs score`.

## Round 1 (original gate, one clip, result kept)

Gate then: 4 of 5 positions within 2 frames including contact, and any position
marked sure and more than 6 frames out fails (c). It could not pass: three sure
positions were too far out. The owner changed the gate and asked for fresh clips
before two more were run.


**Result: stopped after clip 1 (could not pass)**

- (a) "That's my swing" on 1 of 3 clips (needs 2).
- (b) Key positions in time on 0 of 3 clips (needs 2).
- (c) Sure parts that were wrong: 3 (needs 0).
- Behind angles together (spec angle A): "yes" on 1 of 1, in time on 0 of 1.
- Side-on (spec angle B): "yes" on 0 of 0, in time on 0 of 0.

Positions are in the order ready / backswing / contact / follow-through / recovery. Errors are Claude minus owner.
Quality is court error, gap between the two marking passes, and fit error.

| Clip | Angle | Answer | Frames | ms | In time | Sure but wrong | Drawn solid | Which is yours | Quality |
|---|---|---|---|---|---|---|---|---|---|
| c1 | Straight behind (A) | yes | -26 / 8 / 0 / 1 / -14 | -867 / 267 / 0 / 33 / -467 | 2 of 5 | ready: timing, backswing: timing, recovery: timing | 10 of 30 | picked own | 3.5 px, 0.9 cm, 4.9 cm |

After fixes: no fix round yet.

## Round 2

<!-- results -->

**Result: incomplete**

- (a) "That's my swing" on 2 of 3 clips (needs 2).
- (b) Backswing, contact and follow-through all in time on 1 of 3 clips (needs 2).
- (c) Sure parts that were wrong: 0 (needs 0).
- Behind angles together (spec angle A): "yes" on 2 of 2, in time on 1 of 2.

Positions are in the order ready / backswing / contact / follow-through / recovery. Errors are Claude minus owner.
Quality is court error, gap between the two marking passes, and fit error.

| Clip | Angle | Answer | Frames | ms | In time | Sure but wrong | Drawn solid | Which is yours | Quality |
|---|---|---|---|---|---|---|---|---|---|
| c1 | Straight behind (A) | yes | -6 / 0 / 0 / -3 / 4 | -200 / 0 / 0 / -100 / 133 | 2 of 5 | none | 11 of 30 | picked own | 2.4 px, 2.2 cm, 6.0 cm |
| c2 | Straight behind (A) | yes | -1 / 0 / 0 / -1 / 12 | -33 / 0 / 0 / -33 / 400 | 4 of 5 | none | 11 of 30 | picked own | 1.7 px, 1.4 cm, 4.6 cm |

After fixes: no fix round yet.

<!-- /results -->

## Outcome (owner, 2026-12-25)

**Accepted by the owner** at one pass and one miss on two clips. No third clip
was run. The measured result above is unchanged: the gate (2 of 3) was not met,
and the owner judged the accuracy satisfactory to proceed.
