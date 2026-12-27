Status: built · 2026-12-27 · builder (claude-opus-5-6)

# Separate tabs

The owner asked for this on 2026-12-27: the main screen held several parts of
the app at once. Swing review should be its own tab, clear about what to do and
independent of the rest. No spec or design stage: the owner asks to ship first
and refine.

| Tab | Its one job | Screens inside |
|---|---|---|
| Today | One thing to work on, and a button to do it | |
| Swing review | Get coaching from a clip | the steps and past reviews, a review, how to film |
| Practice | Do a drill, log the score | the drill, its lesson |
| Progress | See scores over time | the charts, level, appearance |

## Choices

- **Today shows one thing.** The last review's main point comes first, until its
  drill is logged after it or 14 days pass (`src/data/today.ts`). Then the drill
  focus list decides, as before. It never asks for a review.
- **Swing review opens on the file chooser** (`#/swing`), one tap fewer than
  before. `#/swing/new` still reopens the last clip.
- **Past reviews are listed.** Before, only the newest could be reached.
- **The tabs hide while a review runs**, because leaving the screen stops it.
  The browser's own back button still loses it.
- **Back stays in the same tab.** A lesson opened from a review goes back to it.
- The "Film a clip" card is gone from the lesson: the tab replaces it.
- The level suggestion (off) shows only on Progress; match logging (off) moved
  to Practice.
- Progress said "Nothing is uploaded". Inside Claude, scores and reviews are
  saved with the page, so it now says that.

## Checks

Unit tests and build pass. Walked through the built page in Chromium at 390 px,
light and dark, with made-up reviews and a test-pattern video: every tab, back
links, opening a clip, starting and stopping a review, logging a score. Not
tried on an iPhone. `tools/swing-review/check.mjs` is updated for the new tabs.
