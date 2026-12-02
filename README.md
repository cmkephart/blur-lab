# Blur Lab: why fast motion breaks robot vision

**Try it live:** https://cmkephart.github.io/blur-lab/demo/ (works in Chrome, Edge or Firefox; allow the camera when asked)

Blur Lab is a website that runs in your browser. You break a pose tracker by swinging your arm in front of your webcam. Then you try out two research methods for making pose models robust to motion blur, and compare them side by side.

**Course concept:** perception at the limits of the sensor. A 30 fps camera smears anything fast, and that includes a robot arm, a drone's view, or a person moving near a robot. The demo covers optical flow, human pose estimation, event cameras, and data augmentation for robustness.

## Papers

- **Fix A:** J. Bright, Y. Chen, J. Zelek. *Mitigating Motion Blur for Robust 3D Baseball Player Pose Modeling for Pitch Analysis.* MMSports '23 (ACM Multimedia workshop). https://arxiv.org/abs/2309.01010
- **Fix B:** Y. Kim, H. Cho, K.-J. Yoon. *From Sharp to Blur: Unsupervised Domain Adaptation for 2D Human Pose Estimation Under Extreme Motion Blur Using Event Cameras.* arXiv 2025. https://arxiv.org/abs/2507.22438

## How to run it

The page is split into JavaScript modules, and browsers only load modules (and allow webcam access) over `https://` or `localhost`. Double-clicking `index.html` won't work. Do this instead:

1. Open a terminal in the `demo` folder.
2. Run `python3 -m http.server` (on Windows, `py -m http.server` also works).
3. Open http://localhost:8000 in Chrome, Edge or Firefox.
4. The first screen offers **Play the pitch** (the built-in clip), **Use my camera** (which opens the intro and only then asks for the camera) or **upload a video**. To switch later, click **Upload a video** or **Camera or video** at the top of the page. Choosing the camera opens the intro (see below); press **Skip** to go straight to the lab.

It runs with no internet connection: the MediaPipe library, the pose model and the font are in `demo/vendor` (see its README). Everything runs in your browser. No video is uploaded anywhere. Before a live demo, rehearse once with wifi off.

**Accessibility:** the page targets WCAG 2.2 AA. Before pushing a UI change, run `node tools/a11y-audit.mjs` from the repo root. It takes about a minute and lists anything that fails. The rules are in `CLAUDE.md`, so Claude Code follows them too.

**Pitcher clip:** `demo/sample.mp4` is a 4.5-second clip of a pitcher throwing at normal speed, so the arm blurs at release. The file is 29.97 fps, but the phone captured about 15 distinct frames a second during the throw, so most frames appear twice. The page handles this: every freeze waits for a new frame. **Play the pitch** plays it from the start and freezes at the release. While it's the source, **Jump to release** and **Replay pitch** sit under the video, and both guided tours freeze at the release. The release time (3.17 s) is the `data-release` attribute of `#sampleBtn` in `index.html`; update it if you replace the clip. The clip buttons only appear while a `sample.mp4` exists.

**Hosting:** the `demo` folder is a static site, published with GitHub Pages from the `main` branch (root). Any change pushed to `main` goes live at the link above within a minute or two.

## What to do on each step

