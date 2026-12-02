// Startup: the intro, camera/video input, the main loop, step navigation, and freeze on space.
import { $, $$, frame, setFrameSize, drawMirrored, shutter, FrameAverager } from "./util.js";
import { pose, loadPose, detect, drawSkeleton } from "./pose.js";
import { analyzeMotion, motionLevel, frameMoved, resizeA, renderFlow } from "./fixA.js";
import { analyzeEvents, eventStats, resizeB, renderEvent } from "./fixB.js";
import { renderCompare } from "./compare.js";
import { controls, initUI, initShutterUI, syncShutterUI, updateTracking, showPoseState, showEventStats, initWalkA, stepWalkA, initWalkB, stepWalkB } from "./ui.js";
import { runIntro } from "./intro.js";
import { initTours, stopTour, narrateStep } from "./tour.js";
import { renderConceptsA, initConceptsA } from "./conceptsA.js";
import { renderConceptsB, initConceptsB, trackPose } from "./conceptsB.js";
import { findFastest } from "./scan.js";

const video = document.createElement("video");
video.muted = true; video.playsInline = true; video.loop = true;

const views = [1, 2, 3, 4].map(i => $("#v" + i).getContext("2d"));

let mirror = false, ready = false, frozen = false, view = "break", dirty = true;
let stream = null, objectUrl = null, lastVideoTime = -1;
let introOpen = false, sourceGen = 0;   // sourceGen counts source changes
let pitch = false, stopAt = null;       // pitcher clip playing; time (s) to freeze at, if any
let fastest = null, scanning = null;    // an uploaded video's fastest moment (scan.js), and the scan while it runs
const averager = new FrameAverager();

// ---------- sizing ----------
function setSize(vw, vh) {
  const { W, H } = setFrameSize(vw, vh);
  for (const ctx of views) { ctx.canvas.width = W; ctx.canvas.height = H; }
  resizeA(W, H); resizeB(W, H);
}

// ---------- pose model ----------
function startPose() {
  loadPose(state => { showPoseState(state, ready); dirty = true; });
}

// ---------- sources ----------
function stopSource() {
  sourceGen++;
  if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = null; }
  video.pause(); video.removeAttribute("src"); video.srcObject = null; ready = false;
  pitch = false; stopAt = null; fastest = null; scanning = null; $("#clipTools").hidden = true;
}
async function useStream(s) {
  stopSource(); stream = s; video.srcObject = s; mirror = true;
  await video.play(); onSourceReady("Live camera");
}
async function startCamera() {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" }, audio: false });
    await useStream(s);
  } catch (err) {
    showStartError(err && err.name === "NotAllowedError"
      ? "Camera access was blocked. Allow it in your browser’s address bar, or use a video file instead."
      : "No camera was found or it’s in use by another app. Try a video file instead.");
  }
}
async function startUrl(url, label, isObjectUrl) {
  stopSource(); if (isObjectUrl) objectUrl = url; video.src = url; mirror = false;
  try { await video.play(); onSourceReady(label); }
  catch { showStartError("That video couldn’t be played. Try an MP4 or WebM file."); }
}
function onSourceReady(label) {
  setSize(video.videoWidth, video.videoHeight);
  $("#startCard").hidden = true; $("#canvases").hidden = false;
  $("#srcInfo").textContent = label; $("#switchSrc").hidden = false; $("#startErr").hidden = true;
  averager.reset(); watchFrames();
  ready = true; lastVideoTime = -1; setFrozen(false); startPose();
}
function showStartError(msg) { const e = $("#startErr"); e.textContent = msg; e.hidden = false; }

