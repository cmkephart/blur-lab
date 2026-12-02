# AI usage log

The class asks how we used AI on this project, so this file records every AI-assisted work session.

**Rules (for people and AI agents):**
- Add a new entry at the **bottom** for each session or major step. Never edit or delete someone else's entry.
- Use the template below exactly, and use real dates (YYYY-MM-DD).
- Record what the **person decided** and why, not just what the AI produced. If the AI suggested something and the person rejected or changed it, say so.
- List the files that changed. If nothing changed, write "None".

## Template

```
### YYYY-MM-DD: <short title>
- **Who:** <team member> with <AI tool and model>
- **Part of the project:** <e.g. Fix A, Fix B, Robotics page, README>
- **What we asked the AI:** <the request, in a sentence or two>
- **What the AI suggested or did:** <summary>
- **What we decided and why:** <the person's decisions, including rejected suggestions>
- **Files changed:** <paths, or "None">
```

---

## Entries

### 2026-12-02: Kickoff for the robotics page
- **Who:** cmkep with Claude Code (Claude Opus 5.5)
- **Part of the project:** Robotics page
- **What we asked the AI:** Read the README and existing site. Plan a new page showing how the papers' topic (motion blur breaking robot vision) applies to real-world robotics, as an interactive display. Keep a log of AI use.
- **What the AI suggested or did:** It read `README.md` and `demo/index.html`. It started planning without asking first and was stopped. It then proposed:
  - the page in its own file, so it doesn't conflict with teammates editing Fix A and Fix B in `index.html`
  - this log's format
  - five robotics cases: robot coworkers (cobots), teaching humanoids by video, agile drones, legged/mobile robots, sports robots
  - two layouts: (A) a case picker with a small simulator, or (B) a simpler card gallery
  - either matching the current design or a new look
- **What we decided and why:**
  - **Ground rule:** the AI must discuss and get explicit approval on layout, content and design before creating anything. The team wants to own the decisions.
  - **Own file:** approved: `demo/robotics.html`, with only a one-line link added to `index.html`.
  - **Log format:** approved. Every AI agent working in the repo must log here automatically in the same format.
  - **Cases:** all five approved. They match what the group already had in mind.
  - **Layout:** A, because the team wants interactivity and wants visitors to see both what each case is and how the fixes work.
  - **Design:** matching the current design doesn't matter, because the team is reworking the UI tomorrow.
  - **Still open:** what style the simulator's visuals should use.
- **Files changed:** `AI_LOG.md` (created), `AGENTS.md` (created), `CLAUDE.md` (created)

