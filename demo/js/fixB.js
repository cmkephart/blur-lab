// Fix B (Kim, Cho & Yoon, 2025): an event camera says how things moved, then the sharp
// frame is warped along that motion and averaged. analyzeEvents simulates the events and
// finds motion per 8×8 block; buildBlurB does the warp-and-average.
import { $, makeCanvas, readableCtx, downscaleGray, blockMatch, frame } from "./util.js";
import { pose, detect, drawSkeleton, armScore } from "./pose.js";

const EW = 160;          // event sensor width (height follows the video's aspect ratio)
const CELL = 8;          // motion is estimated per 8×8 block of event pixels
const ESEARCH = 6;       // block-matching search radius, in event pixels
const MIN_EVENTS = 4;    // a block needs this many events to count as moving

const evIn = makeCanvas(), eictx = readableCtx(evIn);
const evView = makeCanvas(), evctx = evView.getContext("2d");
const outB = makeCanvas(), bctx = outB.getContext("2d");

let EH = 120, ECOLS = 20, EROWS = 15;
let recent = [], evRate = 0;   // [time, events] for each frame in the last second, and their sum
let refLog = null, prevE = null, evFrame = null, evDisp = null, cellFx = null, cellFy = null, evTotal = 0, evMoving = 0;
let accR, accG, accB, cnt;   // blur accumulation buffers

export function resizeB(W, H) {
  outB.width = W; outB.height = H;
  EH = Math.max(CELL, Math.round(EW * H / W));
  evIn.width = evView.width = EW; evIn.height = evView.height = EH;
  ECOLS = Math.floor(EW / CELL); EROWS = Math.floor(EH / CELL);
  refLog = null; prevE = null; recent = []; evRate = 0;
  evFrame = new Int8Array(EW * EH); evDisp = new Float32Array(EW * EH);
  cellFx = new Float32Array(ECOLS * EROWS); cellFy = new Float32Array(ECOLS * EROWS);
  const n = W * H; accR = new Float32Array(n); accG = new Float32Array(n); accB = new Float32Array(n); cnt = new Float32Array(n);
}

// rate: events fired in the frames of the last second (it holds still while the frame is frozen)
// This frame's events (count per event pixel, sign = polarity) and motion per 8×8 block, for conceptsB.js.
export const eventMaps = () => ({ EW, EH, CELL, ECOLS, EROWS, events: evFrame, fx: cellFx, fy: cellFy });
export const eventStats = () => ({ events: evTotal, rate: evRate, moving: evMoving, cells: ECOLS * EROWS });

// ---------- simulated events + motion where events fired ----------
// An event fires when a pixel's log brightness moves more than the threshold C away
// from the level at its last event (the model used by event simulators such as ESIM).
export function analyzeEvents(src, C) {
  const n = EW * EH, g = downscaleGray(eictx, src, EW, EH), L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = Math.log(g[i] + 1);
  evTotal = 0;
  if (!refLog) { refLog = L; prevE = g; evFrame.fill(0); cellFx.fill(0); cellFy.fill(0); evMoving = 0; return; }
  for (let i = 0; i < n; i++) {
    const k = Math.trunc((L[i] - refLog[i]) / C);   // number of events (sign = polarity)
    if (k) { refLog[i] += k * C; evTotal += Math.abs(k); }
    evFrame[i] = Math.max(-127, Math.min(127, k));
    evDisp[i] = 0.45 * evDisp[i] + k;
  }
  const now = performance.now();
  recent.push([now, evTotal]);
  while (recent[0][0] < now - 1000) recent.shift();
  evRate = recent.reduce((sum, [, n]) => sum + n, 0);
  // motion per 8×8 block, only where enough events fired
  evMoving = 0;
  for (let cy = 0; cy < EROWS; cy++) for (let cx = 0; cx < ECOLS; cx++) {
    const ci = cy * ECOLS + cx, x0 = cx * CELL, y0 = cy * CELL;
    let ev = 0;
    for (let y = y0; y < y0 + CELL; y++) for (let x = x0; x < x0 + CELL; x++) if (evFrame[y * EW + x]) ev++;
    if (ev < MIN_EVENTS) { cellFx[ci] = 0; cellFy[ci] = 0; continue; }
    // slight preference for small motions
    const [bdx, bdy] = blockMatch(g, prevE, EW, EH, x0, y0, CELL, CELL, ESEARCH, 1, 1.5);
    cellFx[ci] = bdx; cellFy[ci] = bdy;
    if (bdx || bdy) evMoving++;
  }
  prevE = g;
}

// per-pixel motion (in full-resolution px) by bilinear interpolation between block centres
function flowAt(x, y, cw, ch, sx, sy) {
  const gx = (x + 0.5) / cw - 0.5, gy = (y + 0.5) / ch - 0.5;
  const x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
  const cx0 = Math.min(ECOLS - 1, Math.max(0, x0)), cx1 = Math.min(ECOLS - 1, Math.max(0, x0 + 1));
  const cy0 = Math.min(EROWS - 1, Math.max(0, y0)), cy1 = Math.min(EROWS - 1, Math.max(0, y0 + 1));
  const a = cy0 * ECOLS, b = cy1 * ECOLS;
  const u = (cellFx[a + cx0] * (1 - fx) + cellFx[a + cx1] * fx) * (1 - fy) + (cellFx[b + cx0] * (1 - fx) + cellFx[b + cx1] * fx) * fy;
  const v = (cellFy[a + cx0] * (1 - fx) + cellFy[a + cx1] * fx) * (1 - fy) + (cellFy[b + cx0] * (1 - fx) + cellFy[b + cx1] * fx) * fy;
  return [u * sx, v * sy];
}

