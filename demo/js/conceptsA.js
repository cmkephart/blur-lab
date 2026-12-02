// Fix A core concepts: three small demos that all work on the frame frozen above (one example
// carried through every idea, as R2D3 does), each showing the real numbers (as Setosa's
// "Image Kernels" does):
//   1. Motion blur is a convolution: a magnified piece of the frame, a line-shaped kernel,
//      the result, and the arithmetic for the pixel you pick.
//   2. Optical flow by block matching: how badly each shift of one patch matches the previous
//      frame, and the best shift.
//   3. The pose network: MediaPipe's visibility score per arm joint, sharp frame vs training image.
// Paper: Bright, Chen & Zelek, MMSports '23 (arXiv 2309.01010), Section 3.1, Eq. 2–3, Table 3.
import { $, $$, clamp, frame } from "./util.js";
import { topPatches, patchInfo, blockCosts, hotSpot, buildBlurA } from "./fixA.js";
import { pose, detect } from "./pose.js";

const R = 15, N = 2 * R + 1;   // the crop: 31×31 pixels around the strongest change in patch #1
const M = R + 7;               // read 7 more on each side, so the longest kernel (15) stays inside
const CELL = 7;                // drawn size of one pixel (31 × 7 = 217)
const JOINTS = [["shoulder", 11, 12], ["elbow", 13, 14], ["wrist", 15, 16]];   // MediaPipe landmark ids, left/right

let rank = 0;                  // which top patch the flow demo shows (0 = #1)
let pick = null;               // the pixel picked in the crop, relative to its centre
let wasFrozen = false, onChange = () => {};
const lum = (r, g, b) => Math.round(0.299 * r + 0.587 * g + 0.114 * b);

// ---------- 1. motion blur is a convolution ----------
function renderBlur() {
  const i = topPatches(1)[0];
  if (i === undefined) return;
  const c = hotSpot(i), L = +$("#kLen").value, a = +$("#kAng").value * Math.PI / 180, S = 2 * M + 1;
  const x0 = clamp(c.x - M, 0, frame.W - S), y0 = clamp(c.y - M, 0, frame.H - S);
  const d = frame.ctx.getImageData(x0, y0, S, S).data;
  const px = (x, y) => { const k = (clamp(y, 0, S - 1) * S + clamp(x, 0, S - 1)) * 4; return [d[k], d[k + 1], d[k + 2]]; };
  // the kernel: L equal weights on a line through the pixel, at angle a
  const taps = Array.from({ length: L }, (_, k) => { const t = k - (L - 1) / 2; return [Math.round(t * Math.cos(a)), Math.round(t * Math.sin(a))]; });
  const sharp = $("#cvSharp").getContext("2d"), blur = $("#cvBlur").getContext("2d"), off = M - R;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const [r, g, b] = px(x + off, y + off);
    sharp.fillStyle = `rgb(${r},${g},${b})`; sharp.fillRect(x * CELL, y * CELL, CELL, CELL);
    let sr = 0, sg = 0, sb = 0;
    for (const [dx, dy] of taps) { const p = px(x + off + dx, y + off + dy); sr += p[0]; sg += p[1]; sb += p[2]; }
    blur.fillStyle = `rgb(${sr / L | 0},${sg / L | 0},${sb / L | 0})`; blur.fillRect(x * CELL, y * CELL, CELL, CELL);
  }
  // the picked pixel (at first the centre: the strongest change in patch #1) and its kernel
  const [qx, qy] = pick || [0, 0], cx = R + qx, cy = R + qy;
  sharp.lineWidth = 2; sharp.strokeStyle = "#FFB52E";
  for (const [dx, dy] of taps) sharp.strokeRect((cx + dx) * CELL + 1, (cy + dy) * CELL + 1, CELL - 2, CELL - 2);
  for (const ctx of [sharp, blur]) { ctx.lineWidth = 2; ctx.strokeStyle = "#fff"; ctx.strokeRect(cx * CELL - 1, cy * CELL - 1, CELL + 2, CELL + 2); }
  const vals = taps.map(([dx, dy]) => lum(...px(cx + off + dx, cy + off + dy)));
  const out = Math.round(vals.reduce((s, v) => s + v, 0) / L);
  $("#kMath").textContent = `Brightness of the ${L} pixels on the line: (${vals.join(" + ")}) ÷ ${L} = ${out}, the blurred pixel. Each weight is 1/${L}, and the ${L} weights add up to 1, so overall brightness stays the same.`;
}

