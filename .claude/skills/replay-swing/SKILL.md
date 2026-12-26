---
name: replay-swing
description: Run the swing test on one uploaded clip (handoffs/swing-review/design.md steps 1 to 8).
disable-model-invocation: true
argument-hint: "<c1|c2|c3>"
---
Replay the swing in clip: $ARGUMENTS

Read `tools/swing-test/marking-guide.md` first. Everything personal stays in
`.video-test/swing/<id>/` and the private page. Never commit clips, frames,
marks, swings, the player's height or notes.

**Round 2 reuses the ids.** Before loading the first new clip, copy round 1's
`clips/`, `swings/` and `judgements/` documents to `round1-*` collections and
delete the originals (and its `clips/c1.mp4`), and move
`.video-test/swing/c1` aside. All three new clips are from behind: probe c3 as
`behind`.

**Loaded-in clips (the usual way).** The owner uploads the clip to the thread
and does nothing else until judging. Trim it to 5 to 10 s around the shot
yourself (re-encode, keeping every frame), then `frames.mjs probe` and
`frames.mjs host <id>`. Publish `host.mp4` to the page as `clips/<id>.mp4` and
write the `clips/<id>` document it prints. This replaces steps 1 and 2; take the
height from the owner's message. The copy sits in their private page: remove it
after the round.

1. Read `clips/<id>` from the page's database (tapped `time`, `fingerprint`) and
   `settings/player` (`heightCm`). Then set `started: true` on `clips/<id>`, so
   the tap is locked. If `swings/<id>` exists, this is the fix round: see below.
2. `frames.mjs probe <clip> <id> <angle>`; save `{time, fingerprint}` as
   `tap.json`; `frames.mjs match <id> tap.json`. If there is no clear match, set
   `started` back to false, ask the owner to tap again, and stop.
3. Find true contact within 0.5 s of the tapped frame (`frames.mjs all`), then
   the other four positions on every-frame sheets (`frames.mjs sheet`):
   `events.json`.
4. Court points on one sharp frame: `court.json`. `run.mjs camera <id>`. If the
   gate fails, re-mark once. If it still fails the clip is unusable: tell the
   owner, who may replace it with one from the same angle. Record either way.
5. `run.mjs plan <id>`; `frames.mjs crop` for each frame; `plants.json`;
   `pass1.json` in order, then `pass2.json` in the shuffled order without
   opening pass 1.
6. `run.mjs fit <id> <heightCm>`; `overlay.mjs <id>`. Look for swapped left and
   right, a joint on the wrong person, or a wrong plant. Marks may be corrected
   **once**; fit again.
7. `run.mjs freeze <id> <your model id>`. No change after that.
8. Write `first.json` to `swings/<id>` in the page's database.

Once all three are judged: export the `judgements` collection to
`<dir>/judgements/<id>.json` (outside the repo), `run.mjs score <dir>`
(add `--unusable c3` for a clip with no usable replacement), and commit only
`handoffs/swing-review/swing-test.md`.

**Fix round** (only after all three first tries are scored): read the notes,
re-mark, then `run.mjs fit <id> <heightCm> --fix`, `overlay.mjs <id> --fix`,
`run.mjs freeze <id> <model> --fix`, and write `fix.json` to `swings/<id>-fix`.
It never changes the result.