| Step | What you do | What to notice |
|---|---|---|
| Intro | Swing an arm fast in front of the full-screen webcam. The pose skeleton is drawn live on top | Once the frame is both moving fast and visibly blurred, it freezes on that frame and rings the blurred hand or foot ("Blurred hand · tracker lost it" when the pose model dropped it). Then six lines fade in one at a time, three on each side of the frame so the person in the middle stays visible, each read aloud by a recorded narrator. Click **Click for narration** (upper right) once to allow the sound, because browsers block audio until you click. **Skip** (lower right) works at any time and turns into **Into Blur Lab** when the last line appears. The lab keeps using the same camera. If your swing isn't fast enough, turn on the **Not fast enough? Try the slow shutter mode!** switch. **Back to intro** in the lab header replays it |
| 1. Break the tracker | Wave slowly, then swing an arm as fast as you can | The skeleton goes from blue to dashed red, the readout drops to "Slipping" or "Lost you", and the slip counter goes up |
| 2. Fix A: flow patches | Press **Play the guided tour**, or press **space** mid-swing to freeze and step through 1–4 yourself (→ / ←) | The tour freezes a fast moment and explains each step aloud, with captions, using that frame's own numbers. Only the top-ranked grid patches get blurred. With 3 or more stacked filters a warning appears, matching the paper's Table 2 (shown as a chart) |
| 3. Fix B: event camera | Press **Play the guided tour**, or press **space** mid-swing to freeze and step through 1–4 yourself (→ / ←). Lower the event threshold | The tour explains what an event camera is, how its motion becomes fake blur on labeled sharp images, the teacher–student training on unlabeled blurry footage, and the paper's results. Events (red brighter, blue darker) only fire on moving edges. The blur follows each region's own motion and length. Step 4 charts the paper's Table 2 (accuracy as each piece is added) |
| Any step: slow shutter | Turn on the **Not fast enough? Try the slow shutter mode!** switch under the Blur Lab title, then set how many frames to average | Each image becomes the average of the last 3–6 frames, a 100–200 ms exposure instead of 33 ms. A fast swing turns into overlapping ghost copies of your arm, and the tracker loses it more easily: longer exposure is what causes blur |
| 4. Compare | Freeze mid-swing | The original frame and both training images side by side, with how well the same pose model tracks the arms in each |

## How each method is implemented here

**Fix A (`js/fixA.js`: `analyzeMotion`, `buildBlurA`)**
1. Each frame is shrunk to 80×60 and compared with the previous one. This measures motion in the paper's 4×5 grid.
2. Patches are ranked by motion, and block matching gives each patch's direction.
3. The top *N* patches are smeared along that direction by averaging shifted copies. The paper's oriented kernel is normalized the same way, so brightness is preserved. "Blur filters stacked" repeats the blur.

**Guided tours of Fix A and Fix B (`demo/js/tour.js`, script in `demo/js/tour-lines.js`)**
- **Voice:** a recorded voice (Kokoro-82M, `af_heart`; see `demo/audio/tour/README.md`), the same in every browser and offline. If a recording can't play, it falls back to the browser's voice. Captions always show, so the tour also works muted.
- **Any source:** it freezes on a fast moment (see "Where the page freezes" below), or uses a frame you froze yourself.
- **Steps 1–4:** it walks through them while showing that frame's own numbers (patch position, score, direction, arm confidence) under each caption.
- **Figures quoted** for Fix A come from its paper's Tables 2–5 (filters, patch count, patch type, results); for Fix B, from its paper's Tables 1, 2 and 7 (mAP on the blurry EHPT-XC test images).

**Where the page freezes.** The explanation of Fix A needs a frame where something moves fast, because that is where the blur is worst. The page finds one in a different way for each source:

| Source | Where it freezes | How |
|---|---|---|
| Pitcher clip | The release, 3.17 s | Set by hand: `data-release` on `#sampleBtn` |
| Uploaded video | The video's fastest frame | `demo/js/scan.js` reads the whole file in the background as soon as it's uploaded. **Jump to fastest moment** (under the video) and the tour then play into that frame from 0.5 s before it and freeze on it |
| Camera | Just after the motion peaks | The tour waits for "Motion in frame" to pass 50%, then freezes as the motion starts to fall |

The rules the scan follows:
1. **Same measure as Fix A:** each frame is compared with the last different frame at 80×60, and its motion is that of the busiest of the 4×5 patches.
2. **Repeated frames are skipped,** not counted as stillness. Footage shot at 15 fps and stored at 30 repeats every other frame.
3. **Whole-picture changes are skipped:** a cut, a flash or a fast camera pan. Fix A is about one part of the picture moving fast.
4. **The frame with the most motion wins.** Videos longer than 20 s are sampled every few frames first, then checked frame by frame around the best one.
5. **Playback stops on that frame's own timestamp,** not on the playback clock (which can trail the frame on screen), so the freeze lands on the exact frame.