// ---------- pitcher clip: replay, and jump to the release ----------
// The sample button's data-release is the time (s) in sample.mp4 where the arm blurs at release.
// The clip repeats most frames during the throw (shot at about 15 fps, stored at 29.97), so a
// freeze waits for a new frame: a repeat would show no motion at all in Fix A's step 1.
const LEAD_S = 0.5;         // play into the release from this far back, so the tracker is mid-track
const releaseAt = () => +$("#sampleBtn").dataset.release;
function playTo(from, to) { stopAt = to; video.currentTime = Math.max(0, from); setFrozen(false); }
const replayPitch = () => { stopAt = null; video.currentTime = 0; setFrozen(false); };
const jumpToRelease = () => playTo(releaseAt() - LEAD_S, releaseAt());
// toRelease: play from the start and stop at the release (the landing's "Play the pitch").
async function startPitch(toRelease) {
  await startUrl("sample.mp4", "Pitcher clip", false);
  if (!ready) return;
  pitch = true; updateClipTools();
  if (toRelease) playTo(0, releaseAt());
}
// ---------- uploaded video: freeze on its fastest moment ----------
// scan.js reads the whole file in the background; "Jump to fastest moment" and the Fix A tour then
// play into that moment and freeze on it, as they do at the pitcher clip's release.
const jumpToFastest = () => { if (fastest) playTo(fastest.stop - LEAD_S, fastest.stop); };
function scanFastest(url) {
  const gen = sourceGen, stale = () => gen !== sourceGen;
  scanning = findFastest(url, p => { if (!stale()) updateClipTools(p); }, stale).catch(() => null)
    .then(r => { if (stale()) return null; fastest = r; scanning = null; updateClipTools(); return r; });
  updateClipTools(0);
}
// The buttons under the video: the pitcher clip jumps to its known release; an uploaded video to
// the fastest moment, once the scan has found it (the button shows the scan's progress until then).
function updateClipTools(progress) {
  const b = $("#releaseBtn");
  b.hidden = !pitch && !fastest && !scanning;   // the scan failed: nothing to jump to
  b.disabled = !pitch && !fastest;
  b.querySelector(".lbl").textContent = pitch ? "Jump to release" : fastest ? "Jump to fastest moment" : `Finding the fastest moment… ${Math.round((progress || 0) * 100)}%`;
  $("#replayBtn .lbl").textContent = pitch ? "Replay pitch" : "Replay video";
  $("#clipTools").hidden = false;
}
function checkStop() {
  const t = hasFrameCb ? frameTime : video.currentTime;   // the shown frame's own time: the clock can lag it slightly
  if (stopAt !== null && t >= stopAt && (frameMoved() || t >= stopAt + 0.25)) { stopAt = null; setFrozen(true); }
}

// ---------- main loop ----------
// The raw camera frame is only used to build frame.canvas (in slow shutter mode, the average of
// the last few raw frames). Everything after that (motion analysis, events, the pose model,
// the views and both blur tools) reads frame.canvas, i.e. the frame AFTER the blur.
function capture() {
  drawMirrored(frame.rawCtx, video, frame.W, frame.H, mirror);
  averager.push(frame.rawCtx, frame.W, frame.H);
  composeFrame();
  analyzeMotion(frame.canvas);
  analyzeEvents(frame.canvas, controls.evThr);
  detect("live", frame.canvas);
  trackPose(pose.live);
  updateTracking(motionLevel());
  dirty = true;
}
function composeFrame() {
  if (shutter.on) averager.render(frame.ctx, frame.W, frame.H, shutter.n);
  else frame.ctx.drawImage(frame.raw, 0, 0);
}
// Toggling the shutter while frozen recomputes the frozen image from the stored frames.
function onShutterChange() {
  if (ready && frozen) { composeFrame(); detect("live", frame.canvas); }
  dirty = true;
}

// Capture once per new video frame. On a live stream, currentTime advances with the clock
// rather than per frame, so on a 60 Hz screen a plain rAF check would capture each 30 fps
// frame twice (zero motion every other time, and "average 4 frames" would really be 2).
let newFrame = false, frameCbId = 0, frameTime = 0;   // frameTime: the newest frame's timestamp in the video (s)
const hasFrameCb = "requestVideoFrameCallback" in HTMLVideoElement.prototype;
function watchFrames() {
  if (!hasFrameCb) return;
  if (frameCbId) video.cancelVideoFrameCallback(frameCbId);
  const arm = () => { frameCbId = video.requestVideoFrameCallback((now, meta) => { newFrame = true; frameTime = meta.mediaTime; arm(); }); };
  arm();
}
// Heavy work (blur synthesis, pose on blurred images) only reruns when the frame or a setting changes.
function render() {
  const [c1, c2] = views;
  if (view === "break") { c1.drawImage(frame.canvas, 0, 0); drawSkeleton(c1, pose.live); }
  else if (view === "flow") { renderFlow(c1, c2, controls); renderConceptsA(controls, frozen); }
  else if (view === "event") { renderEvent(c1, c2, controls); showEventStats(eventStats()); renderConceptsB(controls, frozen); }
  else renderCompare(views, controls);
}
let frames = 0, fpsT = performance.now();
function loop() {
  requestAnimationFrame(loop);
  if (!ready || introOpen) return;        // the intro has the screen (and the pose model)
  const fresh = hasFrameCb ? newFrame : video.currentTime !== lastVideoTime;
  if (!frozen && video.readyState >= 2 && fresh) {
    newFrame = false; lastVideoTime = video.currentTime; capture(); frames++; checkStop();
  }
  if (dirty) { dirty = false; render(); }
  const now = performance.now();
  if (now - fpsT > 1000) { $("#fps").textContent = frozen ? "" : `${frames} fps`; frames = 0; fpsT = now; }
}