### 2026-12-02: Built the robotics page (first version)
- **Who:** cmkep with Claude Code (Claude Opus 5.5)
- **Part of the project:** Robotics page
- **What we asked the AI:** Decide how the simulator should look, then build the approved spec. Once it's tested against the existing site, push it to GitHub.
- **What the AI suggested or did:**
  - **Visual style:** simple flat 2D canvas graphics rather than real video clips (they can't react to sliders, and footage rights are an issue) or 3D (much more work with no clearer point).
  - **The blur is physically modeled, not a filter.** Each frame averages copies of the scene across the exposure time, and blur in px = speed × exposure × focal length ÷ distance.
  - **Citations checked with web search before use:**
    - Falanga et al., Science Robotics 2020 (event-camera drone dodging)
    - H2O, arXiv 2403.04436 (humanoid teleoperation from an RGB camera)
    - Ultimate SLAM, RA-L 2018
    - DeepMind table tennis, arXiv 2408.03906
    - ISO/TS 15066 and NIST's speed and separation monitoring work
  - **Dropped one claim:** it couldn't confirm the camera hardware of the table-tennis robot, so the page makes no claim about it.
  - **Built `demo/robotics.html`** with:
    - five cases and a slow-motion scene
    - speed and exposure sliders
    - a frame vs. event camera toggle
    - an off-the-shelf vs. blur-trained model toggle
    - a Tracking / Slipping / Lost verdict and what the robot does as a result
    - three info cards per case and an at-a-glance table
  - **Added a one-line link** in `demo/index.html`.
  - **Tested in a browser:**
    - every case, the event view, and phone width (no sideways scrolling)
    - `index.html` still loads, with no new console errors
    - fixed two labels that the overlay chips covered
- **What we decided and why:**
  - Approved simple 2D visuals and the spec as proposed.
  - Matching the current design doesn't matter, since the UI gets redesigned tomorrow, so styling stays as easy-to-swap CSS variables.
  - The page openly says which parts are illustrative: the verdict thresholds, the "trained model tolerates 2× blur" assumption, and our own reading of the papers for the drone and legged cases.
  - Asked for it to be pushed to GitHub after testing.
- **Files changed:** `demo/robotics.html` (created), `demo/index.html` (one link added), `AI_LOG.md`

### 2026-12-02: README file list updated
- **Who:** cmkep with Claude Code (Claude Opus 5.5)
- **Part of the project:** README
- **What we asked the AI:** Add the new page and the AI log to the README's file list.
- **What the AI suggested or did:** It offered this as a follow-up after the robotics page was pushed. It added `AI_LOG.md`, `AGENTS.md`, `CLAUDE.md` and `demo/robotics.html` to the "Files" section, and changed nothing else in the README.
- **What we decided and why:** Approved, so the README matches what's in the repo.
- **Files changed:** `README.md`, `AI_LOG.md`

### 2026-12-02: Merge main into restructure-and-intro
- **Who:** Rolando (ram10000-nyu) with Claude Code (Claude Opus 5.5)
- **Part of the project:** Branch merge (README, CLAUDE.md, header of `demo/index.html`)
- **What we asked the AI:** Read the diff between `restructure-and-intro` and `main`, then merge `main` into the branch and resolve the conflicts.
- **What the AI suggested or did:** It found three conflicts and resolved them as it proposed:
  - `CLAUDE.md`: kept the branch's guidelines and project rules, with main's `@AGENTS.md` line at the top so `AGENTS.md` still loads.
  - `README.md`: kept the branch's file tree and added `AI_LOG.md`, `AGENTS.md`, `CLAUDE.md` and `demo/robotics.html` to it.
  - `demo/index.html`: kept the branch's header tools and added the robotics link above them. It moved the link's inline style into a `.brand .more` class that uses `--signal-text`, the AA-safe blue required by the project rules.
- **What we decided and why:** Approved the proposed resolutions, so main's robotics page and AI log come into the restructured demo without losing either side's work.
- **Files changed:** `CLAUDE.md`, `README.md`, `demo/index.html`, `demo/css/style.css`, `AI_LOG.md` (plus `AGENTS.md` and `demo/robotics.html` brought in from main)

### 2026-12-02: Robotics page added to the step bar
- **Who:** cmkep with Claude Code (Claude Opus 5.5)
- **Part of the project:** Robotics page (entry point in the `demo/index.html` header)
- **What we asked the AI:** Now that teammates' parts are on main, add the robotics example page to the main website.
- **What the AI suggested or did:** It found the page was already linked by a small text link in the header, and asked where it should appear. The options were a 5th step in the step bar, a card at the end of Compare, keeping the header link, or embedding the simulator as a real tab. After the choice, it added "5 · Real robots →" after "4 Compare". It is a link placed next to the tablist rather than inside it, so screen readers don't announce it as a broken tab. A dashed border and an arrow show that it opens another page. It checked the link in the browser pane at narrow and wide widths. It could not run `tools/a11y-audit.mjs` because Node isn't installed on this machine. The colours are the existing `--ink`, `--surface` and `--muted` tokens.
- **What we decided and why:** Chose the 5th step in the step bar, so the robotics page reads as the last step of the demo. The existing header text link stays as it is.
- **Files changed:** `demo/index.html`, `demo/css/style.css`, `AI_LOG.md`

### 2026-12-02: Step 5 restyled as a link to another page
- **Who:** cmkep with Claude Code (Claude Opus 5.5)
- **Part of the project:** Robotics page (entry point in the `demo/index.html` step bar)
- **What we asked the AI:** Make the 5th step look different from the tabs, with a more pronounced arrow, so it's obvious that it takes you to a separate page.
- **What the AI suggested or did:**
  - Before the restyle, "Play the pitch" seemed broken. The AI found the page had been opened from the file, which blocks the page's JavaScript modules, and showed that it works over localhost. No Python or Node is installed, so it served `demo/` with a small PowerShell script kept outside the repo.
  - Restyle: step 5 now has a blue outline and blue text with a filled number, a visible "New page" label, and a filled circle badge with Bootstrap's `box-arrow-right` (exit) icon, added to the icon sprite as `i-leave`. On hover the pill fills blue and the badge nudges right. The nudge is turned off under reduced motion.
  - The label first used the class `.note`, which clashed with an existing `.note` rule, so it was renamed `.leave`.
  - It checked light and dark mode in the browser pane. Contrast is at least 5.2:1 for the text in both states and both colour schemes. `tools/a11y-audit.mjs` still couldn't run because Node isn't installed.
- **What we decided and why:** Wanted step 5 to clearly read as leaving the demo rather than another tab.
- **Files changed:** `demo/index.html`, `demo/css/style.css`, `AI_LOG.md`

### 2026-12-02: Robotics page aligned with the main site's UI conventions
- **Who:** cmkep with Claude Code (Claude Opus 5.5)
- **Part of the project:** Robotics page
- **What we asked the AI:** Kartik asked the team to follow the UI packages and conventions he set up. Check whether the robotics page follows them, then bring it in line.
- **What the AI suggested or did:** It compared `robotics.html` with `index.html` and `css/style.css`, reported the gaps, and on approval fixed them, all inside `robotics.html`:
  - **Shared stylesheet:** the page now loads `css/style.css` instead of its own copy of the colour tokens, so it gets the vendored Archivo font (no more Google Fonts, so it works offline), the AA-safe `--signal-text` link colour, the `.btn` buttons and the focus ring. It kept only page-specific styles, overriding the few shared rules that clashed (`main` is a two-column grid in the demo; `.panel p` changed the stats' spacing).
  - **Buttons and icons:** the case tabs use the demo's `.steps` style. "Back to the Blur Lab demo" is a `.btn text small` with the `i-back` icon. Pause is a `.btn quiet small` with `i-pause`/`i-play` icons and a Space `<kbd>`. The three icons are copied from the Bootstrap Icons sprite in `index.html`.
  - **WCAG fixes:** under `prefers-reduced-motion` the simulation starts paused and the jump to the top doesn't scroll smoothly. The canvas has `role="img"` and an `aria-label` with the case, speed, exposure, peak blur and verdict. Arrow keys, Home and End move between the case tabs. Each table row has a real button, so keyboard users can open a case. The live verdict only changes when its text changes, so screen readers don't re-announce it every frame.
  - **Checks:** in the browser pane, light and dark mode look right. There are no console errors and nothing loads from outside the site. Links measure 4.61:1 or better. Keyboard, pause/play and table buttons were exercised by script. `tools/a11y-audit.mjs` couldn't run because Node isn't installed, and reduced motion couldn't be emulated in the pane.
- **What we decided and why:** Approved aligning the page so the whole site follows Kartik's conventions and the project's WCAG 2.2 AA rules. Only the robotics page (cmkep's own part) changed. No narration was added, since voice is optional.
- **Files changed:** `demo/robotics.html`, `AI_LOG.md`
