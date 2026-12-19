Status: reviewed · 2026-12-04 · critic (claude-opus-5-5)

# Video coaching: review

Reviewed against `spec.md` (approved, amended) and `design.md` (approved), the
build at `f89aefa` plus the tab-bar fix `2e28e25`.

## Verdict

**Approve with fixes.** Part A is correct and works at phone width. The kit is
close, but two gaps weaken the test it exists for: separate rounds can get
mixed in the score (F1), and checking findings on zoom frames is advice, not a
rule (F2). Fix F1, F2 and F4 in a workhorse `/build` session before the owner
films round 1. F3 and F5 to F9 are cheap and can go in the same session.

## What I ran

- `npm test`: 8 files, 89 tests passed. `npm run build`: passed.
  `node --check tools/video-test/frames.mjs`: ok. `score.ts` with no records:
  prints `inconclusive` with both reasons.
- Scorer edge probes (scratch script, not committed): the bars are inclusive
  (exactly 75% / 40% / 80% passes, which is correct); a typo'd rating counts as
  wrong; a duplicate rating is counted twice; a mistyped confidence crashes;
  records with different prompt versions are scored together (F1, F4).
- **Feature switches** (smoke step 7, not run during the build): seeded level
  3.0, 8 drill results and 4 matches (one loss with reasons), then:
  - Switches off (as committed): tabs Today and Progress; the hidden matches'
    loss reasons do **not** reach the focus list; no Match button, no
    suggestion, no Matches card; the log sheet is drill-only, titled "Log a
    drill score"; `#/levels` highlights Progress.
  - Set `matches` and `levelSuggestion` to `true` locally: the focus list goes
    back to the match loss reasons; the Match button, the Drill/Match switch,
    the Matches card and history (all 4 seeded matches intact), and the
    "Ready for 3.5?" suggestion on Today and Progress all come back. A new
    match saved through the form (4 → 5 in IndexedDB). No console errors.
    Flip reverted; `src/features.ts` is unchanged in git.
- **Phone width** (Playwright, 390x844, light and dark): Today, Filming,
  Progress, the log sheet and the skill page. No horizontal scroll (scroll
  width 390 on every screen), no console errors, both themes readable. The
  tab bar spreads its two tabs evenly (`2e28e25`).
- **Privacy:** no clips, frames, records or JSON/video files are tracked;
  `git check-ignore` confirms `.video-test/**` is ignored; no personal names,
  emails or home paths in the diff; `coach-notes.md` is empty apart from a
  general comment. `probe.json` stores the clip's absolute path, but only under
  `.video-test/` (local).

## Spec fit

| Outcome | State | Evidence |
|---|---|---|
| 1–4 (add a clip, findings, links, rating in the app) | Not built, as designed (test first, design 0) | Rating exists in the kit (`/rate-clip`) |
| 5 (accuracy record) | Kit ready | `accuracy.ts`, `score.ts --md`, `feasibility.md` template |
| 6 (hide matches, suggestion, Levels tab; keep code and data) | Met | Switch checks above; Dexie schema unchanged; match tests pass |
| 7 (drill logging and progress stay) | Met | Log sheet and drill cards at phone width |
| Experience 1, 2, 6 (video-first home, filming guide) | Met for state 1 | Screenshots, light and dark |

## Design fit

All 9 deviations in `build-notes.md` are reasonable and accepted. Not listed
as a deviation: the filming diagram shows the court from above, where design
2.4 asked for a view from behind. It reads clearly, and it is mentioned under
"What was built". Accepted.

## Findings

### [F1] major — Rounds can be mixed in the score