While the scan runs, the button under the video shows its progress (about 8 s for the 4.5 s pitcher clip in testing). If the tour reaches that point first, it says it is scanning and waits. Tested on the pitcher clip uploaded as a file: it finds 3.00 s, at the release. It was also tested on two videos made for the test, 6 s and 60 s long. Each has a moderately fast move, a much faster one and a hard cut, and it finds the much faster move every time.

**Step 4 "Train on it":** the Table 2 chart, the blur-filters slider, and the pose model's arm confidence on the sharp frame and the training image take the left image's place. Everything sits next to the training image without scrolling.

**Manual walk-through, for live demos:**
- **Moving between steps:** a step bar under the video (‹ Step 2 of 4 · Rank the patches ›), the panel's steps, the → / ← keys and a clicker's Page Up / Page Down all move between steps.
- **Narration:** each step's panel text is spoken in the same recorded voice when you change step (lines `walk1`–`walk4b` in `tour-lines.js`). **Voice off** silences it.
- **Sources:** it works the same on the camera, an uploaded video or the pitcher clip.

**Fix A core concepts (`demo/js/conceptsA.js`):** a section below the lab on the Fix A tab. Three demos run on the frozen frame:
1. **Motion blur is a convolution:** a magnified piece of the moving edge, a line kernel you can lengthen and turn, the blurred result, and the arithmetic for any pixel you click.
2. **Optical flow by block matching:** the mismatch for every shift of patch #1, #2 or #3, the best shift, and a note when the direction is uncertain.
3. **MediaPipe Pose as a neural network:** the visibility score for each arm joint on the sharp frame and on the training image, and the biggest drop.

The section follows the paper's Section 3.1 (Eq. 2–3, Table 3), and is honest about where this page uses block matching instead of the GMA network.

**Fix B (`js/fixB.js`: `analyzeEvents`, `buildBlurB`)**
1. **Simulated events:** at 160 px wide, a pixel fires an event each time its log brightness moves more than the threshold *C* away from its level at its last event. This is the standard event-camera model used by simulators such as ESIM.
2. **Motion from events:** the image is split into 8×8 blocks. Only blocks with at least 4 events are treated as moving, and block matching gives their motion. Motion is interpolated between blocks to get a value for every pixel.
3. **Blur synthesis, as in the paper:** the sharp frame is forward-warped along each pixel's motion to 2N + 1 moments (N = 5, so 11). The copies are averaged, and pixels the warp leaves empty (holes) are skipped.

**Fix B step 4 "Teacher and student":** a card with the paper's Table 2 (blurry-image mAP 37.5 with no adaptation, 40.4 with the event-based blur, 50.4 adding the student, 51.6 with mutual uncertainty masking), a dashed line at 54.2 for a model trained with hand labels on blurry images, and the pose model's arm confidence on the sharp frame and the Fix B training image takes the left image's place, as in Fix A. The teacher–student training itself isn't run here.

**Fix B manual walk-through:** the same as Fix A's. A step bar sits under the video (‹ Step 3 of 4 · Warp and average ›), and changing step any way (step bar, panel steps, → / ←, a clicker) reads that step's panel text aloud (lines `walkB1`–`walkB4b` in `tour-lines.js`, which also fill the panel). One **Voice** setting covers both tabs.

**Fix B core concepts (`demo/js/conceptsB.js`):** a section below the lab on the Fix B tab, in the same style as Fix A's. Four demos run on the frozen frame:
1. **Tracking:** the path of the faster wrist over the last second (dashed where the tracker was unsure), how far it jumped between the last two frames, and how many simulated events fired around it in that gap.
2. **Neural networks:** this frame's six input channels (red, green, blue, positive and negative events, motion size), which of them each of the paper's networks reads, and its score on real blur (Table 4: image 30.5, events 43.5, both 40.4, the full teacher 46.9).
3. **Detection:** keypoint heatmaps and the center peak on the sharp frame or the Fix B image, and the pose confidence of Eq. 3 with its arithmetic. MediaPipe's visibility stands in for the heatmap peaks.
4. **Robust estimation:** two opinions per joint (the pose model on the Fix B image and on its mirror image), kept only where both are above th′ and agree within 6% of the image width, as a stand-in for mutual uncertainty masking (Eq. 9–11, Table 6). The panel sticks beside the video on wide screens and scrolls on its own, and the event readout is a fixed-size "Simulated events per second" tile.

