// Startup: the intro, camera/video input, the main loop, step navigation, and freeze on space.
import { $, $$, frame, setFrameSize, drawMirrored, shutter, FrameAverager } from "./util.js";
import { pose, loadPose, detect, drawSkeleton } from "./pose.js";
import { analyzeMotion, motionLevel, resizeA, renderFlow } from "./fixA.js";
import { analyzeEvents, eventStats, resizeB, renderEvent } from "./fixB.js";
import { renderCompare } from "./compare.js";
import { controls, initUI, initShutterUI, syncShutterUI, updateTracking, showPoseState, showEventStats, initWalkA, stepWalkA } from "./ui.js";
import { runIntro } from "./intro.js";
import { initTourA, stopTour } from "./tour.js";

const video = document.createElement("video");
video.muted = true; video.playsInline = true; video.loop = true;

const views = [1, 2, 3, 4].map(i => $("#v" + i).getContext("2d"));

let mirror = false, ready = false, frozen = false, view = "break", dirty = true;
let stream = null, objectUrl = null, lastVideoTime = -1;
let introOpen = false, sourceGen = 0;   // sourceGen counts source changes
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

// ---------- main loop ----------
// Motion analysis reads the raw frame; everything else reads frame.canvas, which in
// slow shutter mode is the average of the last few raw frames.
function capture() {
  drawMirrored(frame.rawCtx, video, frame.W, frame.H, mirror);
  averager.push(frame.rawCtx, frame.W, frame.H);
  composeFrame();
  analyzeMotion(frame.raw);
  analyzeEvents(frame.raw, controls.evThr);
  detect("live", frame.canvas);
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
let newFrame = false, frameCbId = 0;
const hasFrameCb = "requestVideoFrameCallback" in HTMLVideoElement.prototype;
function watchFrames() {
  if (!hasFrameCb) return;
  if (frameCbId) video.cancelVideoFrameCallback(frameCbId);
  const arm = () => { frameCbId = video.requestVideoFrameCallback(() => { newFrame = true; arm(); }); };
  arm();
}
// Heavy work (blur synthesis, pose on blurred images) only reruns when the frame or a setting changes.
function render() {
  const [c1, c2] = views;
  if (view === "break") { c1.drawImage(frame.canvas, 0, 0); drawSkeleton(c1, pose.live); }
  else if (view === "flow") renderFlow(c1, c2, controls);
  else if (view === "event") { renderEvent(c1, c2, controls); showEventStats(eventStats()); }
  else renderCompare(views, controls);
}
let frames = 0, fpsT = performance.now();
function loop() {
  requestAnimationFrame(loop);
  if (!ready || introOpen) return;        // the intro has the screen (and the pose model)
  const fresh = hasFrameCb ? newFrame : video.currentTime !== lastVideoTime;
  if (!frozen && video.readyState >= 2 && fresh) {
    newFrame = false; lastVideoTime = video.currentTime; capture(); frames++;
  }
  if (dirty) { dirty = false; render(); }
  const now = performance.now();
  if (now - fpsT > 1000) { $("#fps").textContent = frozen ? "" : `${frames} fps`; frames = 0; fpsT = now; }
}

// ---------- step navigation ----------
const LAYOUT = {
  break:   { figs: [1], caps: ["What the robot sees, with its pose estimate in blue"] },
  flow:    { figs: [1, 2], tag: "A" },   // captions come from CAPS_A, one pair per walk-through step
  event:   { figs: [1, 2], tag: "B", caps: ["Simulated event camera: red got brighter, blue got darker, yellow arrows show motion", "<b>Fix B</b> training image: every moving region is smeared along its own motion"] },
  compare: { figs: [1, 2, 3, 4], caps: ["Original frame", "Simulated events", "<b>Fix A</b> training image", "<b>Fix B</b> training image"] }
};
const CAPS_A = [
  ["What changed since the last frame: amber means movement", "The training image, untouched so far"],
  ["Motion score (0–100) for each of the 20 patches, top ones ranked", "The training image, still untouched"],
  ["The top patches, with arrows showing which way they moved", "<b>Fix A</b> training image: the top patches smeared along their motion"],
  ["Motion per patch: brighter means more movement", "<b>Fix A</b> training image: only the top patches are blurred"],
];
function setView(v) {
  view = v; dirty = true;
  $$(".steps button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.view === v)));
  $$("[data-panel]").forEach(p => { p.hidden = p.dataset.panel !== v; });
  const L = LAYOUT[v];
  [1, 2, 3, 4].forEach(i => { $("#fig" + i).hidden = !L.figs.includes(i); });
  (v === "flow" ? CAPS_A[controls.stepA - 1] : L.caps).forEach((c, k) => { $("#cap" + L.figs[k]).innerHTML = c; });
  const tag = $("#tag2"); tag.hidden = !L.tag; if (L.tag) { tag.textContent = L.tag; tag.className = "tag " + L.tag.toLowerCase(); }
  $("#canvases").classList.toggle("two", L.figs.length > 1);
}

// ---------- freeze ----------
function setFrozen(f) {
  frozen = f; $("#frozenBadge").hidden = !f; dirty = true;
  $$(".freeze").forEach(b => { b.setAttribute("aria-pressed", String(f)); b.textContent = f ? "Resume (space)" : "Freeze frame (space)"; });
  if (f) video.pause(); else if (ready) video.play().catch(() => {});
}

// ---------- wiring ----------
$$(".steps button").forEach(b => b.addEventListener("click", () => setView(b.dataset.view)));
$("#camBtn").addEventListener("click", startCamera);
$("#fileIn").addEventListener("change", e => { const f = e.target.files[0]; if (f) startUrl(URL.createObjectURL(f), "Video: " + f.name, true); e.target.value = ""; });
// "Use a video file" on the start card and "Upload a video" in the header both open the file picker.
$$("#fileLabel, #uploadBtn").forEach(l => l.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#fileIn").click(); } }));
$("#sampleBtn").addEventListener("click", () => startUrl("sample.mp4", "Pitcher clip", false));
// Back to the start card (camera, video file or pitcher clip): from the panel's "Change source"
// link, or the header's always-visible "Camera or video" button.
const chooseSource = () => { stopSource(); $("#canvases").hidden = true; $("#startCard").hidden = false; $("#switchSrc").hidden = true; $("#srcInfo").textContent = "No source yet"; };
$("#switchSrc").addEventListener("click", chooseSource);
$("#sourceBtn").addEventListener("click", chooseSource);
$$(".freeze").forEach(b => b.addEventListener("click", () => setFrozen(!frozen)));
document.addEventListener("keydown", e => {
  if (e.code === "Space" && ready && !introOpen && !["INPUT", "SELECT", "BUTTON", "LABEL"].includes(document.activeElement.tagName)) { e.preventDefault(); setFrozen(!frozen); }
  // Fix A walk-through: arrow keys, or a presentation clicker (which sends Page Up / Page Down)
  const step = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
  if (step && view === "flow" && !introOpen && !["INPUT", "SELECT"].includes(document.activeElement.tagName)) { e.preventDefault(); stopTour(); stepWalkA(step); }
});
initUI(() => { dirty = true; });
initWalkA(() => setView(view));
initTourA({ isReady: () => ready, isLive: () => !!stream, isFrozen: () => frozen, setFrozen, videoTime: () => video.currentTime });
initShutterUI(onShutterChange);
$("#introBtn").addEventListener("click", showIntro);

// Show "Try the sample clip" only if a sample.mp4 sits next to this page
fetch("sample.mp4", { method: "HEAD" }).then(r => { if (r.ok) $("#sampleBtn").hidden = false; }).catch(() => {});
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
startPose();   // download the model while the intro plays (the intro draws the skeleton too)
showIntro();