- **Where:** `tools/video-test/score.ts`, `tools/video-test/RUN.md` steps 4–6.
- **Problem:** `score.ts` scores every `.video-test/record/*.json`, whatever
  its `promptVersion`. Design 3.7 and 5.5 say a round runs with the notes
  frozen and round 2 is scored on **new** clips only ("the pass decision never
  counts clips the notes were tuned on"). After step 6 changes
  `coach-notes.md`, round 2's report would still include round 1's clips. The
  `--md` header lists several prompt versions, but nothing stops or warns.
- **Evidence:** edge probe: records with prompt versions `a` and `b` give one
  combined result. RUN.md has no step to set round 1's records aside.
- **Suggested fix:** by default, score only the newest `promptVersion` present
  and print a warning that names any other versions it left out (or take
  `--version <hash>`). Add one line to RUN.md step 6: the next round is scored
  separately because the prompt version changes. Test the filter (it can be a
  pure helper in `accuracy.ts`).

### [F2] major — Checking a finding on zoom frames is not required before it is reported

- **Where:** `tools/video-test/coach-prompt.md` §4 and §7,
  `.claude/skills/analyse-clip/SKILL.md` steps 5–6.
- **Problem:** design 1: "Every finding must cite timestamps and be re-checked
  on zoom frames before it is reported." The prompt asks the model to check
  candidates on zoom frames and drop them if the frames do not support them,
  but §4.4 also keeps a pattern seen "once unmistakably", which can rest on a
  640-px sheet tile alone. Nothing requires a reported moment to fall inside a
  zoom window that was actually viewed. This is the failure the `moments` bar
  is meant to catch (confident invention), and on a tiny ball the sheets are
  the weakest evidence (design 11).
- **Evidence:** no rule of the form "every moment's `t` lies inside a zoom
  window you read" anywhere in the prompt or the skill. The skill's hard rules
  only say "if a claim fails on the zoom frames, drop it" (that covers claims
  that were checked, not claims that never were).
- **Suggested fix:** in the prompt (§4 step 4 and §7), say that every moment
  cited must be one you have looked at on zoom frames, and a finding with no
  zoom-checked moment is dropped (or kept as `low` only if zoom frames could
  not settle it, saying so in the reason). In the skill, before step 6, add a
  self-check: list each finding's moments against the zoom windows read; zoom
  any that are not covered, within the 12-window budget, or drop them.

### [F3] minor — The prompt encourages low-confidence findings that its own keep rule should drop

- **Where:** `coach-prompt.md` §6 ("Use it freely; it is better than
  overclaiming") against §4 step 4 ("seen at least twice, or once
  unmistakably").
- **Problem:** "use freely" invites suspicions into the 1–3 findings. Each
  wrong `low` finding counts fully against the 75% and 40% bars, and adds the
  noise the "nothing clear is a good answer" rule is meant to prevent. The
  builder added "use it freely"; the design only says "a suspicion worth
  checking".
- **Suggested fix:** drop "Use it freely". Say a `low` finding must still pass
  step 4 and is for doubt left by the angle or frame rate, not for patterns
  seen once.

### [F4] minor — Records are not validated before scoring

- **Where:** `src/video/accuracy.ts`, `tools/video-test/score.ts`.
- **Problem:** the records are written by Claude in a chat. A slip changes the
  result without any warning: a rating of `"Right"` or `"partly right"` counts
  as **wrong**; two ratings for one finding count twice; `confidence: "High"`
  crashes `score.ts` with `Cannot read properties of undefined`, which does not
  say which file is at fault.
- **Evidence:** edge probe results above.
- **Suggested fix:** a small `validateClip(c): string[]` in `accuracy.ts`
  (allowed values for rating, momentsCheck, confidence and verdict; one rating
  per finding; `findings` empty when the verdict is not `findings`). `score.ts`
  prints the problems with the file name and leaves that clip out. Test it.

### [F5] minor — Missing scorer tests

- **Where:** `src/video/accuracy.test.ts`.
- **Missing assertions:** exactly-at-bar shares pass (e.g. 10 findings: 4
  right, 4 partly, 2 wrong, moments 0.8 → `pass`), so a later `<` → `<=` slip
  is caught; a rating whose `findingId` matches no finding is ignored
  (deviation 4); `formatReport` lists every reason line; the validation and
  round filter from F1 and F4.

### [F6] minor — The coach-notes step has no written procedure for Claude

- **Where:** `RUN.md` step 6; design 3.7 and 7 ("the notes-proposal steps say
  so").
- **Problem:** the step is a free-text request ("Propose coach notes from this
  round"). The rules (only this round's wrong and partly ratings, notes and
  `missed`; at most five; the owner approves each; general lessons only, never
  personal, because the file is public) live in the owner's guide and in an
  HTML comment in `coach-notes.md`. A fresh session may not read either before
  proposing.
- **Suggested fix:** a short `.claude/skills/propose-notes/SKILL.md`
  (`disable-model-invocation: true`) with those rules, and RUN.md step 6
  pointing to `/propose-notes`.

### [F7] polish — Extra gitignore cover for video files

- **Where:** `.gitignore`.
- **Problem:** privacy holds today, because clips live outside the repo
  (RUN.md) and `.video-test/` is ignored. A clip copied into the repo folder by
  mistake would still show up as untracked and could be committed in a hurry.
- **Suggested fix:** add `*.mov`, `*.mp4`, `*.m4v` (the repo tracks no video
  files).

### [F8] polish — Rough edges when matches are switched back on

- **Where:** `src/screens/Today.tsx`.
- **Problem:** with `FEATURES.matches` on, the focus list sits under
  "Practise meanwhile / From your drill scores" while its items come from
  match loss reasons. "Log a drill score" also wraps to two lines next to the
  Match button at 390 px. Not visible with the switches as committed.
- **Suggested fix:** use the faint line only when `!FEATURES.matches` (or
  "From your drills and matches"), and the short label "Drill score" when the
  Match button shows.

### [F9] polish — "Output only JSON" clashes with the method's written steps

- **Where:** `coach-prompt.md` §4 (write down reps, "say what the frames
  show") against §7 ("Output only one JSON object … and nothing else").
- **Suggested fix:** "Work through the method first; your final answer is
  the JSON." This matters more when the same prompt goes to the API later
  (design 6).

## Owner smoke check

The automated checks above cover smoke steps 1–7. Still for the owner:

1. On the phone: Today, How to film (does it read well at the court?), the
   log sheet and the skill-page card, in your usual theme.
2. After F1–F4 land: on your computer, follow `tools/video-test/RUN.md` with
   one short clip end to end (`/analyse-clip`, `/rate-clip`, `score.ts`)
   before filming the full round. The skills have not yet run on a real clip.
3. When a finding comes back, check that every moment it cites shows what it
   says. That is the F2 risk in practice.
