// Fix A (Bright, Chen & Zelek, MMSports '23): blur only the grid patches that moved.
// analyzeMotion ranks the paper's 4×5 patches by motion; buildBlurA smears the top ones.
import { $, clamp, makeCanvas, readableCtx, downscaleGray, blockMatch, frame } from "./util.js";
import { pose, detect, drawSkeleton, armScore } from "./pose.js";

const COLS = 5, ROWS = 4;               // the paper's patch grid
const SW = 80, SH = 60;                 // motion is measured at this low resolution
const PW = SW / COLS, PH = SH / ROWS;
const SEARCH = 3;                       // block-matching radius, in low-res px
export const GRID = { COLS, ROWS, SW, SH };   // scan.js measures motion on the same grid

const small = makeCanvas(SW, SH), sctx = readableCtx(small);
const outA = makeCanvas(), actx = outA.getContext("2d");
const tmp = makeCanvas(), tctx = tmp.getContext("2d");
const diffImg = makeCanvas(SW, SH), dctx = diffImg.getContext("2d");

const patches = Array.from({ length: COLS * ROWS }, () => ({ e: 0, angle: 0 }));
const diffMap = new Float32Array(SW * SH);   // |this frame − last frame| per low-res pixel
let ranked = [], prevGray = null, before = null, newest = 0;   // before: the frame prior to the newest (concept demo)

export function resizeA(W, H) {
  outA.width = tmp.width = W; outA.height = tmp.height = H;
  prevGray = null; before = null; diffMap.fill(0);
}

// The n patches with the most motion, highest first.
export const topPatches = n => ranked.slice(0, n);
// 0–1 motion level of the busiest patch (drives "Motion in frame").
export const motionLevel = () => Math.min(1, (patches[ranked[0]]?.e || 0) * 6);
// The same, uncapped, so peaks above "full" can still be told apart.
export const motionRaw = () => patches[ranked[0]]?.e || 0;
// True when the newest frame visibly differs from the one before. False for a repeated frame,
// which footage shot at about 15 fps and stored at 30 fps has every other frame, so freezing
// there would show no motion at all in step 1. (Also false for a still scene.)
export const frameMoved = () => newest > 0.01;
// Patch i's motion score (0–100, same scale as "Motion in frame"), direction and grid cell.
export const patchInfo = i => ({
  score: Math.round(Math.min(1, patches[i].e * 6) * 100), angle: patches[i].angle,
  col: i % COLS, row: Math.floor(i / COLS), cols: COLS, rows: ROWS,
});

const rectOf = i => {
  const { W, H } = frame, c = i % COLS, r = Math.floor(i / COLS), pw = W / COLS, ph = H / ROWS;
  return [c * pw, r * ph, pw, ph];
};

// ---------- motion: frame difference + block matching per patch ----------
export function analyzeMotion(src) {
  const g = downscaleGray(sctx, src, SW, SH);
  newest = 0;
  if (prevGray) {
    for (let p = 0; p < patches.length; p++) {
      const x0 = (p % COLS) * PW, y0 = Math.floor(p / COLS) * PH;
      let diff = 0;
      for (let y = y0; y < y0 + PH; y++) for (let x = x0; x < x0 + PW; x++) {
        const k = y * SW + x; diffMap[k] = Math.abs(g[k] - prevGray[k]); diff += diffMap[k];
      }
      const e = diff / (PW * PH * 255);
      newest = Math.max(newest, e);
      if (e > 0.01) {
        const [bdx, bdy] = blockMatch(g, prevGray, SW, SH, x0, y0, PW, PH, SEARCH, 2);
        if (bdx || bdy) patches[p].angle = Math.atan2(bdy, bdx);
      }
      patches[p].e = 0.6 * e + 0.4 * patches[p].e;
    }
  }
  before = prevGray; prevGray = g;
  ranked = patches.map((p, i) => i).sort((a, b) => patches[b].e - patches[a].e);
}

// ---------- for the core concepts demos (conceptsA.js) ----------
// Block matching for patch i, laid bare: the mismatch (sum of absolute differences, same sampling
// as analyzeMotion) for every shift within ±SEARCH, the best shift, and both low-res frames.
export function blockCosts(i) {
  if (!before) return null;
  const cur = prevGray, x0 = (i % COLS) * PW, y0 = Math.floor(i / COLS) * PH, n = 2 * SEARCH + 1, costs = new Float32Array(n * n);
  let best = Infinity, bx = 0, by = 0;
  for (let dy = -SEARCH; dy <= SEARCH; dy++) for (let dx = -SEARCH; dx <= SEARCH; dx++) {
    let c = 0;
    for (let y = y0; y < y0 + PH; y += 2) {
      const sy = clamp(y - dy, 0, SH - 1) * SW;
      for (let x = x0; x < x0 + PW; x += 2) c += Math.abs(cur[y * SW + x] - before[sy + clamp(x - dx, 0, SW - 1)]);
    }
    costs[(dy + SEARCH) * n + dx + SEARCH] = c;
    if (c < best) { best = c; bx = dx; by = dy; }
  }
  return { costs, n, search: SEARCH, best: [bx, by], x0, y0, w: PW, h: PH, cur, prev: before, SW, SH };
}
// Where in patch i the newest frame changed most, in full-resolution pixels (a moving edge).
export function hotSpot(i) {
  const x0 = (i % COLS) * PW, y0 = Math.floor(i / COLS) * PH;
  let best = -1, bx = x0, by = y0;
  for (let y = y0; y < y0 + PH; y++) for (let x = x0; x < x0 + PW; x++) if (diffMap[y * SW + x] > best) { best = diffMap[y * SW + x]; bx = x; by = y; }
  return { x: Math.round((bx + 0.5) * frame.W / SW), y: Math.round((by + 0.5) * frame.H / SH) };
}