// ---------- step navigation ----------
const LAYOUT = {
  break:   { figs: [1], caps: ["What the robot sees, with its pose estimate in blue"] },
  flow:    { figs: [1, 2], tag: "A" },   // captions come from CAPS_A, one pair per walk-through step
  event:   { figs: [1, 2], tag: "B" },   // captions come from CAPS_B, one pair per walk-through step
  compare: { figs: [1, 2, 3, 4], caps: ["Original frame", "Simulated events", "<b>Fix A</b> training image", "<b>Fix B</b> training image"] }
};
const CAPS_A = [
  ["What changed since the last frame: amber means movement", "The training image, untouched so far"],
  ["Motion score (0–100) for each of the 20 patches, top ones ranked", "The training image, still untouched"],
  ["The top patches, with arrows showing which way they moved", "<b>Fix A</b> training image: the top patches smeared along their motion"],
  ["Motion per patch: brighter means more movement", "<b>Fix A</b> training image: only the top patches are blurred"],
];
const CAPS_B = [
  ["Simulated event camera: red got brighter, blue got darker", "The sharp frame, untouched so far"],
  ["Events, with yellow arrows showing how each region moved", "The sharp frame, still untouched"],
  ["Events and motion arrows", "<b>Fix B</b> training image: every moving region smeared along its own motion"],
  ["", "<b>Fix B</b> training image: the joint labels from the sharp frame still fit"],
];
function setView(v) {
  view = v; dirty = true;
  $$(".steps button").forEach(b => { b.setAttribute("aria-selected", String(b.dataset.view === v)); b.tabIndex = b.dataset.view === v ? 0 : -1; });
  $$("[data-panel]").forEach(p => { p.hidden = p.dataset.panel !== v; });
  // Step 4 of either walk-through: its card replaces image 1
  const L = LAYOUT[v], train = v === "flow" && controls.stepA === 4, trainB = v === "event" && controls.stepB === 4;
  [1, 2, 3, 4].forEach(i => { $("#fig" + i).hidden = !L.figs.includes(i) || ((train || trainB) && i === 1); });
  $("#trainCard").hidden = !train; $("#trainCardB").hidden = !trainB;
  $("#conceptsA").hidden = $("#walkBar").hidden = v !== "flow";
  $("#conceptsB").hidden = $("#walkBarB").hidden = v !== "event";
  (v === "flow" ? CAPS_A[controls.stepA - 1] : v === "event" ? CAPS_B[controls.stepB - 1] : L.caps).forEach((c, k) => { $("#cap" + L.figs[k]).innerHTML = c; });
  const tag = $("#tag2"); tag.hidden = !L.tag; if (L.tag) { tag.textContent = L.tag; tag.className = "tag " + L.tag.toLowerCase(); }
  $("#canvases").classList.toggle("two", L.figs.length > 1);
}

// ---------- freeze ----------
function setFrozen(f) {
  frozen = f; $("#frozenBadge").hidden = !f; dirty = true;
  $$(".freeze").forEach(b => {
    b.setAttribute("aria-pressed", String(f));
    b.querySelector(".lbl").textContent = f ? "Resume" : "Freeze";
    b.querySelector("use").setAttribute("href", f ? "#i-play" : "#i-pause");
  });
  if (f) video.pause(); else if (ready) video.play().catch(() => {});
}

