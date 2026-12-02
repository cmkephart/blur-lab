# Blur Lab: Kartik's working context

Last updated: 2026-12-01. What Kartik built for Blur Lab, why, and how it was tested. Read this first in a new session; teammates can use it to find their way around his part.

## 1. Status right now

**Kartik's deliverables:**

| Deliverable | Status | Where |
|---|---|---|
| Add videos of pitchers throwing | ✅ The pitcher clip (`demo/sample.mp4`, chosen over 4 others by a per-frame pose test), plus upload for any other video, which freezes on that video's fastest moment | Sections 8, 9, 17 |
| Fix A tab: deepen the explanation | ✅ 4-step walk-through, spoken guided tour (camera, upload or clip), step 4 "Train on it" card, step bar under the video | Sections 10, 11, 13, 14 |
| Fix A tab: core concepts (MediaPipe as a neural network, optical flow, blur as convolution) | ✅ Three live demos on the frozen frame | Section 14 |
| Team, last: improve and "de-Claude" the UI | Shared. Kartik's parts are in: button system, Bootstrap Icons, WCAG 2.2 AA pass, audit tool | Sections 13, 15, 16 |

- **Pushed:** all of it is on `origin/kartik-work`. `main` (the live site) is unchanged at `899af45`, and there's no PR yet.
- **Open:**
  1. The task says "videos" and there is one clip (plus upload). Ask the team if that's enough.
  2. Merging into `main` is a team step. Rolando should OK the landing first, because his intro no longer opens on page load (section 12).
  3. Three accessibility items in teammates' parts are listed in `CLAUDE.md` ("Open items").
  4. Before demo day: listen to the recorded voice, and rehearse once on the room's projector with wifi off.
- **Tests:** the headless Chrome test scripts used for every section below were in a temporary session folder and aren't in the repo. Only `tools/a11y-audit.mjs` is committed.
- **Tools:** `ffmpeg` 9.1 is installed with winget. Until a new terminal picks up the PATH change, its full path is `%LOCALAPPDATA%\Microsoft\WinGet\Packages\Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-9.1-full_build\bin\`.

## 2. Setup that's done

1. **Clone:** `C:\Users\Kartik Parameshwaran\blur-lab`, from https://github.com/cmkephart/blur-lab (public; Kartik has write access, no fork needed).
2. **Branch:** `kartik-work`, created with `git switch --no-track -c kartik-work origin/restructure-and-intro`.
   - Why that base: the intro (and the task "narrate the intro") only exists on `restructure-and-intro` (by teammate ram10000-nyu). `main` has no intro.
   - Why not `main`: GitHub Pages serves `main`, so any push to `main` goes live within 1–2 minutes.
   - Not yet confirmed with the team. If they say "use `main`", merge `kartik-work` into it through a pull request.
3. **`CLAUDE.md` (repo root):** Karpathy coding guidelines from forrestchang/andrej-karpathy-skills (MIT), commit `2c60614`. Identical to Kartik's global copy plus one source line.
4. **`.claude/skills/i-have-adhd/` (SKILL.md + LICENSE):** from ayghri/i-have-adhd (MIT), upstream commit `08ef211`, unchanged. Opt-in: type `/i-have-adhd` once per session; "stop adhd mode" turns it off.
5. **Both are in** `c3e631c` ("Add Claude Code guidelines and i-have-adhd skill", 2026-12-01 16:15) and were pushed with the branch. Once merged, both files apply to Caleb's and Rolando's Claude sessions too. `CLAUDE.md` now also holds the "Blur Lab project rules" (owners, where the page freezes, accessibility).

## 3. How to run the demo

1. In the VS Code terminal (in `blur-lab`): `cd demo`
2. `py -m http.server`
3. Open http://localhost:8000 in Chrome (Firefox also works).
4. On the landing, choose **Play the pitch**, **Use my camera** (opens the intro, then asks for the camera) or **or upload a video**.
5. Stop the server with **Ctrl+C**.

The camera only works on `localhost` or `https://`, so double-clicking `index.html` won't work. `code blur-lab` only opens VS Code, not the page. No internet is needed: the pose model, MediaPipe and the font are in `demo/vendor`.

