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

> **Note on the next four entries:** cmkep added them on 2026-12-02 from Rolando's `SESSION_LOG.md`, which he forgot to commit. That file summarizes his deliverable rather than each chat, so these entries are grouped by part of the project and dated by his commits. His file doesn't name the AI tool. Only commit `881e4e2` records one (`Co-Authored-By: Claude Opus 5.5`), so the other entries say "not recorded".

### 2026-12-01: Project restructure and the webcam intro (Rolando)
- **Who:** Rolando (ram10000-nyu) with an AI agent (tool and model not recorded)
- **Part of the project:** Project structure, intro
- **What we asked the AI:** Split the single-file demo into a small ES-module app. Build a full-screen webcam intro that waits for a fast arm swing, freezes on the blurred frame, highlights the blurred hand or foot, and fades in narrated context lines.
- **What the AI suggested or did:**
  - **Restructure:** `index.html`, `css/style.css` and `js/{main,pose,fixA,fixB,compare,ui,util,intro}.js`. Lab code moved as-is. Two duplicate block-matching loops were merged into one `util.blockMatch`, with identical results.
  - **Intro trigger:** two consecutive frames where some patch has motion above 0.6 and either blur above 0.2, a patch too plain to measure, or slow shutter on; or motion above 0.9 anywhere. A 1.5 s warm-up avoids false triggers.
  - **Highlight:** wrists and ankles are scored by nearby motion. If the tracker has lost one, it uses the last clear position, up to 0.7 s old. The label reads "Blurred hand/foot", with no left/right because the image is mirrored.
  - **Text and controls:** six lines fade in at the edges, so they never cover the subject. On narrow screens only the current line shows. Skip is always at the lower right and becomes "Into Blur Lab" with line 6. The team credit sits in the intro and the lab header. "Back to intro" replays it on the lab's camera.
  - **Narration:** pre-recorded clips from Kokoro-82M v1.0 (voice `af_heart`), rendered by `tools/make_narration.py` from the page text into mono 64 kb/s MP3s plus a manifest. A clip whose text no longer matches the page is skipped with a warning.
- **What we decided and why:** Browser speech voices sounded robotic, so the narration uses pre-recorded neural clips. "AR/VR" is spoken as "A-R V-R". The narration button reads "Click for narration" until the first gesture, because browsers require one before playing audio.
- **Files changed:** `demo/index.html`, `demo/css/style.css`, `demo/js/*.js` (split from the single file), `demo/js/intro.js`, `demo/audio/`, `tools/make_narration.py`, `README.md` (commits `42e5096`, `3fd7bff`, `8458506`, `eac3248`)

### 2026-12-01: Slow shutter mode and measurement fixes (Rolando)
- **Who:** Rolando (ram10000-nyu) with an AI agent (tool and model not recorded)
- **Part of the project:** Intro and lab (shared capture and pose code)
- **What we asked the AI:** Add a mode that makes exposure-time blur visible, and make the measurements reflect the blur the viewer sees.
- **What the AI suggested or did:**
  - **Slow shutter:** `FrameAverager` averages the last N frames (3 to 6, default 4). It's a switch in the intro and the lab header, with a frame slider in the lab. Toggling while frozen recomputes the frozen frame.
  - **One input for everything:** the motion meter, Fix A ranking, Fix B events, pose and the intro all read `frame.canvas` (the raw frame, or the slow-shutter average).
  - **Pose per frame:** MediaPipe's video mode smoothed blur away. With a 64 px forearm smear, wrist confidence was 0.89 in video mode against 0.60 per frame. Per-frame image mode (`PER_FRAME = true`) gives 0.93 / 0.65 / 0.20 / 0.18 at 0 / 64 / 96 / 140 px of blur.
  - **One capture per camera frame:** the loop uses `requestVideoFrameCallback`. The old rAF loop sampled a 30 fps stream twice on a 60 Hz screen, which zeroed motion every other frame and halved the average.
