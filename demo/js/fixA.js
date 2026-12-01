// Fix A (Bright, Chen & Zelek, MMSports '23): blur only the grid patches that moved.
// analyzeMotion ranks the paper's 4×5 patches by motion; buildBlurA smears the top ones.
import { makeCanvas, readableCtx, downscaleGray, blockMatch, frame } from "./util.js";
import { detect, drawSkeleton } from "./pose.js";

const COLS = 5, ROWS = 4;               // the paper's patch grid
const SW = 80, SH = 60;                 // motion is measured at this low resolution
const PW = SW / COLS, PH = SH / ROWS;
const SEARCH = 3;                       // block-matching radius, in low-res px

const small = makeCanvas(SW, SH), sctx = readableCtx(small);
const outA = makeCanvas(), actx = outA.getContext("2d");
const tmp = makeCanvas(), tctx = tmp.getContext("2d");

const patches = Array.from({ length: COLS * ROWS }, () => ({ e: 0, angle: 0 }));
let ranked = [], prevGray = null;

export function resizeA(W, H) {
  outA.width = tmp.width = W; outA.height = tmp.height = H;
  prevGray = null;
}

// The n patches with the most motion, highest first.
export const topPatches = n => ranked.slice(0, n);
// 0–1 motion level of the busiest patch (drives "Motion in frame").
export const motionLevel = () => Math.min(1, (patches[ranked[0]]?.e || 0) * 6);

const rectOf = i => {
  const { W, H } = frame, c = i % COLS, r = Math.floor(i / COLS), pw = W / COLS, ph = H / ROWS;
  return [c * pw, r * ph, pw, ph];
};

// ---------- motion: frame difference + block matching per patch ----------
export function analyzeMotion(src) {
  const g = downscaleGray(sctx, src, SW, SH);
  if (prevGray) {
    for (let p = 0; p < patches.length; p++) {
      const x0 = (p % COLS) * PW, y0 = Math.floor(p / COLS) * PH;
      let diff = 0;
      for (let y = y0; y < y0 + PH; y++) for (let x = x0; x < x0 + PW; x++) diff += Math.abs(g[y * SW + x] - prevGray[y * SW + x]);
      const e = diff / (PW * PH * 255);
      if (e > 0.01) {
        const [bdx, bdy] = blockMatch(g, prevGray, SW, SH, x0, y0, PW, PH, SEARCH, 2);
        if (bdx || bdy) patches[p].angle = Math.atan2(bdy, bdx);
      }
      patches[p].e = 0.6 * e + 0.4 * patches[p].e;
    }
  }
  prevGray = g;
  ranked = patches.map((p, i) => i).sort((a, b) => patches[b].e - patches[a].e);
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

// ---------- overlay ----------
export function drawHeat(ctx, selected, { showHeat, fixedAngle }) {
  for (let i = 0; i < patches.length; i++) {
    const [x, y, w, h] = rectOf(i);
    if (showHeat) { ctx.fillStyle = `rgba(255,176,32,${Math.min(0.55, patches[i].e * 4).toFixed(3)})`; ctx.fillRect(x, y, w, h); }
    ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);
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
export function renderFlow(c1, c2, opts) {
  const selected = topPatches(opts.nPatch);
  c1.drawImage(frame.canvas, 0, 0); drawHeat(c1, selected, opts);
  buildBlurA(selected, opts); c2.drawImage(outA, 0, 0);
  if (opts.poseOnA) drawSkeleton(c2, detect("a", outA));
}
