// MediaPipe setup, the three Pose Landmarker instances, and the "Arms tracked" score.
// MediaPipe Tasks Vision 0.10.14 and the model are served from demo/vendor (see its README),
// so the demo runs with no internet connection.
import { PoseLandmarker, FilesetResolver } from "../vendor/mediapipe/vision_bundle.mjs";
import { frame } from "./util.js";

const WASM = new URL("../vendor/mediapipe/wasm", import.meta.url).href;
const MODEL = new URL("../vendor/mediapipe/pose_landmarker_lite.task", import.meta.url).href;

// state: "idle" | "loading" | "ready" | "failed". live / a / b hold the latest landmarks per stream.
export const pose = { state: "idle", live: null, a: null, b: null };

// Streams: live = the camera image, a = Fix A's training image, b = Fix B's training image.
//
// PER_FRAME = true: every image is judged on its own (MediaPipe IMAGE mode). This is what lets
// blur show up in the confidence numbers. In VIDEO mode the model tracks from the previous frame
// and smooths its outputs over time. Measured on a blurred forearm (64 px smear), wrist confidence
// fell 0.93 → 0.60 per frame, but stayed at 0.89 on the first blurred frame in VIDEO mode and only
// dropped after ~10 blurred frames in a row, longer than a swing lasts. Set false to compare.
export const PER_FRAME = true;
const models = { live: null, a: null, b: null };   // in IMAGE mode one model serves all three

export async function loadPose(onState = () => {}) {
  if (pose.state !== "idle") return;
  pose.state = "loading"; onState("loading");
  try {
    const vision = await FilesetResolver.forVisionTasks(WASM);
    const make = delegate => PoseLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: PER_FRAME ? "IMAGE" : "VIDEO", numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5
    });
    const makeAll = async d => {
      if (PER_FRAME) { models.live = models.a = models.b = await make(d); return; }
      models.live = await make(d); models.a = await make(d); models.b = await make(d);
    };
    try { await makeAll("GPU"); } catch { await makeAll("CPU"); }
    pose.state = "ready"; onState("ready");
  } catch (err) {
    console.error(err); pose.state = "failed"; onState("failed");
  }
}

let lastTs = 0;
const nextTs = () => { const t = performance.now(); lastTs = t <= lastTs ? lastTs + 1 : t; return lastTs; };

// Run the named model ("live", "a" or "b") on an image; stores and returns its landmarks.
export function detect(which, source) {
  const model = models[which];
  let lm = null;
  if (model) {
    try { lm = (PER_FRAME ? model.detect(source) : model.detectForVideo(source, nextTs())).landmarks?.[0] || null; }
    catch (e) { console.warn(e); }
  }
  return (pose[which] = lm);
}

// ---------- arm scores ----------
export const LEFT = [11, 13, 15], RIGHT = [12, 14, 16];   // shoulder, elbow, wrist
export const vis = (lm, ids) => ids.reduce((s, i) => s + (lm[i]?.visibility ?? 0), 0) / ids.length;
// "Arms tracked": the weaker arm's average shoulder/elbow/wrist visibility.
export const armScore = lm => lm ? Math.min(vis(lm, LEFT), vis(lm, RIGHT)) : 0;

// ---------- skeleton overlay ----------
const CONN = [[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28],[15,19],[16,20]];
// W, H: the size of the image the landmarks were detected on (defaults to the lab frame).
export function drawSkeleton(ctx, lm, W = frame.W, H = frame.H) {
  if (!lm) return;
  ctx.lineCap = "round";
  for (const [a, b] of CONN) {
    const p = lm[a], q = lm[b]; const v = Math.min(p.visibility ?? 1, q.visibility ?? 1);
    if (v < 0.2) continue;
    const low = v < 0.55;
    ctx.setLineDash(low ? [6, 6] : []);
    ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(p.x * W, p.y * H); ctx.lineTo(q.x * W, q.y * H); ctx.stroke();
    ctx.strokeStyle = low ? "#FF4D4F" : "#2C5CFF"; ctx.lineWidth = 4; ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const i of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    const p = lm[i]; if ((p.visibility ?? 1) < 0.2) continue;
    ctx.fillStyle = (p.visibility ?? 1) < 0.55 ? "#FF4D4F" : "#2C5CFF";
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x * W, p.y * H, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}
