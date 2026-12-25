# Running the swing test

## What you film and send

- **Two you have:** one forehand straight drive from straight behind, one from
  behind right. Pick shots where your whole body and the racquet stay in view
  and nobody crosses in front of you.
- **One to film, side-on:** phone low against the **left** wall, level with the
  service box, landscape, 1× lens, 60 fps, 1080p, bright. Right-wall side of the
  court in frame, with the right service box and the back right corner showing.
  Stand still for a second, hit one forehand drive down the right wall, and
  recover to the T.
- **Normal video, not slow motion.**
- **Trim** each to 5 to 10 seconds around the shot, keep that trimmed file, and
  upload **that same file** to the thread. Uploads are limited to 30 MB.

Send your height with the first clip. Claude trims the clip, loads it into your
private page and builds the replay. You then open the page once per clip: mark
five moments, pick your mannequin, say if it is your swing and flag wrong parts.
(Choosing the file and tapping the shot on the page still works if you would
rather the video never leaves your device.)

## Publishing the page (once)

```
npx vite build -c tools/swing-test/vite.config.ts
```

Publish `.video-test/swing/page/` (index.html and `assets/`) as a new private
artifact, declare `{ "db": {} }`. Never share it.

## Per clip (Claude, `/replay-swing <id>`)

Ids: `c1` straight behind, `c2` behind right, `c3` side-on.
See `.claude/skills/replay-swing/SKILL.md`.

## After the round

Delete `.video-test/swing/`. Ask the owner whether to delete the clip copies
published beside the private page (`clips/*.mp4`) and the page's database, and
tell them which uploaded clips they can remove from the project.

## Checking the tool itself

`node tools/swing-test/e2e.mjs` runs a made-up clip through every step and the
built page in a browser. No real footage is involved.
