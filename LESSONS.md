# Lessons log

Log what the AI got wrong here, in plain language, so the next session
doesn't repeat it. Read this file at the start of every build session.

## How to use it

- One entry per mistake: date, what went wrong, what to do instead.
- Keep entries short. Delete entries that no longer apply.
- This is for mistakes and wrong turns, not general notes (those live in
  the repo's decision logs).

## Entries

- 2026-12-19: one session built animation step 1 on its own branch while
  another session built the same step and merged it, so the work was done
  twice. Instead: before starting a plan step, list the remote branches and
  read `handoffs/STATUS.md` on `main` to check nobody has taken it.
- 2026-12-19: a status summary was given from memory of an old session and
  was weeks out of date. Instead: fetch and read `main` (STATUS.md, the
  decision logs) before saying what is done or waiting on the owner.
- 2026-12-23: made-up test data used a random generator seeded with small
  numbers, which starts with near-zero values and produced wildly distorted
  swings that looked like a solver bug. Instead: hash the seed first, and check
  generated test data looks sane before debugging the code under test.
- Swing test, first real clip: ready, backswing and recovery were picked from sheets that skipped frames, marked sure, and were 8 to 26 frames out. Step through every frame around each position before calling it sure.
