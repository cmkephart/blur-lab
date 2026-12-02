@AGENTS.md

<!-- Source: https://github.com/forrestchang/andrej-karpathy-skills (MIT), commit 2c60614 -->

# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

---

# Blur Lab project rules

**Who owns what:** Kartik: the landing, the Fix A tab, its core concepts and guided tour, the button system. Rolando: the intro and the Fix B tab. Caleb: applying the solutions. If the audit flags someone else's part, tell its owner instead of changing their code.

## Where the page freezes

Fix A's explanation (the guided tour, and the button under the video) must freeze on a frame where something moves fast:
- **Pitcher clip:** its release time is set by hand, `data-release` on `#sampleBtn`.
- **Uploaded video:** `demo/js/scan.js` finds the fastest frame; its rules are at the top of that file and in the README ("Where the page freezes").
- **Camera:** `catchMoment` in `demo/js/tour.js`.

Stop playback by comparing the shown frame's own timestamp (`frameTime` in `main.js`) with the stop time, never `video.currentTime`, which can trail the frame on screen. After changing any of this, upload a video with a known fast moment and check that **Jump to fastest moment** and the tour both freeze on it.

## Accessibility: WCAG 2.2 AA on every UI change

Every change to `demo/` must keep the page at WCAG 2.2 AA. After editing the UI, and before every push, run:

```
node tools/a11y-audit.mjs
```

It needs Node 22+ and Chrome, takes about a minute, and exits with code 1 if anything fails. Fix every `FAIL` in your own part before pushing. The rules it checks, and how this codebase meets each one:

1. **Text contrast of 4.5:1** (3:1 for text 24 px or larger, or 18.66 px bold). For small text in an accent colour, use the AA-safe tokens in `demo/css/style.css`: `var(--signal-text)` for blue and `var(--a-text)` for gold. Never put `--signal`, `--a`, `--heat` or `#FFB52E` on small text over `--bg` or `--surface`. Text over video or the camera sits on a dark scrim (see `.landing-copy::before`); the audit measures the landing's text against every part of its loop.
2. **Keyboard focus stays visible.** Keep the global `:focus-visible` ring (3 px, `--signal`). Never set `outline: none` without a replacement of 3:1 or more. Nothing fixed or sticky may cover a focused control.
3. **Targets of at least 24×24 px.** Use the `.btn` classes (44 px tall, 38 px with `.small`).
4. **Never colour alone.** A state needs words: the tracker says Locked on, Slipping, Lost you or No one in view (`setVerdict` in `js/ui.js`), and unsure joints are drawn dashed. New states follow the same pattern.
5. **Voice is optional; captions are not.** Every spoken line lives in `js/tour-lines.js` with its caption, and the caption shows whether Voice is on or off. Add narration there, then re-record it with `tools/make_tour_audio.py`.
6. **Motion.** With `prefers-reduced-motion: reduce`, stop anything that pulses, slides or scales. Fades and colour changes are fine, as in Apple's motion guidance. Put the rule next to the animation, for example `@media (prefers-reduced-motion: reduce) { .thing { animation: none; } }`. Anything that moves on its own for more than 5 seconds needs a pause button (see `#landingPause`).
7. **Charts and canvases that carry information** get `role="img"` and an `aria-label` that gives the actual numbers, on the `<svg>` or `<canvas>` itself (see `#ablation`).
8. **Icon buttons** keep a visible text label, and the icon gets `aria-hidden="true"`. Icons come from Bootstrap Icons, inlined in the sprite at the top of `demo/index.html`.

Automated checks find only part of WCAG. Before a release, also try the page with a screen reader (VoiceOver: Cmd+F5 on a Mac; Narrator: Ctrl+Win+Enter on Windows).

**Open items** (2026-12-01; delete each line once it's fixed):
- Compare tab: the `A · 2023` column heading is `#B87800` on white, 3.66:1. Use `var(--a-text)`.
- Intro (Rolando): `.intro-line` slides up under reduced motion. Keep the fade and drop the transform.
- Header: the slow-shutter switch's white knob on its `#C9D1DA` track is about 1.5:1, so on and off are hard to tell apart (WCAG 1.4.11; the audit doesn't catch this one). Darken the off-state track or outline the knob.