// ---------- 2. optical flow by block matching ----------
function renderFlowDemo() {
  const tops = topPatches(3), i = tops[Math.min(rank, tops.length - 1)], b = i === undefined ? null : blockCosts(i);
  if (!b) return;
  const [bx, by] = b.best, Z = 6, gap = 12, TW = b.w * Z, TH = b.h * Z;
  // three tiles: this frame's patch | the frame before, same place | the frame before, shifted by the best match
  const t = $("#bmPatch").getContext("2d");
  t.fillStyle = "#0F151C"; t.fillRect(0, 0, t.canvas.width, t.canvas.height);
  [[b.cur, 0, 0, "now"], [b.prev, 0, 0, "before"], [b.prev, bx, by, "before, shifted"]].forEach(([src, ox, oy, label], k) => {
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
      const v = src[clamp(b.y0 + y - oy, 0, b.SH - 1) * b.SW + clamp(b.x0 + x - ox, 0, b.SW - 1)] | 0;
      t.fillStyle = `rgb(${v},${v},${v})`; t.fillRect(k * (TW + gap) + x * Z, y * Z, Z, Z);
    }
    t.fillStyle = "#C9D3DE"; t.font = "600 12px Archivo, system-ui, sans-serif"; t.fillText(label, k * (TW + gap), TH + 15);
  });
  // the mismatch for every shift: darker is a better match; ring = best, dot = no shift
  const g = $("#bmCost").getContext("2d"), n = b.n, C = g.canvas.width / n;
  let lo = Infinity, hi = -Infinity; for (const v of b.costs) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let k = 0; k < n * n; k++) {
    const v = Math.round(255 * (b.costs[k] - lo) / (hi - lo || 1));
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect((k % n) * C, Math.floor(k / n) * C, C, C);
  }
  const mid = (b.search + 0.5) * C, bx0 = (bx + b.search) * C, by0 = (by + b.search) * C;
  g.fillStyle = "#2C5CFF"; g.beginPath(); g.arc(mid, mid, 4, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "#FFB52E"; g.lineWidth = 3; g.strokeRect(bx0 + 2, by0 + 2, C - 4, C - 4);
  if (bx || by) { g.beginPath(); g.moveTo(mid, mid); g.lineTo(bx0 + C / 2, by0 + C / 2); g.stroke(); }
  const zero = b.costs[b.search * n + b.search], best = b.costs[(by + b.search) * n + bx + b.search];
  const way = [bx && `${Math.abs(bx)} px ${bx > 0 ? "right" : "left"}`, by && `${Math.abs(by)} px ${by > 0 ? "down" : "up"}`].filter(Boolean).join(" and ");
  const vs = `Mismatch ${Math.round(best).toLocaleString()} there, against ${Math.round(zero).toLocaleString()} with no shift.`;
  $("#bmMath").textContent = !(bx || by)
    ? `Best shift: none. This patch didn't move between the two frames (mismatch ${Math.round(zero).toLocaleString()}).`
    : best > 0.9 * zero   // barely better than standing still: say so rather than overclaim
      ? `Best shift: ${way}, but only just. ${vs} So this patch's direction is uncertain: its pixels changed (often from blur) more than they moved. Try another patch.`
      : `Best shift: ${way}. ${vs} Scaled up 8× to the full frame, this is the arrow in step 2 and the direction of the smear in step 3.`;
}

// ---------- 3. the pose network ----------
function renderPose(opts) {
  const rows = $("#jointRows");
  if (pose.state !== "ready") { rows.innerHTML = `<tr><td colspan="3">The pose model is still loading.</td></tr>`; $("#jointMath").textContent = ""; return; }
  const sharp = pose.live, train = detect("a", buildBlurA(topPatches(opts.nPatch), opts));
  const cell = (lm, id) => { if (!lm) return `<td>no person</td>`; const v = Math.round((lm[id].visibility ?? 0) * 100); return `<td><span class="jbar"><i style="width:${v}%"></i></span>${v}%</td>`; };
  let html = "", drop = null;
  for (const [name, l, r] of JOINTS) for (const [side, id] of [["Left", l], ["Right", r]]) {
    html += `<tr><th>${side} ${name}</th>${cell(sharp, id)}${cell(train, id)}</tr>`;
    if (sharp && train) { const dv = (sharp[id].visibility ?? 0) - (train[id].visibility ?? 0); if (!drop || dv > drop.dv) drop = { dv, label: `${side.toLowerCase()} ${name}`, id }; }
  }
  rows.innerHTML = html;
  $("#jointMath").textContent = !sharp ? "No person was found in this frame."
    : !train ? "On the training image the network loses the person completely."
    : drop.dv > 0.05 ? `Biggest drop: the ${drop.label}, ${Math.round(sharp[drop.id].visibility * 100)}% → ${Math.round(train[drop.id].visibility * 100)}%. Blur made the network less sure exactly where Fix A smeared the image.`
    : "The network is about as sure on both images here. Try more blur in step 4, or freeze a faster moment.";
}

// ---------- wiring ----------
const setChips = () => $$("#bmPick button").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.rank === rank)));

// Called on every redraw of the Fix A view. The demos only run on a frozen frame.
export function renderConceptsA(opts, frozen) {
  $("#conceptsLive").hidden = frozen;
  $("#conceptsA").classList.toggle("waiting", !frozen);
  if (!frozen) { wasFrozen = false; return; }
  if (!wasFrozen) {   // a newly frozen frame: start from patch #1, its strongest change, and its direction
    wasFrozen = true; rank = 0; pick = null; setChips();
    const i = topPatches(1)[0];
    if (i !== undefined) { const deg = Math.round((((patchInfo(i).angle * 180 / Math.PI) % 180) + 180) % 180); $("#kAng").value = deg; $("#kAngOut").textContent = deg + "°"; }
  }
  renderBlur(); renderFlowDemo(); renderPose(opts);
}

// change: ask for a redraw (main.js)
export function initConceptsA(change) {
  onChange = change;
  const outs = () => { $("#kLenOut").textContent = $("#kLen").value + " px"; $("#kAngOut").textContent = $("#kAng").value + "°"; };
  for (const id of ["kLen", "kAng"]) $("#" + id).addEventListener("input", () => { outs(); onChange(); });
  const cv = $("#cvSharp");
  const move = (x, y) => { pick = [clamp(x, -R, R), clamp(y, -R, R)]; onChange(); };
  cv.addEventListener("click", e => { const s = cv.width / cv.clientWidth; move(Math.floor(e.offsetX * s / CELL) - R, Math.floor(e.offsetY * s / CELL) - R); });
  cv.addEventListener("keydown", e => {   // arrow keys move the picked pixel (and don't step the walk-through)
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault(); e.stopPropagation();
    const [x, y] = pick || [0, 0]; move(x + d[0], y + d[1]);
  });
  $$("#bmPick button").forEach(b => b.addEventListener("click", () => { rank = +b.dataset.rank; setChips(); onChange(); }));
}
