---
name: analyse-clip
description: Feasibility test for video coaching. Analyse one squash clip from frames and write the findings record. Run on the best model /model offers.
disable-model-invocation: true
argument-hint: "<path to clip>"
---
Analyse the clip: $ARGUMENTS

Run from the repo root. This is the test described in
`handoffs/video-coaching/design.md` (section 3.5). Everything the owner needs
to run it is in `tools/video-test/RUN.md`.

Privacy: the clip stays on this computer; only the extracted frames reach you.
Never copy clips, frames or records into anything that gets committed. Everything
goes under `.video-test/` (gitignored).

1. **Probe.** Run `node tools/video-test/frames.mjs probe "<path>"`. If it
   fails (no ffmpeg, no such file, clip too long), tell the owner what to do and
   stop. Note the `clipId` it prints.
2. **Ask the owner, in one message, then wait:**
   - Which player are you? (the colour of your shirt)
   - Is this a drill, a rally or a game?
   - Your level, if you want to say (2.0 to 6.0). Optional.
   - "What do you expect the analysis to find?" Optional. This is written down
     before you see the result so the result cannot sway it.
3. **Note the start time** (`date +%s`). Read `tools/video-test/coach-prompt.md`
   and `tools/video-test/coach-notes.md`. Work out `promptVersion`: the first 8
   hex characters of the SHA-256 of the two files joined, prompt first
   (`cat tools/video-test/coach-prompt.md tools/video-test/coach-notes.md | shasum -a 256 | cut -c1-8`;
   on Linux use `sha256sum`).
4. **Sheets.** Run `node tools/video-test/frames.mjs sheets "<path>"`. Read
   `index.md`, then Read every sheet image in order. Count them.
5. **Analyse** by the method in `coach-prompt.md`: skim, candidate patterns,
   then `node tools/video-test/frames.mjs zoom "<path>" <start> <end> [fps]` for
   each check (4 seconds at most per call), reading the zoom frames it lists.
   Budget: at most 12 zoom windows per clip. Count the zoom frames you read.
6. **Write the record** to `.video-test/record/<clipId>.json` (create the
   folder if needed) as a `RatedClip` (`src/video/types.ts`): `analysis` filled
   in completely (`clipId`, `clipSeconds` from the probe, `view: "behind"`,
   `model` = the model this session runs on as Claude Code reports it,
   `promptVersion`, `framesSeen`, `minutesTaken` rounded to a whole minute,
   `createdAt` as an ISO timestamp, `ownerExpectation` if given), `ratings: []`
   and `ratedAt: ""` (empty: it marks the clip as not yet rated). Check the file
   is valid JSON.
7. **Show the owner the findings** in plain text: for each, the title, the
   reason, the moments (as m:ss) and the confidence. Or the verdict, if there are
   no findings. Then say: "Watch those moments, then run `/rate-clip <clipId>`."
   Do not discuss or defend the findings before they are rated.

Hard rules: report only what the frames show; if a claim fails on the zoom
frames, drop it. No personal details about the owner in anything you write
(the record stays local, but notes and reports derived from it may be
committed).
