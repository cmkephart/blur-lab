// Find an uploaded video's fastest moment, so Fix A's explanation freezes there rather than on the
// first fast-ish moment that happens to play. The file is decoded once in the background by a second,
// hidden <video>, frame by frame, and each frame is compared with the last different one the way
// Fix A measures motion: at 80×60, the busiest of the paper's 4×5 patches.
// The rules (README, "Where the page freezes"):
//  - a repeated frame (footage shot at 15 fps and stored at 30) is skipped, not counted as stillness;
//  - a frame where the whole picture changes at once (a cut, a flash, a fast pan) is skipped, because
//    Fix A is about one part of the picture moving fast;
//  - of the rest, the frame with the most motion wins (the earlier one on a tie).
import { makeCanvas, readableCtx, toGray } from "./util.js";
import { GRID } from "./fixA.js";

const STEP = 1 / 30;       // seconds between samples: one frame of a 30 fps video
const MAX_SAMPLES = 600;   // past 20 s, sample more sparsely, then look frame by frame around the best
const SAME = 0.004;        // busiest patch changed less than this: a repeated frame
const CUT = 0.06;          // the median patch changed more than this: the whole picture changed

// Seek, and wait until the frame is really there: "seeked" alone can come before the new frame is
// decoded, which would hand back the previous frame. requestVideoFrameCallback fires once it's shown,
// with the frame's own timestamp (mediaTime), which is where playback must stop to land on it.
// Resolves that timestamp, or null without it.
const seek = (v, t) => new Promise(ok => {
  let n = "requestVideoFrameCallback" in v ? 2 : 1, timer = 0, frameT = null;
  const done = () => { if (--n === 0) { clearTimeout(timer); ok(frameT); } };
  v.addEventListener("seeked", () => { done(); if (n) timer = setTimeout(() => { n = 1; done(); }, 250); }, { once: true });
  if (n === 2) v.requestVideoFrameCallback((now, meta) => { frameT = meta.mediaTime; done(); });
  v.currentTime = t;
});

// The most motion between consecutive new frames sampled every `step` s from `from` to `to`.
async function busiest(v, from, to, step, onProgress, cancelled) {
  const { COLS, ROWS, SW, SH } = GRID, PW = SW / COLS, PH = SH / ROWS;
  const ctx = readableCtx(makeCanvas(SW, SH)), e = new Float32Array(COLS * ROWS);
  ctx.imageSmoothingQuality = "high";        // average whole areas when shrinking, as the eye would; the default skips pixels
  const n = Math.floor((to - from) / step);
  let prev = null, prevT = 0, best = null;   // prevT: the timestamp of the frame `prev` came from
  for (let k = 0; k < n && !cancelled(); k++) {
    const t = from + (k + 0.5) * step;       // mid-frame (at 30 fps), so a seek can't land on a frame boundary
    const frameT = await seek(v, t) ?? t - STEP / 2;
    ctx.drawImage(v, 0, 0, SW, SH);
    const g = toGray(ctx.getImageData(0, 0, SW, SH).data, SW * SH);
    if (k % 15 === 0) onProgress(k / n);
    if (prev) {
      for (let p = 0; p < e.length; p++) {
        const x0 = (p % COLS) * PW, y0 = Math.floor(p / COLS) * PH; let diff = 0;
        for (let y = y0; y < y0 + PH; y++) for (let x = x0; x < x0 + PW; x++) diff += Math.abs(g[y * SW + x] - prev[y * SW + x]);
        e[p] = diff / (PW * PH * 255);
      }
      const sorted = [...e].sort((a, b) => a - b), top = sorted[sorted.length - 1];
      if (top < SAME) continue;              // repeated frame: keep comparing with the last new one
      if (sorted[sorted.length >> 1] <= CUT && (!best || top > best.e)) best = { e: top, t, frameT, prevT };
    }
    prev = g; prevT = frameT;
  }
  return best;
}

// Resolves { t, stop, level, duration }: the fastest frame's timestamp, the time to stop playback at to
// land on it, its 0–1 motion level (same scale as "Motion in frame") and the video's length.
// Resolves null if the video can't be scanned (no length, e.g. some recorded WebM) or `cancelled()`.
export async function findFastest(url, onProgress = () => {}, cancelled = () => false) {
  const v = document.createElement("video"); v.muted = true; v.preload = "auto"; v.src = url;
  await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; });
  const duration = v.duration;
  if (!isFinite(duration) || duration <= 0) return null;
  const dt = Math.max(STEP, duration / MAX_SAMPLES);
  let best = await busiest(v, 0, duration, dt, onProgress, cancelled);
  // Sampled sparsely: the motion happened somewhere between two samples, so look at every frame in
  // between. Start from a frame's own timestamp, so the samples fall mid-frame and none is skipped.
  if (best && dt > STEP * 1.01) best = await busiest(v, Math.max(0, best.prevT - STEP), Math.min(duration, best.t + STEP), STEP, () => {}, cancelled) || best;
  v.removeAttribute("src"); v.load();
  if (cancelled() || !best) return null;
  return { t: best.frameT, stop: best.frameT - 0.01, level: Math.min(1, best.e * 6), duration };
}
