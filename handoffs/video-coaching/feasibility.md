# Video coaching: feasibility record

The record of the feasibility test (spec outcome 5, for the test phase). The
owner fills it in after each round from `tools/video-test/RUN.md`. The repo is
public: aggregate numbers and general lessons only. Per-clip records, frames
and clips stay off the repo.

Pass bar: see `PASS_BAR` in `src/video/accuracy.ts`.

## Decision

**Round 1 passed (2026-12-06), narrowly.** Good enough to design the in-app
analysis (design.md section 6). Not yet good enough to open to other players:
the sample is small, the findings cover one area, and the owner was the only
judge.

## Round 1

- Date: 2026-12-06
- Model: claude-opus-5-5
- Prompt version: 3cc4a652 (coach notes empty)
- Clips by kind: 4 game rallies (3 from behind the back wall, 1 from a low
  back-corner angle on purpose, to test a poor angle)
- How it ran: in a Claude Code cloud session instead of the owner's computer
  (owner's choice, for simplicity). Clips were uploaded to the session, which is
  temporary; the phone app's upload limit is 30 MB, so clips were 10 to 22 s.

### Report

| Measure | This round | Bar |
|---|---|---|
| Clips (usable) | 4 (4) | 3+ usable |
| Findings rated | 8 | 8+ |
| Right | 5 (63%) | 40%+ |
| Partly right | 2 |  |
| Wrong | 1 |  |
| Right or partly right | 88% | 75%+ |
| Moments show the claim | 81% | 80%+ |
| High-confidence wrong | 0 | 0 at most |
| Verdicts disagreed with | 0 | 1 at most |

| Confidence | Findings | Right or partly right |
|---|---|---|
| high | 2 | 100% |
| medium | 2 | 100% |
| low | 4 | 75% |

**Result: pass**

### Also recorded (not gating)

- Minutes per clip: about 2 to 5.
- Frames seen per clip: 4 to 8 contact sheets, 18 to 58 zoom frames.
- Known-answer clip: not filmed this round.

### General lessons

- All 8 findings were about movement and readiness (racquet preparation while
  the opponent hits, position relative to the T). Four were the same finding
  in different clips. Length, width and shot choice were never judged: the
  ball is rarely visible from a phone behind the court.
- The one wrong finding misread which player moved where, from the low corner
  angle where one player was close to the camera and depth was hard to judge.
  The timestamp measure passed by one point because of it.
- Confidence was too cautious: findings seen at every checked moment were
  marked low or medium and were rated right.
- Context matters for movement findings: an opponent on the T can block the
  way back, and standing upright just after hitting is normal.
- Filming: 720p at 30 fps fits about a minute under a 30 MB upload; a higher,
  centred phone shows more of the court than a low corner.

### Result

Pass. Next: coach notes for round 2 (applied from the next round), then a
design session for the in-app analysis. Before opening to others: more clips
that test length and shot choice, a known-answer clip, and ideally a coach
rating a sample.