**Slow shutter (`FrameAverager` in `js/util.js`):** the last 6 camera frames are kept, and the image passed on is the per-pixel average of the most recent N (3–6, default 4). **Every computation reads the frame after this step:** the motion meter, Fix A's patch ranking, Fix B's simulated events, the pose model, the on-screen views, both blur tools and everything in the intro. The raw camera frame is used only to build it. One result: in slow shutter mode the "Motion in frame" meter reads lower, because consecutive averaged frames differ by (newest − oldest frame) / N. Frames are captured once per real camera frame (`requestVideoFrameCallback`), so N frames really means N different frames. Toggling the mode while frozen recomputes the frozen image.

**Pose model (`js/pose.js`):** MediaPipe Pose Landmarker (lite), run **fresh on every image** (IMAGE mode). One instance serves the live image, the A image and the B image. "Arms tracked" is the lower of the two arms' average shoulder/elbow/wrist visibility. Why per-frame: in VIDEO mode the model tracks from the previous frame and smooths its outputs over time, which hid blur almost completely. With a 64 px smear on one forearm, wrist confidence was 0.60 per frame (0.93 when sharp), but 0.89 on the first blurred frame in VIDEO mode, and it only dropped after about 10 blurred frames in a row. That is longer than a swing lasts. Set `PER_FRAME = false` in `pose.js` to compare.

## Simplifications (what differs from the papers)

- Neither paper's model is retrained. The page shows the **training images** each method would create, and how an off-the-shelf model reacts to them. A lower score on a training image means it is a harder example, not that the method is worse.
- Fix A uses block matching in place of the GMA optical-flow network.
- Fix B simulates events from a 30 fps webcam. A real event camera fires with microsecond timing. The paper also gets motion from a self-supervised event-based flow network rather than block matching, and adds a "blur translation" step plus a teacher–student training stage. None of those are reproduced here.
- **Slow shutter mode is not a real long exposure.** A real shutter collects light continuously, so a moving arm becomes a smooth smear. Averaging a few 30 fps frames only adds up a few separate instants, so a fast arm shows as overlapping ghost copies with gaps between them. On a fast swing it still reads as motion blur, and it shows the main point: blur comes from exposure time. Neither paper uses frame averaging. It is only here to make blur easier to produce with a webcam.
- **The pose model runs on each frame independently.** Real-time trackers usually carry information from frame to frame and smooth over time, which makes them steadier and hides brief blur. Here every frame is judged on its own so the effect of blur is visible. Per-frame detection also costs more: step 4 runs it three times per frame.
- The two papers use different datasets and metrics (loss without units vs. mAP), so their reported numbers can't be compared directly.

## Files

