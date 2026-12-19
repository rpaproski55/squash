---
name: rate-clip
description: Feasibility test for video coaching. Walk the owner through rating one analysed clip, save the ratings, and show the running accuracy report.
disable-model-invocation: true
argument-hint: "<clipId>"
---
Rate the analysis for: $ARGUMENTS

Run from the repo root. Aim for under two minutes per clip. Ask one question at
a time and wait for the answer. Do not argue with a rating or explain the
finding; the point is the owner's honest judgement.

1. Read `.video-test/record/<clipId>.json`. If it does not exist, list the
   files in `.video-test/record/` and ask which clip is meant. If `ratedAt` is
   already set, ask whether to rate it again (this replaces the old ratings).
2. **For each finding** (verdict `findings`), show its title, reason and
   moments, then ask:
   - Was it right, partly right, or wrong? (`right` / `partly` / `wrong`)
   - Do the moments it cites show what it says? (`yes` / `partly` / `no`)
   - A note, if you want to add one. Optional; the owner can skip.
3. **For `nothing-clear` or `unusable`**, ask one question: do you agree?
   (`verdictAgree` true or false).
4. Finally ask: "Anything important it missed?" Optional (`missed`).
5. Write `ratings` (one `FindingRating` per finding, `findingId` matching the
   finding's `id`), `verdictAgree`, `missed` and `ratedAt` (ISO timestamp) into
   the record. Write the answers exactly as `right`, `partly` or `wrong`, and
   `yes`, `partly` or `no`, whatever words the owner used. Leave everything
   else in the file as it is. Check it is valid
   JSON.
6. Run `node --experimental-strip-types tools/video-test/score.ts` and show the
   report as it prints. Say how many more clips are needed if it is
   inconclusive.