// ---------- blur synthesis ----------
// Directional motion blur: equal-weight average of shifted copies along the angle, clipped to the patch.
function blurPatch(ctx, src, [x, y, w, h], angle, len) {
  const steps = Math.max(3, Math.min(32, Math.round(len / 1.5)));
  const dx = Math.cos(angle), dy = Math.sin(angle);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  for (let s = 0; s < steps; s++) {
    const t = (s / (steps - 1) - 0.5) * len;
    ctx.globalAlpha = 1 / (s + 1);
    ctx.drawImage(src, t * dx, t * dy);
  }
  ctx.restore();
}
// opts: nPass (filters stacked), len (px), fixedAngle (radians, or null to follow each patch's motion)
export function buildBlurA(selected, { nPass, len, fixedAngle }) {
  actx.drawImage(frame.canvas, 0, 0);
  for (let k = 0; k < nPass; k++) {
    tctx.drawImage(outA, 0, 0);
    for (const i of selected) blurPatch(actx, tmp, rectOf(i), fixedAngle ?? patches[i].angle, len);
  }
  return outA;
}

// ---------- overlays ----------
// Walk-through step 1: the scene dimmed, with what changed since the last frame glowing amber.
function drawDiff(ctx) {
  const { W, H } = frame, img = dctx.createImageData(SW, SH), p = img.data;
  for (let i = 0, j = 0; i < SW * SH; i++, j += 4) {
    const t = Math.min(1, diffMap[i] / 50);   // a change of 50 grey levels or more is full amber
    p[j] = 255 * t; p[j + 1] = 176 * t; p[j + 2] = 32 * t; p[j + 3] = 255;
  }
  dctx.putImageData(img, 0, 0);
  ctx.drawImage(frame.canvas, 0, 0); ctx.fillStyle = "rgba(0,0,0,.7)"; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.drawImage(diffImg, 0, 0, W, H); ctx.restore();
}
// showScores: write each patch's 0–100 motion score (same scale as "Motion in frame") in its corner.
export function drawHeat(ctx, selected, { showHeat, fixedAngle, showScores }) {
  for (let i = 0; i < patches.length; i++) {
    const [x, y, w, h] = rectOf(i);
    if (showHeat) { ctx.fillStyle = `rgba(255,176,32,${Math.min(0.55, patches[i].e * 4).toFixed(3)})`; ctx.fillRect(x, y, w, h); }
    ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);
    if (showScores) {
      const s = String(patchInfo(i).score);
      ctx.font = "700 15px Archivo, system-ui, sans-serif"; ctx.lineWidth = 3; ctx.strokeStyle = "rgba(0,0,0,.75)"; ctx.fillStyle = "#fff";
      ctx.strokeText(s, x + 8, y + h - 8); ctx.fillText(s, x + 8, y + h - 8);
    }
  }
  selected.forEach((i, rank) => {
    const [x, y, w, h] = rectOf(i);
    ctx.strokeStyle = "#FFB020"; ctx.lineWidth = 3; ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    ctx.fillStyle = "#FFB020"; ctx.fillRect(x + 6, y + 6, 30, 22);
    ctx.fillStyle = "#16202C"; ctx.font = "700 14px Archivo, system-ui, sans-serif"; ctx.fillText("#" + (rank + 1), x + 11, y + 22);
    if (fixedAngle === null) {
      const a = patches[i].angle, cx = x + w / 2, cy = y + h / 2, L = Math.min(w, h) * 0.3;
      ctx.strokeStyle = "#FFB020"; ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(cx - L * Math.cos(a), cy - L * Math.sin(a)); ctx.lineTo(cx + L * Math.cos(a), cy + L * Math.sin(a)); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + L * Math.cos(a), cy + L * Math.sin(a), 4, 0, Math.PI * 2); ctx.fillStyle = "#FFB020"; ctx.fill();
    }
  });
}

// ---------- step 2 view ----------
// opts.stepA is the walk-through step: 1 what moved, 2 rank the patches, 3 smear only those,
// 4 train on it (the full view). The right canvas stays the sharp frame until step 3.
export function renderFlow(c1, c2, opts) {
  const selected = topPatches(opts.nPatch), step = opts.stepA;
  if (step === 1) { drawDiff(c1); c2.drawImage(frame.canvas, 0, 0); return; }
  c1.drawImage(frame.canvas, 0, 0); drawHeat(c1, selected, { ...opts, showScores: step === 2 });
  if (step === 2) { c2.drawImage(frame.canvas, 0, 0); return; }
  buildBlurA(selected, opts); c2.drawImage(outA, 0, 0);
  if (step === 4) {
    const lmA = opts.poseOnA ? detect("a", outA) : null;
    drawSkeleton(c2, lmA);
    // the step 4 card: how sure the pose model is of the arms, sharp frame vs this training image
    const show = lm => pose.state !== "ready" ? "–" : lm ? Math.round(armScore(lm) * 100) + "%" : "lost";
    $("#confSharp").textContent = show(pose.live);
    $("#confBlur").textContent = opts.poseOnA ? show(lmA) : "–";
  }
}