- **What we decided and why:** Kept the ghost copies from frame averaging on purpose, because they teach that exposure time causes blur. The README's Simplifications section describes this mode.
- **Files changed:** `demo/js/util.js`, `demo/js/main.js`, `demo/js/pose.js`, `demo/js/intro.js`, `demo/js/ui.js`, `demo/index.html`, `README.md`

### 2026-12-01: Merged Kartik's work into restructure-and-intro (Rolando)
- **Who:** Rolando (ram10000-nyu) with an AI agent (tool and model not recorded)
- **Part of the project:** Integration (landing, Fix A, tours, button system)
- **What we asked the AI:** Merge `kartik-work` into `restructure-and-intro` without losing either side's work.
- **What the AI suggested or did:** It kept Fix A's code as Kartik wrote it. It extended the shared tour code rather than replacing it: the moment-catching block became a shared `freezeMoment`, `tour` became `tourA` and `tourB`, and Fix B's walk-through got its own `setWalkB` / `initWalkB` / `stepWalkB` in `ui.js`. README conflicts kept both sides.
- **What we decided and why:** Fix B follows Fix A's patterns, so the two tabs read as one product.
- **Files changed:** merge commits `cb1ead8` and `12f95b8` (files from both branches)

### 2026-12-01: Fix B tab (Rolando)
- **Who:** Rolando (ram10000-nyu) with Claude Code (Claude Opus 5.5)
- **Part of the project:** Fix B
- **What we asked the AI:** Build the Fix B tab to explain how event cameras and a student–teacher framework recover pose from blurred images without paired annotations (arXiv 2507.22438), in the same pattern as Fix A.
- **What the AI suggested or did:**
  - **Walk-through:** four steps (What fires?, How did it move?, Warp and average, Teacher and student). The stage follows the step. Panel text comes from `tour-lines.js`, so the panel, captions and voice always match.
  - **Step 4 card:** a chart of the paper's Table 2 (mAP 37.5 / 40.4 / 50.4 / 51.6), a dashed reference line at 54.2, a "Pieces added" slider, and arm confidence on the sharp frame versus the Fix B image.
  - **Guided tour:** about 3 minutes, 21 recorded and captioned lines, with Voice optional. It shares Fix A's tour engine. A step bar under the video plays each step's clip.
  - **Core concepts (`conceptsB.js`):** tracking, neural networks, detection and robust estimation, each a live demo on the frozen frame, with purple accents that meet AA in both themes.
  - **Layout:** above 920 px the panel sticks beside the video and scrolls on its own. A fixed-size "Simulated events per second" tile replaced the flickering per-frame count.
  - **Verification:** in headless Edge with a fake camera and the pitcher clip, all steps showed the right caption, card and controls. The tour played every clip in order. The chart was checked in light and dark mode, the page height stayed constant during playback, and there were no console errors.
- **What we decided and why:** "KAIST" is spoken as "Kaiste". Clips use the same Kokoro settings as Fix A's, so the voices match. MediaPipe's visibility stands in for the paper's heatmap peak in the detection demo.
- **Files changed:** `demo/index.html`, `demo/css/style.css`, `demo/js/conceptsB.js` (created), `demo/js/tour.js`, `demo/js/tour-lines.js`, `demo/js/ui.js`, `demo/js/main.js`, `demo/js/fixB.js`, `demo/audio/` (commit `881e4e2`)

### 2026-12-02: Added Rolando's missing log to AI_LOG.md
- **Who:** cmkep with Claude Code (Claude Opus 5.5)
- **Part of the project:** AI_LOG.md
- **What we asked the AI:** Rolando forgot to commit his AI session log. Integrate it into this shared log.
- **What the AI suggested or did:** It read Rolando's `SESSION_LOG.md` and matched its sections to his commits for dates and file lists. It wrote four entries in the template, appended above with a note on where they came from. It named the AI tool only where a commit records one, and marked the rest "not recorded". No existing entries were edited.
- **What we decided and why:** Keep one shared log, as `AGENTS.md` requires, rather than adding his file separately.
- **Files changed:** `AI_LOG.md`
