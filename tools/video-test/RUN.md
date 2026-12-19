# Running the video coaching test (on your Mac)

This is the test that decides whether the coaching is good enough to build into
the app. You film a few clips, Claude analyses them from still frames, and you
rate what it says. A scorer turns your ratings into a pass, fail or
inconclusive result.

Your clips never leave your computer. Only the still frames Claude looks at go
to Anthropic, through your own Claude Code session. Nothing here is committed
to the repo (it is public): frames, clips and per-clip records stay in the
gitignored `.video-test/` folder.

## What you need

1. **Claude Code**, signed in to your plan.
2. **Node 22.6 or newer.** Check with `node -v`. Install or update with
   `brew install node`.
3. **ffmpeg** (it also installs `ffprobe`): `brew install ffmpeg`.
4. **The repo** cloned on this Mac, on the branch with this feature. Open a
   terminal in the repo folder and start Claude Code there with `claude`.
5. **The best model.** Type `/model` and pick the strongest one on your plan.
   This is judgement work, so use the thinking tier.

## 1. Film (4 or 5 clips)

Open the app, go to Today, and tap **How to film** (or open `#/film`). In short:
phone behind the back wall, on the glass, centred and as high as you can get it;
landscape; the whole court in frame; steady; 30 to 90 seconds.

Film:

- **Two drill clips:** the drive streak drill, one forehand and one backhand.
  You know your score, so it is easy to check what it says about length.
- **Two rally or game clips** with a partner. Wear a colour they are not wearing.
- **Optional fifth, a known-answer clip:** deliberately play one fault for a
  while (for example a set of short drives) and do not tell Claude which.
  This tests whether it finds what is really there.

Copy the clips to the Mac, **outside the repo** (for example `~/squash-clips/`).
Trim dead time if a clip is over 90 seconds. Clips over 180 seconds are
refused.

## 2. Analyse each clip

In Claude Code:

```
/analyse-clip ~/squash-clips/drive-set-1.mov
```

It will:

1. check the clip,
2. ask you four things in one message: which player you are (shirt colour),
   drill or rally or game, your level (optional), and what you expect it to
   find. **Write your honest guess before you see the result**,
3. cut the clip into contact sheets and zoom frames and look at them (a few
   minutes),
4. show you its findings with the moments it cites, and a clip id.

Then **watch those moments on your own video player** before you rate.

## 3. Rate each clip

```
/rate-clip drive-set-1
```

Use the clip id it gave you. For each finding it asks, one at a time:

- right, partly right or wrong,
- do the moments it cites show what it says (yes, partly, no),
- an optional note.

If it said "nothing clear" or "unusable", it asks whether you agree. At the end
it asks what it missed, and shows the running report. Be strict: a pile of
"partly" is a useful signal.

## 4. Score the round

After 3 to 5 clips:

```
node --experimental-strip-types tools/video-test/score.ts
```

This prints the report. The bar (set in `src/video/accuracy.ts`) is:

- at least 3 usable clips and 8 rated findings, otherwise it is
  **inconclusive** (film more clips for the same round),
- at least 75% right or partly right,
- at least 40% fully right,
- at least 80% of cited moments showing the claim,
- no high-confidence finding rated wrong,
- at most one "nothing clear" or "unusable" verdict you disagreed with.

If it is inconclusive, add clips to the same round. If it fails by a small
margin (right or partly right 60 to 74%, every other bar met), you may update
the coach notes (step 6) and run one second round on **new** clips.

## 5. Record the result

Print the block for the record:

```
node --experimental-strip-types tools/video-test/score.ts --md
```

Paste it into `handoffs/video-coaching/feasibility.md` under a new round
heading, fill in the rest of the template (the known-answer clip's result,
minutes per clip, general lessons) and commit it. The repo is public: keep it to
aggregate numbers and general lessons. No names, no clip details you would not
want published.

## 6. Coach notes (after the round, not after each clip)

Ask Claude Code:

> Propose coach notes from this round.

It reads your ratings, notes and "missed" lines and proposes at most five
additions or edits to `tools/video-test/coach-notes.md`. Approve each one you
agree with. They must be general lessons ("check zoom frames before calling a
drive short"), never about you personally, because the file is committed to a
public repo. The notes are frozen during a round, so a round is always measured
with the notes it started with. The lessons apply from the next round.

## 7. Clean up

Delete the frames when you are done with a round. They are large and are your
play:

This removes every per-clip frame folder and keeps `.video-test/record/`:

```
find .video-test -mindepth 1 -maxdepth 1 -type d ! -name record -exec rm -rf {} +
```

Keep `.video-test/record/` until the in-app design is done, then delete or keep
it as you prefer. The original clips are wherever you saved them; delete them
when you like.

## If something goes wrong

- `ffmpeg was not found`: `brew install ffmpeg`.
- `node: bad option: --experimental-strip-types`: your Node is older than 22.6.
  `brew upgrade node`.
- A clip is refused as too long: trim it to 90 seconds or less.
- Claude says it hit a usage limit: stop, wait, and carry on with the next clip.
  Each clip is independent.