// ---------- wiring ----------
$$(".steps button").forEach(b => b.addEventListener("click", () => setView(b.dataset.view)));
$("#camBtn").addEventListener("click", startCamera);
$("#fileIn").addEventListener("change", e => {
  const f = e.target.files[0];
  if (f) { const url = URL.createObjectURL(f); closeLanding(); startUrl(url, "Video: " + f.name, true).then(() => { if (ready) scanFastest(url); }); }
  e.target.value = "";
});
// "Use a video file" (start card), "Upload a video" (header) and "upload a video" (landing) all open the file picker.
$$("#fileLabel, #uploadBtn, #landingUpload").forEach(l => l.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#fileIn").click(); } }));
$("#sampleBtn").addEventListener("click", () => startPitch(false));
$("#replayBtn").addEventListener("click", replayPitch);
$("#releaseBtn").addEventListener("click", () => (pitch ? jumpToRelease() : jumpToFastest()));
// Back to the start card (camera, video file or pitcher clip): from the panel's "Change source"
// link, or the header's always-visible "Camera or video" button.
const chooseSource = () => { stopSource(); $("#canvases").hidden = true; $("#startCard").hidden = false; $("#switchSrc").hidden = true; $("#srcInfo").textContent = "No source yet"; };
$("#switchSrc").addEventListener("click", chooseSource);
$("#sourceBtn").addEventListener("click", chooseSource);
$$(".freeze").forEach(b => b.addEventListener("click", () => setFrozen(!frozen)));
document.addEventListener("keydown", e => {
  if (e.code === "Space" && ready && !introOpen && !["INPUT", "SELECT", "BUTTON", "LABEL"].includes(document.activeElement.tagName)) { e.preventDefault(); setFrozen(!frozen); }
  // Step tabs (W3C tabs pattern): with a tab focused, ← → move between tabs, Home and End jump to the ends.
  const tabs = [...$$(".steps [role=tab]")], onTab = tabs.indexOf(document.activeElement);
  if (onTab >= 0 && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
    e.preventDefault(); stopTour();
    const n = tabs.length, i = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : (onTab + (e.key === "ArrowRight" ? 1 : n - 1)) % n;
    tabs[i].focus(); setView(tabs[i].dataset.view); return;
  }
  // Fix A walk-through: arrow keys anywhere else, or a presentation clicker (Page Up / Page Down)
  const step = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
  if (step && view === "flow" && !introOpen && !["INPUT", "SELECT"].includes(document.activeElement.tagName)) { e.preventDefault(); stopTour(); stepWalkA(step); narrateStep("a"); }
  if (step && view === "event" && !introOpen && !["INPUT", "SELECT"].includes(document.activeElement.tagName)) { e.preventDefault(); stopTour(); stepWalkB(step); narrateStep("b"); }
});
initUI(() => { dirty = true; });
initWalkA(() => setView(view));
initWalkB(() => setView(view));
initConceptsA(() => { dirty = true; });
initConceptsB(() => { dirty = true; });
initTours({ isReady: () => ready, isLive: () => !!stream, isFrozen: () => frozen, setFrozen, videoTime: () => video.currentTime,
  isPitch: () => pitch, playPitchToRelease: () => playTo(0, releaseAt()),
  fastest: () => fastest, scanning: () => scanning, playToFastest: jumpToFastest });
initShutterUI(onShutterChange);
$("#introBtn").addEventListener("click", showIntro);

// Offer the pitcher clip (start card and landing) only if a sample.mp4 sits next to this page
fetch("sample.mp4", { method: "HEAD" }).then(r => r.ok).catch(() => false)
  .then(ok => { $("#sampleBtn").hidden = !ok; $("#playPitchBtn").hidden = !ok; $("#landingVideo").hidden = !ok; $("#landingPause").hidden = !ok; });
setView("break");
requestAnimationFrame(loop);

// ---------- intro, then hand its camera to the lab ----------
// Runs at startup and again from "Back to intro". The intro reuses the lab's live camera if
// there is one; otherwise it asks for the camera, and the lab switches to that camera after.
async function showIntro() {
  if (introOpen) return;
  introOpen = true;
  const { stream: pending } = await runIntro(stream);
  introOpen = false; dirty = true;
  syncShutterUI();                                                 // the intro may have changed it
  const gen = sourceGen;
  const s = await pending;
  if (!s || s === stream) return;                                  // no camera, or the lab already has it
  if (sourceGen !== gen) { s.getTracks().forEach(t => t.stop()); return; }   // another source was picked meanwhile
  useStream(s).catch(() => showStartError("The camera stopped. Click Turn on camera to try again."));
}
// ---------- landing: the pitch first, the camera only on request ----------
// The first screen loops the pitcher clip and offers "Play the pitch" or "Use my camera". Nothing
// asks for the camera until "Use my camera", which opens the intro (and its camera request).
let landingOpen = false;
function openLanding() {
  const l = $("#landing"), v = $("#landingVideo");
  landingOpen = true; $("#intro").hidden = true; l.hidden = false;
  [...document.body.children].forEach(el => { if (el !== l && el.tagName !== "SCRIPT") el.inert = true; });
  document.documentElement.classList.add("intro-open");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { v.currentTime = releaseAt(); setLandingVideo(false); }   // a still of the release
  else setLandingVideo(true);
  $("#playPitchBtn").focus();
}
// WCAG 2.2.2: the looping video can be paused; the button's label says what it will do
function setLandingVideo(play) {
  const v = $("#landingVideo"); if (play) v.play().catch(() => {}); else v.pause();
  $("#landingPause .lbl").textContent = play ? "Pause video" : "Play video";
  $("#landingPause use").setAttribute("href", play ? "#i-pause" : "#i-play");
}
$("#landingPause").addEventListener("click", () => setLandingVideo($("#landingVideo").paused));
function closeLanding() {
  if (!landingOpen) return;
  landingOpen = false;
  const l = $("#landing"); l.classList.add("leaving"); $("#landingVideo").pause();
  [...document.body.children].forEach(el => { el.inert = false; });
  document.documentElement.classList.remove("intro-open");
  setTimeout(() => { l.hidden = true; }, 400);
}
$("#playPitchBtn").addEventListener("click", () => { closeLanding(); setView("break"); startPitch(true); });
$("#useCamBtn").addEventListener("click", () => { closeLanding(); showIntro(); });

startPose();   // download the model while the landing shows (the intro draws the skeleton too)
openLanding();