## 4. Git workflow

1. Never commit to `main` (it's the live site).
2. Save work: `git add <files>` → `git commit -m "..."` → `git push -u origin kartik-work`.
3. Open a pull request: `gh pr create`.
4. Get teammates' updates each session: `git fetch`, then merge from `origin/restructure-and-intro` (or `main`) as the team agrees. `kartik-work` now tracks `origin/kartik-work`, so plain `git push` and `git pull` work for your own branch.

## 5. Team task split

| Who | Task |
|---|---|
| Caleb | Application of the solutions |
| Rolando | Narration of the intro (deepen the problem statement); expand the Fix B tab |
| **Kartik** | **Task 1:** add videos of pitchers throwing. Status: done and pushed (sections 8, 17). |
| **Kartik** | **Task 2:** expand the Fix A tab: deepen the explanation, and add a core concepts section (MediaPipe as a neural network, optical flow, blur as convolution, whatever applies). Status: done and pushed (sections 10, 11, 13, 14). |
| Team, LAST | Improve and "de-Claude" the UI |

## 6. Repo map (`demo/`)

| File | What it does |
|---|---|
| `index.html` | Page markup: intro overlay, header + step tabs, camera stage (4 canvases), side panel per step, footer with paper citations |
| `css/style.css` | All styles: colour variables (light/dark), tabs, panel, meters, intro overlay |
| `js/main.js` | Startup: intro, camera/video/sample-clip sources, main loop, step navigation (`LAYOUT`), freeze on space |
| `js/intro.js` | Full-screen intro: waits for a fast, blurred swing, freezes, rings the blurred hand/foot, fades in 2 lines of text |
| `js/fixA.js` | Fix A: patch motion, patch blur, heatmap overlay, step 2 view |
| `js/fixB.js` | Fix B: simulated event camera, motion from events, warp-and-average blur, step 3 view |
| `js/compare.js` | Step 4: original, events, A image, B image side by side, with "arms tracked" scores |
| `js/pose.js` | MediaPipe Pose Landmarker (lite, v0.10.14 from `demo/vendor`), 3 instances (live, a, b), arm score, skeleton drawing |
| `js/ui.js` | Panel controls, tracking verdict + slip counter, Table 2 chart, slow-shutter UI, Fix A walk-through steps |
| `js/util.js` | Helpers: DOM lookup, canvases, shared `frame`, slow-shutter frame averager, grayscale, block matching |
| `js/tour.js`, `js/tour-lines.js` | Fix A guided tour and walk-through voice; every spoken line and caption (audio in `audio/tour/`) |
| `js/conceptsA.js` | Fix A core concepts: convolution, block matching, the pose network, on the frozen frame |
| `js/scan.js` | Finds an uploaded video's fastest frame |

Outside `demo/`: `tools/a11y-audit.mjs` (WCAG 2.2 AA audit) and `tools/make_tour_audio.py` (re-records the voice).

**The README's "Files" section is out of date:** it still says `demo/index.html` is the whole site (true on `main`, not on this branch).

### Fix A in the code

- **Paper:** Bright, Chen & Zelek, *Mitigating Motion Blur for Robust 3D Baseball Player Pose Modeling for Pitch Analysis*, MMSports '23. https://arxiv.org/abs/2309.01010
- **`analyzeMotion(src)`** ([js/fixA.js](demo/js/fixA.js)): shrinks each frame to 80×60, measures frame difference in the paper's 4×5 grid (20 patches), uses block matching (±3 px) for each patch's direction, ranks patches by motion.
- **`buildBlurA(selected, {nPass, len, fixedAngle})`:** smears the top N patches along their motion by averaging shifted copies, clipped to the patch; `nPass` repeats it ("blur filters stacked").
- **`drawHeat(...)`** draws the motion heatmap, `#1…#N` labels and direction arrows. **`renderFlow(...)`** is the step 2 view (left: heatmap, right: blurred training image + skeleton).
- **Table 2 chart:** `TABLE2 = [1.15, 0.68, 0.55, 1.43, 2.28, 3.44]` in [js/ui.js:72](demo/js/ui.js#L72) (pose loss for 0–5 stacked filters; best = 2, 3+ gets worse). "Use the paper's best settings" sets 3 patches, 2 filters.
- **Fix A panel text:** [index.html:121](demo/index.html#L121) onward (heading, sliders, chart, 4-step "how" list). The Compare table reports Fix A's gain as "2D pose loss down 54% (with web clips)".

## 7. Working agreement

1. Claude proposes **one Apple-style suggestion at a time** (what, why it showcases well, cost, how to test).
2. Kartik approves, then it gets implemented and tested before the next suggestion.
3. Answers follow the i-have-adhd style: next action first, numbered steps, at most 5 items per list, no filler.
4. Commit only with Kartik's approval.

## 8. Suggestion 1: pitcher clip (pushed in 61411dc)

- **What was done:** clip 1 from section 9 (Matt Belisle) was downloaded, and its license was confirmed through the Commons API as CC BY-SA 4.0 by Johnmaxmena2, own work. It was trimmed to 15.0–19.5 s with `ffmpeg` (`-ss 15.0 -to 19.5 -an -vf scale=1280:-2 -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -movflags +faststart`). The result is `demo/sample.mp4`: 4.5 s, 1280×720, 29.97 fps, 1.2 MB.
- **Code:** the button text in `index.html` (`#sampleBtn`) is now "Try a pitcher clip", and the source label in `main.js` is "Pitcher clip". The credit line is in the site footer and the README Credits, and the README's sample clip paragraph is updated.
- **Tested (headless Chrome, no camera):**
  1. The button appears and the clip plays.
  2. The tracker read "Locked on" 79 times, "Slipping" 36 times and "Lost you" 25 times, with 8 slips over about 3 loops.
  3. At release, Fix A's patch #1 sits on the blurred throwing arm.

- **What:** a **Try a pitcher clip** button on the start screen. The whole lab runs on a short clip of a pitcher throwing at normal speed. At release the arm smears, the skeleton turns red, and in Fix A patch #1 lands on the throwing arm.
- **Why:** show the problem in real use before explaining it (Apple's approach). The Fix A paper is about baseball pitch analysis, so a pitcher makes the problem obvious in 2 seconds. It also completes Task 1.
- **Cost: almost no code.** The page already shows a sample-clip button when `demo/sample.mp4` exists ([js/main.js:163](demo/js/main.js#L163) checks for it; [js/main.js:152](demo/js/main.js#L152) plays it). Add the file, rename the button (`#sampleBtn` in `index.html`) to "Try a pitcher clip".
- **Test (3 checks):**
  1. Click the button: the clip plays (it loops).
  2. Step 1, at release: the verdict drops to "Slipping" or "Lost you".
  3. Step 2, freeze (space) at release: patch #1 sits on the throwing arm.
- **Clip requirements:**
  1. Free: no payment, subscription or paid account.
  2. Exactly 30 fps (29.97 ok), real-time speed, **not slow motion** (slow-mo frames are sharp, no blur).
  3. License allows reuse on a public website, including trimming (public domain, CC0, CC BY, CC BY-SA, Pexels, Pixabay). No YouTube/MLB/broadcast footage.
  4. Pitcher is the main subject, throwing arm in frame through release; side view best.
  5. Under 10 MB, MP4.

## 9. Pitcher clip candidates

The search ran on 2026-12-01. All three clips are on Wikimedia Commons, CC BY-SA 4.0, 1080p and 29.97 fps (read from the file metadata). All three were filmed from the stands by fan Johnmaxmena2 at MLB games, so they aren't broadcast footage, but real players and MLB logos are visible. Nothing on Pexels, Pixabay, Mixkit, Coverr, the Internet Archive or DVIDS passed: wrong fps, slow motion, or paid.

| # | Clip | Length | Notes |
|---|---|---|---|
| 1 | [Matt Belisle, Cardinals 2015](https://commons.wikimedia.org/wiki/File:Matt_Belisle_of_the_St.Louis_Cardinals_2015.webm) | 24 s | One person, side view turning to three-quarter. Sepia tint. Trim to about 15–19 s. File: 3.0 MB, link checked 200 OK. |
| 2 | [Braxton51 (Jonathan Broxton, Brewers)](https://commons.wikimedia.org/wiki/File:Braxton51.ogv) | 12.6 s | One person, side view through the leg lift. Warm tint. Use the [1080p WebM copy](https://upload.wikimedia.org/wikipedia/commons/transcoded/1/1c/Braxton51.ogv/Braxton51.ogv.1080p.vp9.webm) (4.9 MB, link checked 200 OK). |
| 3 | [Hyun-jin Ryu pitching motion](https://commons.wikimedia.org/wiki/File:Hyun-jin_Ryu_Pitching_motion.webm) | 14.7 s | Shot through backstop netting, 3 people in frame. Download link not checked (rate-limited). |

- **Credit line pattern:** "<title>" by Johnmaxmena2, via Wikimedia Commons, CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Trimmed and re-encoded.
- **ShareAlike:** the trimmed clip must also be released under CC BY-SA 4.0. That covers the clip, not the rest of the site.
- **Rejected:** Gant Windup (CC0, but 23.976 fps), Mixkit 856 (tagged slow motion), Pexels 5182923 (25 fps), Kenta Maeda clip (24 fps), Michael Grove warm-up (60 fps).

**Pose test of all 5 qualifying clips (2026-12-01).** The site's own model (MediaPipe Pose lite) ran on every frame. A frame counts as "locked" when the arm score is above 0.80 (the site's "Locked on"); "lost at fast" means an arm score below 0.55 on the 10% of frames with the most motion.

| Clip | Person found | Person height | Locked | Arm score, slow / fast | Lost at fast | Peak motion | >1 person |
|---|---|---|---|---|---|---|---|
| **Belisle** (full 24 s) | 97% | 0.80 of frame | 28% | 0.64 / 0.68 | 25% | 1.00 | 0% |
| **Belisle, site window 15.0–19.5 s** | | | 68% | 0.98 / 0.97 | 7% | 0.67 | |
| Braxton | 90% | 0.63 | 47% | 0.92 / 0.97 | 3% | 0.84 | 0% |
| Ryu | 100% | 0.63 | 55% | 0.83 / 0.90 | 0% | 0.58 | 0% |
| Kato | 94% | 0.49 | 0% | 0.45 / 0.42 | 100% | 1.00 | 90% |
| Harrison | 100% | 0.36 | 0% | 0.48 / 0.51 | 82% | 0.41 | 2% |

**Decision: keep Belisle.** It has the biggest single pitcher and the strongest motion. In the site window the tracker is 96–99% sure until release, then drops to 50–64% from 18.25 to 19.25 s. That is the failure Fix A addresses. Braxton and Ryu track well throughout, so they never show the failure. Kato and Harrison track poorly even when still: small or rear view, with other people in frame. (The test page and scripts were in a temporary session folder and aren't in the repo.)

## 10. Suggestion 2: Fix A walk-through (pushed in 61411dc)

- **What:** the Fix A panel became 4 narrated steps: **What moved?** → **Rank the patches** → **Smear only those** → **Train on it**. Each step changes both canvases and their captions, and shows one short paragraph of narration. Sliders appear progressively, so step 4 shows all of them (the old full view).
- **For presenting live:** → / ← or a clicker's Page Down / Page Up step through, and space freezes. Clicking Back or Next with the mouse doesn't steal focus, so space still freezes right after.
- **Code:**
  - `index.html`: the Fix A panel, with narration in `#walkSay` and controls grouped by `data-from`.
  - `ui.js`: `setWalkA`, `initWalkA` and `stepWalkA`, plus `controls.stepA`.
  - `main.js`: `CAPS_A` (captions for each step) and the arrow-key handling.
  - `fixA.js`: `drawDiff` (the step 1 amber change map), `drawHeat` with `showScores` (the step 2 scores from 0 to 100), and `renderFlow` per step.
  - `style.css`: `.walk` and `.say` styles.
- **Test:** headless Chrome with a fake camera ran 17 checks, all passing, with screenshots of each step. The only console errors were the 2 that were already there: the 404 for the optional `sample.mp4` and for `favicon.ico`.
- **Edit the wording:** the narration lives in `index.html` (`#walkSay`), and the captions in `CAPS_A` in `main.js`.

## 11. Fix A guided tour with voice-over (pushed in 61411dc; voice re-recorded in 1872fae)

- **What:** in the Fix A tab, **Play the guided tour** gives about 2.5 minutes of spoken narration with captions. It works on any source: the camera, an uploaded video or the pitcher clip.
  - It waits for fast motion, then freezes just after the motion peaks. If the viewer already froze a frame, it uses that one.
  - It walks through steps 1–4 and quotes that frame's own numbers: patch #1's position, score and direction, and the pose model's arm confidence on the sharp image against the blurred one.
  - It moves an amber ring onto patch #1 and sweeps the Table 2 chart from 0 to 5 filters.
- **Figures quoted, all from the paper (arXiv 2309.01010):**
  - 30 fps broadcast video causes the blur; motion comes from GMA optical flow; the grid is 4×5.
  - 3 patches beat 1, 5, 7 and 9 (Table 3).
  - Blacking the patch out scored 2.12, ordinary blur 0.99, blur along the motion 0.55 (Table 4).
  - Filters: 1.15, 0.68, 0.55, then worse from 3 (Table 2).
  - 2D pose error down 54% (Table 5).
- **Robustness:**
  - Captions always show. When speech is muted, unavailable or fails, each line stays up for its reading time.
  - The best voice is picked automatically: Edge's "Natural" voices, then Google US English, then Samantha.
  - Stop, Escape, clicking a step, switching tabs or changing source all stop the tour.
  - Voice on/off keeps the captions running.
- **Header button:** **Camera or video** at the top is always visible and goes back to the start card (camera, video file or pitcher clip). Before this, the only way back was the small "Change source" link at the bottom of the panel.
- **Code:** `js/tour.js` (new). `fixA.js` gained `patchInfo` and `motionRaw`; `ui.js` now exports `setWalkA` and `setRange`. In `main.js`: `initTourA`, `chooseSource`, and arrow keys stop the tour. `index.html` has the tour buttons, `#tourCap` and `#tourSpot`; `style.css` has the `.tour-*` styles.
- **Tested in headless Chrome** (no camera and no voices, so the caption-only path): 12 of 12 checks passed. Three captures on the pitcher clip froze on the stride, the arm cocked, and the follow-through. Fix A's patch score favours big moving areas over the thin arm at release, so to show the release itself, press space at release and then play the tour.

## 12. Product-demo UI changes (pushed in 04e7e96)

**Where they came from:** Codex's UI suggestions, checked by a research agent. That agent's main finding was that the site needed internet to run at all. Its references:
- Permissions best practices: https://web.dev/articles/permissions-best-practices
- How to give a perfect demo: https://scottberkun.com/2011/how-to-give-a-perfect-demo
- Image Kernels (for the core concepts section): https://setosa.io/ev/image-kernels/
- R2D3: https://r2d3.us/visual-intro-to-machine-learning-part-1/

**What changed:**
1. **Works offline.**
   - `demo/vendor/` (25 MB) holds the MediaPipe 0.10.14 bundle and wasm (taken from the npm package), the pose model, and the Archivo font. License texts are included, and `demo/vendor/README.md` explains how to update them.
   - `pose.js` loads from `vendor/`; Google Fonts links were removed and a local `@font-face` added in `style.css`.
   - **The tour's voice:** offline, only voices installed on the device are used. A voice that hasn't started within 2.5 s gets swapped for an installed voice, or the tour goes captions-only.
2. **Landing screen** (`#landing`, `openLanding`/`closeLanding` in `main.js`): the pitcher clip loops behind "Why fast motion breaks pose tracking", with **Play the pitch**, **Use my camera** and **or upload a video**.
   - No camera request until **Use my camera**, which runs Rolando's intro unchanged. `intro.js` was not modified.
   - **Agree this with Rolando before merging:** the intro no longer opens on page load.
3. **Jump to release and Replay pitch** (`#clipTools`), shown only when the pitcher clip is the source.
   - The release is at 3.17 s (`data-release` on `#sampleBtn`).
   - A freeze waits for a *new* frame (`frameMoved()` in `fixA.js`), because the clip shows most frames twice.
   - **Play the pitch** plays from the start and freezes at the release. The tour does the same with the pitcher clip.
4. **W3C tab keys:** with a step tab focused, ← → Home End move between tabs, and only the selected tab can be reached with Tab (roving tabindex). Elsewhere ← → still step the Fix A walk-through, and Page Up/Down still work for clickers.

**Frame-rate finding:** sample.mp4 is 29.97 fps, but only about 15 frames per second are distinct during the throw. Ryu and Braxton repeat frames too. Only Kato is a true 30 fps, and it is the worst for pose tracking. The blur in each frame is still real camera blur. A true 30 fps clip with a good pose would need to be filmed: a teammate pitching, side view, phone at 30 fps.

**Tested** in headless Chrome with every host except localhost blocked, 13 of 13 checks passing:
- nothing loaded from the internet, and the font and model came from the repo
- no camera request on arrival
- **Play the pitch** froze at 3.21 s with "Slipping"
- **Jump to release** froze at 3.196–3.207 s across 3 tries
- the tour froze at 3.19 s
- the tab keys, **Use my camera** asking only after the click, and upload from the landing all worked

**Still to do from the research:**
- bigger labels on the Compare tab (a lower score there means a harder training example, not a worse fix)
- a WCAG 2.2 AA pass (done later, section 16)
- a recorded backup video of the demo
- rehearsing on the room's projector

## 13. Voice, step 4 card and buttons (pushed in 1872fae)

**Pushed first:** commit `04e7e96` (offline assets, landing, jump to release, tab keys) is on `origin/kartik-work`. `main` is untouched.

**Then:**
1. **Human voice.** All 34 tour lines (about 159 s, 1.4 MB) are recorded with Kokoro-82M (Apache-2.0), voice `af_heart`, and saved in `demo/audio/tour/*.mp3`.
   - The script lives in `demo/js/tour-lines.js`: `text` is the caption and `say` the pronunciation, e.g. "G. M. A.", "two-D".
   - Re-record with `tools/make_tour_audio.py`. The model files aren't in the repo; its header says where to download them.
   - One `Audio` element plays every line, so Safari allows it after the first click.
   - Fallbacks: the recording, then the browser's voice (a stuck one switches to a device voice after 2.5 s), then captions only.
   - The voice never says frame-specific numbers. They appear in amber under the caption ("This frame: patch #1 is …"), so captions match the audio word for word.
2. **Step 4 "Train on it" card** (`#trainCard`) takes image 1's place in the stage. It holds the Table 2 chart, the "Blur filters stacked" slider, the 3+ warning, and big arm-confidence numbers for the sharp frame and the training image (set in `fixA.js` `renderFlow`). The tour no longer scrolls the page.
3. **Button system** (`style.css`):
   - Emphasis levels: filled, `.accent` (amber, Fix A's tour), `.tonal` (Next), `.quiet` (outlined), `.text` (Back to intro), `.toggle` (Voice on/off stays secondary).
   - Sizes: 44 px tall, 38 px for small buttons.
   - Hover, pressed, focus and disabled states, with motion off when reduced motion is set.
   - Icons from an inline SVG sprite at the top of `index.html`; Freeze shows a Space `<kbd>` hint and swaps to Resume with a play icon.
   - A Stop button sits in the caption bar beside the video.
   - Sources: Apple HIG (buttons), Material 3 (button emphasis), WCAG 2.2 target size.

**Tested:**
- Offline suite (every host except localhost blocked): 13 of 13.
- UI suite at 1366×768: 14 of 14. The recorded lines play to the end. The step 4 card, chart and training image fit with no scrolling, the card ending at 742 px even with the warning. The confidence read 73% on the sharp frame against 47% on the training image.

## 14. Core concepts and the live-demo voice (built and tested 2026-12-01, pushed in c65ce7f)

**Pushed before this:** `1872fae` (recorded voice, step 4 card, buttons) on `origin/kartik-work`.

1. **Core concepts section** (`#conceptsA` in `index.html`, `js/conceptsA.js`). It sits below the lab, only on the Fix A tab, and is linked from the panel ("Core concepts … ↓"). All three demos use the frozen frame and dim with "Freeze a frame" while the video plays.
   - **Blur is a convolution.** A 31×31 crop is taken around the strongest change in patch #1 (`hotSpot` in `fixA.js`). The line kernel's length (3–15) and angle (starting at patch #1's motion) are adjustable. It shows the blurred crop and the arithmetic, e.g. "(96 + 94 + … + 88) ÷ 9 = 88". Click a pixel or use the arrow keys to pick another. Paper: Eq. 2–3.
   - **Optical flow by block matching** (`blockCosts` in `fixA.js`, the same sampling as `analyzeMotion`). For patch #1, #2 or #3 it shows tiles for now / before / before-shifted, a 7×7 mismatch map, and the best shift. A near-tie (best above 90% of the no-shift mismatch) is called "uncertain" instead of being overclaimed. Paper: GMA, and the patches with the largest total flow.
   - **MediaPipe Pose is a neural network.** It shows visibility for the 6 arm joints on the sharp frame and on the training image, and the biggest drop. Example from the release frame: left wrist 52% → 19%.
2. **Walk-through voice for live demos.**
   - Changing step yourself (step buttons, Back/Next, → ←, a clicker's Page Up/Down, or the new step bar) speaks that step's panel text.
   - The lines are `walk1`, `walk2`, `walk3`, `walk4a` and `walk4b` in `tour-lines.js`, recorded with Kokoro (39 lines, 1.8 MB in total).
   - The panel paragraphs (`<p data-line>`) are filled from `tour-lines.js`, so the text equals the audio.
   - **Voice off** or Escape silences it, and starting the tour cuts it.
3. **Step bar under the video** (`#walkBar`, Fix A only): ‹ Step n of 4 · title ›. Presenters no longer scroll to the panel's Back/Next, which sat below the fold on laptops (y = 1152 on a 1000 px screen).

**Tested:**
- Live suite with a camera, 11 of 11: each way of changing step speaks the right line, step 4 speaks two lines in order, Voice off is silent, and the tour on the camera ran swing → gotIt → step one in 21 s.
- Concepts 13 of 13, including checks that the arithmetic is right and that a near-tie is called uncertain.
- Offline 13 of 13 and UI 13 of 13, with no regressions.

## 15. UI libraries checked, and Bootstrap Icons (built and tested 2026-12-01, pushed in c65ce7f)

**Libraries checked (versions from npm on 2026-12-01):**
- **Bootstrap 5.3.9** works without React, but adopting it would mean rewriting every tab's HTML in its class names. Loading its CSS on the page as a test changed only a few styles (our CSS wins) and added 31 KB of CSS plus 24 KB of JS (gzipped) that nothing used.
- **Bootstrap 6.0.0-alpha.2** is an alpha, not ready to use.
- **shadcn/ui (CLI 4.23.1), MUI 9.6.0 and Ant Design 6.7.2** all need React and a build step. Using any of them means rewriting the site.
- **Ant Design Pro** is an admin-dashboard template, which is the wrong kind of product for this site.
- shadcn's default look is also the usual look of AI-generated apps, which works against the "de-Claude" goal.
- **Already borrowed:** Material 3's button emphasis levels (MUI's design source) are in the button system from section 13.

**Built:** the 12 hand-drawn button icons are now Bootstrap Icons 1.13.2 (MIT).
- They use the same symbol ids, so no JS changed.
- The 8 line icons get a 0.5 outline so they match the bold button text.
- The license is in `demo/vendor/bootstrap-icons/LICENSE`.

**Tested:**
- 20 icon references resolve, and close-ups of every icon button in each state were checked.
- Offline 13 of 13, with no external requests.
- UI 13 of 13.

## 16. WCAG 2.2 AA pass and the team audit tool (built and tested 2026-12-01, pushed in 911c20d)

**Audit:** axe-core 4.14.1 (the engine behind Lighthouse) plus scripted checks of every view. These already passed:
- keyboard focus: 3 px ring at 3.6–5.1:1, never covered
- target size
- tracker states shown as words
- captions with Voice off
- reduced motion for the pulses and the button press

**Fixed (Kartik's parts):**
1. Footer links now use `--signal-text` (#2B59F7, 4.61:1 on --bg).
2. The `<kbd>` in buttons is no longer at 65% opacity, so Space on the blue Freeze button is white at 5.14:1.
3. The "Fix A · Core concepts" kicker now uses `--a-text` (#915F00, 4.65:1).
4. The Table 2 chart's `aria-label` (listing the numbers) is now on the `svg[role=img]`. It used to sit on a div, where it was not allowed.
5. The landing has a **Pause video / Play video** button (`#landingPause`, WCAG 2.2.2). Under reduced motion the landing still starts as a still frame, and the button reads Play video.

**For the team:**
- `tools/a11y-audit.mjs` (one command, about 50 s). It runs its own static server and Chrome, and pins axe-core by SHA-256, caching it in the temp folder.
- The CLAUDE.md section "Blur Lab project rules" has the 8 rules, who owns what, and the open items.
- The README has a short pointer.

**Open, in teammates' parts:**
- The Compare `th` "A · 2023" is at 3.66:1.
- Rolando's `.intro-line` slides under reduced motion.
- The shutter switch knob is at about 1.5:1. The audit doesn't catch this one.

## 17. Text over the landing video, and freezing on an upload's fastest moment (2026-12-01, pushed in 911c20d)

**Landing text over video.** It had been measured over 12 frames of the loop at three screen sizes.
- **The problem:** the gold kicker was at 1.4–1.8:1 everywhere, and on phones the title and lede also failed.
- **The fix:** `.landing-copy::before` adds a scrim that starts 80 px above the text, wherever it wraps.
- **Now:** at least 7:1 everywhere.
- **The audit** (`tools/a11y-audit.mjs`) has a new text-over-video check at 1400×1000 and 390×844. axe now also waits for colour transitions before measuring, which used to give false alarms on the Freeze button.

**Fastest moment for uploaded videos.**
- **How it finds it:** `js/scan.js` decodes the file in the background with a hidden `<video>`. For each frame it seeks, then waits for both `seeked` and `requestVideoFrameCallback`; `seeked` alone gave stale frames.
- **How it measures:** the same patch measure as Fix A, with `imageSmoothingQuality = "high"`. The default bilinear downscale ranked the stride (2.08 s) above the release.
- **What it skips:** repeated frames, and cuts (median patch > 0.06).
- **Long videos:** over 20 s they are sampled sparsely, then refined frame by frame from a real frame timestamp.
- **How playback stops:** main.js stops on the shown frame's `mediaTime` (`frameTime`) instead of `currentTime`, which trails the shown frame by up to about 7 ms.

**UI and voice:**
- Clip tools show "Finding the fastest moment… N%", then **Jump to fastest moment** and **Replay video**.
- The tour has new lines: `scanning`, `watchFastest` and `gotFastest`, recorded with Kokoro, for 42 lines in total.

**Tested** with scantest.mjs, 6 of 6:
- A 6 s synthetic video (moderate move, very fast move, then a cut) freezes at 2.77 s, inside the very fast part. The tour freezes there too.
- A 60 s synthetic video, with the tour started mid-scan: it says "scanning", then freezes at 40.17 s, the exact frame.
- The pitcher clip uploaded as a file freezes at 3.00 s, at the release.

**Rules written down** in the README ("Where the page freezes") and in CLAUDE.md.