// ---------- blur synthesis ----------
// The paper's method: forward-warp the sharp frame to 2N+1 moments along the motion,
// then average, ignoring holes the warp leaves behind.
// opts: bSteps (N), bStrength (exposure length, × one frame's motion)
export function buildBlurB({ bSteps: N, bStrength: k }) {
  const { W, H } = frame;
  const src = frame.ctx.getImageData(0, 0, W, H), s = src.data;
  const T = 2 * N + 1;
  accR.fill(0); accG.fill(0); accB.fill(0); cnt.fill(0);
  const sx = W / EW, sy = H / EH, cw = CELL * sx, ch = CELL * sy;
  // skip the interpolation for pixels far from any moving block (most of the frame)
  const near = new Uint8Array(ECOLS * EROWS);
  for (let cy = 0; cy < EROWS; cy++) for (let cx = 0; cx < ECOLS; cx++) {
    const ci = cy * ECOLS + cx; if (!cellFx[ci] && !cellFy[ci]) continue;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const nx = cx + ox, ny = cy + oy; if (nx >= 0 && ny >= 0 && nx < ECOLS && ny < EROWS) near[ny * ECOLS + nx] = 1;
    }
  }
  for (let y = 0; y < H; y++) {
    const row = Math.min(EROWS - 1, Math.floor(y / ch)) * ECOLS;
    for (let x = 0; x < W; x++) {
      const i = y * W + x, j = i * 4, r = s[j], g = s[j + 1], b = s[j + 2];
      if (!near[row + Math.min(ECOLS - 1, Math.floor(x / cw))]) { accR[i] += r * T; accG[i] += g * T; accB[i] += b * T; cnt[i] += T; continue; }
      const [u, v] = flowAt(x, y, cw, ch, sx, sy);
      if (Math.abs(u) < 0.25 && Math.abs(v) < 0.25) { accR[i] += r * T; accG[i] += g * T; accB[i] += b * T; cnt[i] += T; continue; }
      for (let t = -N; t <= N; t++) {
        const a = (t / (2 * N)) * k;
        const qx = Math.round(x + a * u), qy = Math.round(y + a * v);
        if (qx < 0 || qy < 0 || qx >= W || qy >= H) continue;
        const q = qy * W + qx; accR[q] += r; accG[q] += g; accB[q] += b; cnt[q]++;
      }
    }
  }
  for (let i = 0, j = 0; i < cnt.length; i++, j += 4) {
    const c = cnt[i]; if (c > 0) { s[j] = accR[i] / c; s[j + 1] = accG[i] / c; s[j + 2] = accB[i] / c; }  // holes keep the original pixel
  }
  bctx.putImageData(src, 0, 0);
  return outB;
}

// ---------- overlay: event view + motion arrows ----------
export function drawEvents(ctx, showFlow) {
  const { W, H } = frame;
  const img = evctx.createImageData(EW, EH), p = img.data;
  for (let i = 0, j = 0; i < EW * EH; i++, j += 4) {
    const base = prevE ? prevE[i] * 0.28 : 0, e = evDisp[i];
    if (e > 0.5) { p[j] = 255; p[j + 1] = 70; p[j + 2] = 70; }
    else if (e < -0.5) { p[j] = 70; p[j + 1] = 150; p[j + 2] = 255; }
    else { p[j] = p[j + 1] = p[j + 2] = base; }
    p[j + 3] = 255;
  }
  evctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false; ctx.drawImage(evView, 0, 0, W, H); ctx.imageSmoothingEnabled = true;
  if (!showFlow) return;
  const sx = W / EW, sy = H / EH;
  ctx.strokeStyle = "#FFE14D"; ctx.fillStyle = "#FFE14D"; ctx.lineWidth = 2;
  for (let cy = 0; cy < EROWS; cy++) for (let cx = 0; cx < ECOLS; cx++) {
    const ci = cy * ECOLS + cx, u = cellFx[ci] * sx, v = cellFy[ci] * sy;
    if (!u && !v) continue;
    const x = (cx + 0.5) * CELL * sx, y = (cy + 0.5) * CELL * sy;
    ctx.beginPath(); ctx.moveTo(x - u / 2, y - v / 2); ctx.lineTo(x + u / 2, y + v / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + u / 2, y + v / 2, 2.5, 0, Math.PI * 2); ctx.fill();
  }
}

// ---------- step 3 view ----------
// opts.stepB is the walk-through step: 1 what fires, 2 how it moved, 3 warp and average,
// 4 teacher and student (the full view). The right canvas stays the sharp frame until step 3.
export function renderEvent(c1, c2, opts) {
  const step = opts.stepB;
  drawEvents(c1, opts.showFlow && step >= 2);
  if (step < 3) { c2.drawImage(frame.canvas, 0, 0); return; }
  buildBlurB(opts); c2.drawImage(outB, 0, 0);
  if (step === 4) {
    const lmB = opts.poseOnB ? detect("b", outB) : null;
    drawSkeleton(c2, lmB);
    // the step 4 card: how sure the pose model is of the arms, sharp frame vs this training image
    const show = lm => pose.state !== "ready" ? "–" : lm ? Math.round(armScore(lm) * 100) + "%" : "lost";
    $("#confSharpB").textContent = show(pose.live);
    $("#confBlurB").textContent = opts.poseOnB ? show(lmB) : "–";
  }
}
