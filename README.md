# Blur Lab: why fast motion breaks robot vision

**Try it live:** https://cmkephart.github.io/blur-lab/demo/ (works in Chrome, Edge or Firefox; allow the camera when asked)

Blur Lab is a website that runs in your browser. You break a pose tracker by swinging your arm in front of your webcam. Then you try out two research methods for making pose models robust to motion blur, and compare them side by side.

**Course concept:** perception at the limits of the sensor. A 30 fps camera smears anything fast, and that includes a robot arm, a drone's view, or a person moving near a robot. The demo covers optical flow, human pose estimation, event cameras, and data augmentation for robustness.

## Papers

- **Fix A:** J. Bright, Y. Chen, J. Zelek. *Mitigating Motion Blur for Robust 3D Baseball Player Pose Modeling for Pitch Analysis.* MMSports '23 (ACM Multimedia workshop). https://arxiv.org/abs/2309.01010
- **Fix B:** Y. Kim, H. Cho, K.-J. Yoon. *From Sharp to Blur: Unsupervised Domain Adaptation for 2D Human Pose Estimation Under Extreme Motion Blur Using Event Cameras.* arXiv 2025. https://arxiv.org/abs/2507.22438

## How to run it

Browsers only allow webcam access on `https://` pages or on `localhost`, so double-clicking `index.html` may not turn the camera on. Do this instead:

1. Open a terminal in the `demo` folder.
2. Run `python3 -m http.server` (on Windows, `py -m http.server` also works).
3. Open http://localhost:8000 in Chrome, Edge or Firefox.
4. The first screen offers **Play the pitch** (the built-in clip), **Use my camera** (which opens the intro and only then asks for the camera) or **upload a video**. To switch later, click **Upload a video** or **Camera or video** at the top of the page.

It runs with no internet connection: the MediaPipe library, the pose model and the font are in `demo/vendor` (see its README). Everything runs in your browser. No video is uploaded anywhere. Before a live demo, rehearse once with wifi off.

**Pitcher clip:** `demo/sample.mp4` is a 4.5-second clip of a pitcher throwing at normal speed, so the arm blurs at release. The file is 29.97 fps, but the phone captured about 15 distinct frames a second during the throw, so most frames appear twice. The page handles this: every freeze waits for a new frame. **Play the pitch** plays it from the start and freezes at the release. While it's the source, **Jump to release** and **Replay pitch** sit under the video, and the Fix A tour freezes at the release. The release time (3.17 s) is the `data-release` attribute of `#sampleBtn` in `index.html`; update it if you replace the clip. The clip buttons only appear while a `sample.mp4` exists.

**Hosting:** the `demo` folder is a static site, published with GitHub Pages from the `main` branch (root). Any change pushed to `main` goes live at the link above within a minute or two.

## What to do on each step

| Step | What you do | What to notice |
|---|---|---|
| 1. Break the tracker | Wave slowly, then swing an arm as fast as you can | The skeleton goes from blue to dashed red, the readout drops to "Slipping" or "Lost you", and the slip counter goes up |
| 2. Fix A: flow patches | Press **Play the guided tour**, or press **space** mid-swing to freeze and step through 1–4 yourself (→ / ←) | The tour freezes a fast moment and explains each step aloud, with captions, using that frame's own numbers. Only the top-ranked grid patches get blurred. With 3 or more stacked filters a warning appears, matching the paper's Table 2 (shown as a chart) |
| 3. Fix B: event camera | Freeze mid-swing and lower the event threshold | Events (red brighter, blue darker) only fire on moving edges. The blur follows each region's own motion and length |
| 4. Compare | Freeze mid-swing | The original frame and both training images side by side, with how well the same pose model tracks the arms in each |

## How each method is implemented here

**Fix A (`analyzeMotion`, `buildBlurA`)**
1. Each frame is shrunk to 80×60 and compared with the previous one. This measures motion in the paper's 4×5 grid.
2. Patches are ranked by motion, and block matching gives each patch's direction.
3. The top *N* patches are smeared along that direction by averaging shifted copies. The paper's oriented kernel is normalized the same way, so brightness is preserved. "Blur filters stacked" repeats the blur.

**Fix A guided tour (`demo/js/tour.js`, script in `demo/js/tour-lines.js`)**
- **Voice:** a recorded voice (Kokoro-82M, `af_heart`; see `demo/audio/tour/README.md`), the same in every browser and offline. If a recording can't play, it falls back to the browser's voice. Captions always show, so the tour also works muted.
- **Any source:** with the pitcher clip it freezes at the release. With the camera or a video it freezes just after the motion peaks, or uses a frame you froze yourself.
- **Steps 1–4:** it walks through them while showing that frame's own numbers (patch position, score, direction, arm confidence) under each caption.
- **Figures quoted** come from the paper's Tables 2–5 (filters, patch count, patch type, results).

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

**Fix B (`analyzeEvents`, `buildBlurB`)**
1. **Simulated events:** at 160 px wide, a pixel fires an event each time its log brightness moves more than the threshold *C* away from its level at its last event. This is the standard event-camera model used by simulators such as ESIM.
2. **Motion from events:** the image is split into 8×8 blocks. Only blocks with at least 4 events are treated as moving, and block matching gives their motion. Motion is interpolated between blocks to get a value for every pixel.
3. **Blur synthesis, as in the paper:** the sharp frame is forward-warped along each pixel's motion to 2N + 1 moments (N = 5, so 11). The copies are averaged, and pixels the warp leaves empty (holes) are skipped.

**Pose model:** MediaPipe Pose Landmarker (lite). Three separate instances run, one each for the live image, the A image and the B image, because video mode tracks from frame to frame. "Arms tracked" is the lower of the two arms' average shoulder/elbow/wrist visibility.

## Simplifications (what differs from the papers)

- Neither paper's model is retrained. The page shows the **training images** each method would create, and how an off-the-shelf model reacts to them. A lower score on a training image means it is a harder example, not that the method is worse.
- Fix A uses block matching in place of the GMA optical-flow network.
- Fix B simulates events from a 30 fps webcam. A real event camera fires with microsecond timing. The paper also gets motion from a self-supervised event-based flow network rather than block matching, and adds a "blur translation" step plus a teacher–student training stage. None of those are reproduced here.
- The two papers use different datasets and metrics (loss without units vs. mAP), so their reported numbers can't be compared directly.

## Files

```
README.md        this file
demo/index.html  the whole site: HTML, CSS and JavaScript in one file
```

## Credits

Pose tracking: Google MediaPipe Tasks Vision 0.10.14 and the Pose Landmarker (lite) model, Apache-2.0, served from `demo/vendor`. Font: Archivo (SIL Open Font License), from Google Fonts, served from `demo/vendor`. Button icons: Bootstrap Icons 1.13.2 (MIT), inlined in `index.html`; license in `demo/vendor/bootstrap-icons/LICENSE`.

Pitcher clip (`demo/sample.mp4`): "Matt Belisle of the St.Louis Cardinals 2015" by Johnmaxmena2, via Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Matt_Belisle_of_the_St.Louis_Cardinals_2015.webm), CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Trimmed to 15.0–19.5 s and re-encoded to H.264; the trimmed clip is shared under the same license.
