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
- 2026-12-26: the review pipeline passed every made-up test and then broke four ways on the first real clip (opponent behind the player, legs behind a door frame, a lifted foot). Instead: run one real clip end to end as soon as the parts connect, before polishing any of them.
- 2026-12-26: a recorded tracker run was replayed by call order, so a changed rule silently read the wrong frames. Instead: key recorded results by what was asked.
- 2026-12-26: the phone page was handed over after desktop checks only, asked for five steps, and failed at the first with nothing saved about why. Instead: ask for one tap, use built-in data where a check does not need the owner's, and save every failure.
- 2026-12-27: one error message stood for three different failures, so a failure on the owner's phone could not be explained. Instead: give each cause its own name and save its numbers.
- 2026-12-27: the replay hung on six court points from Claude, checked only with hand-kept answers that had twelve. Real answers had three and none, so the owner saw no replay twice. Instead: run every step with a thin, an empty and a broken answer, and have each one still give something.
- 2026-12-27: the checklist told the owner a cause (the opponent) before it was reproduced, and the old code turned out not to fail there. Instead: say "not known yet" until the fault has been made to happen.