**Intro (`js/intro.js`):** the frame is shrunk to 160 px wide and split into the same 4×5 grid. Each patch gets a motion score (smoothed frame difference, on the same scale as the lab's "Motion in frame") and a sharpness score (mean absolute Laplacian). Sharpness is compared with a baseline learned while that patch is still. The intro freezes after 2 frames in a row where some patch is moving fast (above 0.6) *and* has lost at least 20% of its sharpness, or where motion is extreme (above 0.9) anywhere. A patch too plain to show a sharpness drop (blank wall, dark shirt) counts on motion alone. Motion, sharpness, the pose model and the highlight all use the frame after slow-shutter averaging. With slow shutter on, motion above 0.6 / N is enough, because motion between averaged frames reads about N× lower (measured median 0.35 → 0.11 at N = 4) and averaging always ghosts moving things. The highlight's motion cutoff for naming a hand or foot is scaled the same way. The first 1.5 s are ignored while auto-exposure settles. Each camera frame is analyzed once, using `requestVideoFrameCallback`. The live pose model runs on every frame and its skeleton is drawn on top. On the freeze, each hand and foot (wrist/ankle landmarks, or where they were last seen clearly in the past 0.7 s if the tracker just lost them) is scored by the motion in a small window around it. The highest-scoring one gets the ring and an amber forearm or shin. The label says "hand" or "foot" without a side because the image is mirrored. If no hand or foot is near the motion, the ring goes on the centre of the motion and reads "Motion blur". From the lab, **Back to intro** reruns it with the lab's camera, and the lab pauses while it's open. **Text and narration:** the six `.intro-line` paragraphs in `index.html` play in document order (left column, then right). Each fades in with its narration clip, and the next line starts 0.45 s after the clip ends. The clips in `demo/audio/` were recorded ahead of time with Kokoro, an open-source neural text-to-speech model (voice `af_heart`), using `tools/make_narration.py`. Every visitor hears the same natural voice instead of whatever their computer has installed. The clips are about 290 KB in total and are fetched once when the page loads. Without narration (no click yet, narration turned off, or the files missing) each line stays for its reading time (0.33 s per word, at least 2.4 s). On narrow or portrait screens only the current line is shown, at the bottom. The course credit sits in the upper left of the intro and at the top of the lab header, and is not narrated.

```
README.md              this file
AI_LOG.md              shared log of how the team used AI (required by the class)
AGENTS.md              instructions for AI agents, including logging to AI_LOG.md
CLAUDE.md              loads AGENTS.md, plus coding guidelines and Blur Lab project rules
demo/
  index.html           markup only, plus <link> and <script type="module">
  robotics.html        "Motion blur in real robots": an interactive simulator of five robotics cases
  css/
    style.css          all the styles
  js/
    main.js            startup: intro and Back to intro, camera/video input, step navigation, freeze on space
    intro.js           the full-screen webcam intro: live skeleton, blur detection, freeze, blurred-limb highlight, fade-in text, Skip
    pose.js            MediaPipe setup, the three Pose Landmarker instances, "Arms tracked" score
    fixA.js            analyzeMotion, buildBlurA (grid ranking, block matching, patch blur)
    fixB.js            analyzeEvents, buildBlurB (event simulation, motion per 8×8 block, warp-and-average)
    compare.js         step 4: side-by-side view and scores
    ui.js              sliders, readouts, slip counter, Table 2 chart, warnings
    util.js            shared helpers (downscaling, block matching, canvas utilities)
  audio/
    narration-1…6.mp3  the intro narration, one clip per line (generated, see below)
    narration.json     which clip says which text, plus the voice used
tools/
  make_narration.py    regenerates demo/audio/ from the lines in index.html
```

**Changing the intro wording:** edit the `.intro-line` paragraphs in `demo/index.html`, then run `uv run tools/make_narration.py` from the repo root (needs [uv](https://docs.astral.sh/uv/) and ffmpeg; the model, about 350 MB, downloads once to `~/.cache/blur-lab-tts`, and everything runs locally). Until you do, the page skips the clip for any line whose text changed and logs a warning, rather than playing the old words. Use `--voice am_michael` (or another Kokoro voice) to change the narrator, and `--samples` to render line 1 in several voices into `tools/voice-samples/` (not published) to compare. `SAY_AS` in the script fixes pronunciation; for example, "AR/VR" is read as "A-R V-R".

## Credits

Pose tracking: Google MediaPipe Tasks Vision 0.10.14 and the Pose Landmarker (lite) model, Apache-2.0, served from `demo/vendor`. Font: Archivo (SIL Open Font License), from Google Fonts, served from `demo/vendor`. Button icons: Bootstrap Icons 1.13.2 (MIT), inlined in `index.html`; license in `demo/vendor/bootstrap-icons/LICENSE`. Narration voice: [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) v1.0 (Apache-2.0), run with [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx).

Pitcher clip (`demo/sample.mp4`): "Matt Belisle of the St.Louis Cardinals 2015" by Johnmaxmena2, via Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Matt_Belisle_of_the_St.Louis_Cardinals_2015.webm), CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Trimmed to 15.0–19.5 s and re-encoded to H.264; the trimmed clip is shared under the same license.
