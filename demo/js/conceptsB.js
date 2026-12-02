// Fix B core concepts: four small demos that all work on the frame frozen above (one example
// carried through every idea, like the Fix A section), each showing the real numbers:
//   1. Tracking: where a wrist was in each frame of the last second, how far it jumped between
//      two frames, and how many events fired around it in that gap.
//   2. Neural networks: the input channels each of the paper's networks reads, and its score.
//   3. Detection: keypoint and center heatmaps, and the pose confidence of Eq. 3.
//   4. Robust estimation: two opinions per joint, kept only where both are sure and agree.
// Paper: Kim, Cho & Yoon, arXiv 2507.22438 (2025), Sections 3.1–3.4, Eq. 3 and 9–11, Tables 4 and 6.
import { $, $$, makeCanvas, frame } from "./util.js";
import { buildBlurB, eventMaps } from "./fixB.js";
import { pose, detect } from "./pose.js";

const KEEP_MS = 1000;     // tracking history: the last second
const UNSURE = 0.55;      // below this visibility a joint is drawn dashed, as in the lab's skeleton
const AGREE = 0.06;       // robust estimation: two opinions agree within 6% of the image width
const TH = 0.1;           // the paper's best threshold for keeping a pseudo-label (Table 6)
// MediaPipe ids for the 13 joints drawn on the lab's skeleton, and their names
const JOINTS = [[0, "nose"], [11, "shoulder"], [12, "shoulder"], [13, "elbow"], [14, "elbow"], [15, "wrist"], [16, "wrist"],
                [23, "hip"], [24, "hip"], [25, "knee"], [26, "knee"], [27, "ankle"], [28, "ankle"]];
const TORSO = [11, 12, 23, 24];
const MIRROR = { 0: 0, 11: 12, 12: 11, 13: 14, 14: 13, 15: 16, 16: 15, 23: 24, 24: 23, 25: 26, 26: 25, 27: 28, 28: 27 };
// The paper's Table 4: Stage 1 teacher components without the refinement network, and the full teacher
const NETS = {
  i:  { name: "The image network", reads: [0, 1, 2], map: 30.5 },
  e:  { name: "The event network", reads: [3, 4], map: 43.5 },
  ie: { name: "The image + event network", reads: [0, 1, 2, 3, 4], map: 40.4 },
  t:  { name: "The full teacher", reads: [0, 1, 2, 3, 4, 5], map: 46.9 },
};
const TILES = ["Red", "Green", "Blue", "Events +", "Events −", "Motion size"];

let history = [];          // { t, lm } for each frame captured in the last second
let net = "t", which = "b", wasFrozen = false, onChange = () => {};
const small = makeCanvas(), sctx = small.getContext("2d", { willReadFrequently: true });
const mirror = makeCanvas(), mctx = mirror.getContext("2d");
const r2 = v => v.toFixed(2);
const vis = (lm, id) => lm[id].visibility ?? 0;
// "wrist on the image's left": the camera image is mirrored, so the model's left/right labels
// would confuse; the side in the picture doesn't
function jointName(lm, id, name) {
  if (!id) return name;
  const other = MIRROR[id];
  return `${name} on the image's ${lm[id].x <= lm[other].x ? "left" : "right"}`;
}
// Draw the given image, dimmed, to fill a demo canvas sized to the frame's shape.
function backdrop(ctx, src, dim) {
  const c = ctx.canvas; c.width = c.clientWidth || c.width; c.height = Math.round(c.width * frame.H / frame.W);   // draw at the shown size
  ctx.drawImage(src, 0, 0, c.width, c.height);
  ctx.fillStyle = `rgba(15,21,28,${dim})`; ctx.fillRect(0, 0, c.width, c.height);
  return [c.width, c.height];
}

// Called once per captured frame (main.js), so the tracking demo has the last second of poses.
export function trackPose(lm) {
  const t = performance.now();
  history.push({ t, lm: lm && [15, 16].map(i => ({ x: lm[i].x, y: lm[i].y, v: lm[i].visibility ?? 0 })) });
  while (history.length && history[0].t < t - KEEP_MS) history.shift();
}

// ---------- 1. tracking ----------
function renderTracking() {
  const ctx = $("#trkView").getContext("2d"), [w, h] = backdrop(ctx, frame.canvas, 0.55);
  const last = history[history.length - 1], prev = history[history.length - 2];
  if (!last?.lm || !prev?.lm) { $("#trkMath").textContent = "No person was tracked in the last two frames, so there's no jump to measure. Freeze a moment with someone in view."; return; }
  // the wrist that jumped furthest between the last two frames
  const jump = k => Math.hypot((last.lm[k].x - prev.lm[k].x) * frame.W, (last.lm[k].y - prev.lm[k].y) * frame.H);
  const k = jump(0) >= jump(1) ? 0 : 1, d = jump(k), dt = last.t - prev.t;
  const pts = history.filter(f => f.lm).map(f => f.lm[k]);
  ctx.lineWidth = 3; ctx.lineCap = "round";
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], low = Math.min(a.v, b.v) < UNSURE;
    ctx.setLineDash(low ? [5, 5] : []); ctx.strokeStyle = low ? "#FF6B6F" : "#7C9CFF";
    ctx.beginPath(); ctx.moveTo(a.x * w, a.y * h); ctx.lineTo(b.x * w, b.y * h); ctx.stroke();
  }
  ctx.setLineDash([]);
  pts.forEach((p, i) => { ctx.fillStyle = i === pts.length - 1 ? "#FFB52E" : "#fff"; ctx.beginPath(); ctx.arc(p.x * w, p.y * h, i === pts.length - 1 ? 5 : 2.5, 0, Math.PI * 2); ctx.fill(); });
  // events that fired around the wrist in that one frame gap
  const m = eventMaps(), cx = Math.round(last.lm[k].x * m.EW), cy = Math.round(last.lm[k].y * m.EH), R = 10;
  let ev = 0;
  for (let y = Math.max(0, cy - R); y < Math.min(m.EH, cy + R); y++) for (let x = Math.max(0, cx - R); x < Math.min(m.EW, cx + R); x++) ev += Math.abs(m.events[y * m.EW + x]);
  const unsure = pts.filter(p => p.v < UNSURE).length;
  const side = last.lm[k].x <= last.lm[1 - k].x ? "left" : "right";
  $("#trkView").setAttribute("aria-label", `Path of the wrist on the image's ${side} over the last ${pts.length} frames; it jumped ${Math.round(d)} px between the last two.`);
  $("#trkMath").textContent = `Wrist on the image's ${side}: ${Math.round(d)} px from the previous frame, ${Math.round(dt)} ms earlier, so ${Math.round(d / dt * 1000).toLocaleString()} px per second. ` +
    `The tracker was unsure of it in ${unsure} of the last ${pts.length} frames. Around it, ${ev.toLocaleString()} events fired in that gap. A real event camera stamps each one to the microsecond, so the wrist is never out of sight for 33 ms.`;
}

// ---------- 2. neural networks: what each network reads ----------
function renderNets() {
  const m = eventMaps(), c = $("#nnInputs"), ctx = c.getContext("2d");
  c.width = c.clientWidth || c.width;   // draw at the shown size, so the labels stay 12 px
  const gap = 6, tw = (c.width - 2 * gap) / 3, th = Math.round(tw * m.EH / m.EW), lab = 18;
  c.height = 2 * (th + lab) + gap;
  ctx.fillStyle = "#0F151C"; ctx.fillRect(0, 0, c.width, c.height);
  small.width = m.EW; small.height = m.EH; sctx.drawImage(frame.canvas, 0, 0, m.EW, m.EH);
  const rgb = sctx.getImageData(0, 0, m.EW, m.EH).data;
  let maxF = 0; for (let i = 0; i < m.fx.length; i++) maxF = Math.max(maxF, Math.hypot(m.fx[i], m.fy[i]));
  const reads = NETS[net].reads;
  TILES.forEach((label, t) => {
    const img = sctx.createImageData(m.EW, m.EH), p = img.data;
    for (let i = 0, j = 0; i < m.EW * m.EH; i++, j += 4) {
      let v;
      if (t < 3) { v = rgb[j + t]; p[j] = t === 0 ? v : v * 0.25; p[j + 1] = t === 1 ? v : v * 0.25; p[j + 2] = t === 2 ? v : v * 0.25; }
      else if (t < 5) { const e = m.events[i]; v = (t === 3 ? e > 0 : e < 0) ? 255 : 0; p[j] = p[j + 1] = p[j + 2] = v; }
      else {
        const cx = Math.min(m.ECOLS - 1, Math.floor((i % m.EW) / m.CELL)), cy = Math.min(m.EROWS - 1, Math.floor(i / m.EW / m.CELL)), ci = cy * m.ECOLS + cx;
        v = maxF ? 255 * Math.hypot(m.fx[ci], m.fy[ci]) / maxF : 0; p[j] = p[j + 1] = p[j + 2] = v;
      }
      p[j + 3] = 255;
    }
    sctx.putImageData(img, 0, 0);
    const x = (t % 3) * (tw + gap), y = Math.floor(t / 3) * (th + lab + gap), on = reads.includes(t);
    ctx.globalAlpha = on ? 1 : 0.18; ctx.drawImage(small, x, y, tw, th); ctx.globalAlpha = 1;
    if (on) { ctx.strokeStyle = "#C08CFF"; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, tw - 2, th - 2); }
    ctx.fillStyle = on ? "#E7ECF2" : "#9AA6B4"; ctx.font = "600 12px Archivo, system-ui, sans-serif";
    ctx.fillText(label, x, y + th + 13);
  });
  const n = NETS[net];
  c.setAttribute("aria-label", `The six inputs from this frame: red, green and blue channels, positive and negative events, and motion size. ${n.name} reads ${n.reads.map(t => TILES[t].toLowerCase()).join(", ")}.`);
  const notes = {
    i:  "On real blur it scored lowest: the color channels carry the smear itself.",
    e:  "Events alone beat image + events on real blur (43.5 against 40.4): they never smear, but they only show edges that move.",
    ie: "It has the image's detail and the events' sharp edges, but alone it scored below the event network (40.4 against 43.5).",
    t:  "It runs the event network and the image + event network side by side, and a third, refinement network merges their heatmaps, also reading how far things moved. That beat every network on its own.",
  };
  $("#nnMath").textContent = `${n.name} reads ${n.reads.length} of these channels. Score on real blurry images after Stage 1 (Table 4): ${n.map} mAP. ${notes[net]}`;
}

// ---------- 3. detection: heatmaps and the pose confidence of Eq. 3 ----------
// MediaPipe gives each landmark a visibility, not a heatmap; the blobs use it as the peak height.
function score(lm) {
  const hc = TORSO.reduce((s, id) => s + vis(lm, id), 0) / TORSO.length;
  const hk = JOINTS.map(([id]) => vis(lm, id));
  return { hc, hk, c: hc * hk.reduce((s, v) => s + v, 0) / hk.length };
}
function renderDetection(lmSharp, lmB, outB) {
  const lm = which === "b" ? lmB : lmSharp, ctx = $("#detHeat").getContext("2d");
  const [w, h] = backdrop(ctx, which === "b" ? outB : frame.canvas, 0.7);
  const fmt = l => l ? r2(score(l).c) : "no person";
  const both = `Sharp frame: ${fmt(lmSharp)}. Fix B image: ${fmt(lmB)}.`;
  if (!lm) { $("#detMath").textContent = `No person found here, so there's no center peak and no pose to score. ${both}`; return; }
  const blob = (x, y, v, rgb) => {
    const R = 0.05 * w, g = ctx.createRadialGradient(x, y, 0, x, y, R);
    g.addColorStop(0, `rgba(${rgb},${v})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g; ctx.fillRect(x - R, y - R, 2 * R, 2 * R);
  };
  ctx.globalCompositeOperation = "lighter";
  for (const [id] of JOINTS) blob(lm[id].x * w, lm[id].y * h, vis(lm, id), "255,181,46");
  const s = score(lm), cx = TORSO.reduce((a, id) => a + lm[id].x, 0) / 4 * w, cy = TORSO.reduce((a, id) => a + lm[id].y, 0) / 4 * h;
  blob(cx, cy, s.hc, "192,140,255");
  ctx.globalCompositeOperation = "source-over";
  ctx.strokeStyle = "#C08CFF"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx - 7, cy); ctx.lineTo(cx + 7, cy); ctx.moveTo(cx, cy - 7); ctx.lineTo(cx, cy + 7); ctx.stroke();
  $("#detHeat").setAttribute("aria-label", `Keypoint heatmaps on the ${which === "b" ? "Fix B image" : "sharp frame"}, and the center peak. Pose confidence ${r2(s.c)}.`);
  $("#detMath").textContent = `C = center ${r2(s.hc)} × (${s.hk.map(r2).join(" + ")}) ÷ ${s.hk.length} = ${r2(s.c)}. ` +
    `${s.c >= TH ? "Above" : "Below"} the paper's threshold of ${TH}, so as a pseudo-label this pose would be ${s.c >= TH ? "kept" : "masked out"}. ${both}`;
}

// ---------- 4. robust estimation: keep what two opinions agree on ----------
function renderRobust(lmB, lmM, outB) {
  const ctx = $("#robView").getContext("2d"), [w, h] = backdrop(ctx, outB, 0.5), th = +$("#thB").value;
  if (!lmB || !lmM) { $("#robMath").textContent = `${!lmB && !lmM ? "Neither opinion finds" : "Only one opinion finds"} a person on the Fix B image, so every joint here is masked out.`; return; }
  const kept = [], masked = [];
  for (const [id, name] of JOINTS) {
    const a = lmB[id], m = lmM[MIRROR[id]], bx = 1 - m.x, by = m.y;   // the mirror image's opinion, flipped back
    const conf = Math.min(a.visibility ?? 0, m.visibility ?? 0), apart = Math.hypot((a.x - bx) * frame.W, (a.y - by) * frame.H);
    const ok = conf >= th && apart <= AGREE * frame.W, label = jointName(lmB, id, name);
    ctx.strokeStyle = "rgba(255,255,255,.6)"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(a.x * w, a.y * h); ctx.lineTo(bx * w, by * h); ctx.stroke();
    const x = a.x * w, y = a.y * h;
    if (ok) { ctx.fillStyle = "#2C5CFF"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); kept.push(label); }
    else {
      ctx.strokeStyle = "#FF6B6F"; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x - 5, y - 5); ctx.lineTo(x + 5, y + 5); ctx.moveTo(x + 5, y - 5); ctx.lineTo(x - 5, y + 5); ctx.stroke();
      masked.push(conf < th ? `${label} (min(${r2(a.visibility ?? 0)}, ${r2(m.visibility ?? 0)}) = ${r2(conf)}, below ${r2(th)})` : `${label} (the two opinions are ${Math.round(apart)} px apart)`);
    }
  }
  $("#robView").setAttribute("aria-label", `The Fix B image: ${kept.length} of ${JOINTS.length} joints kept, ${masked.length} masked out.`);
  $("#robMath").textContent = `Kept ${kept.length} of ${JOINTS.length} joints. ` + (masked.length ? `Masked out: ${masked.join("; ")}.` : "Both opinions are sure of every joint and agree on where it is.");
}

// ---------- wiring ----------
const setChips = (sel, key, val) => $$(sel + " button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset[key] === val)));

// Called on every redraw of the Fix B view. The demos only run on a frozen frame.
export function renderConceptsB(opts, frozen) {
  $("#conceptsLiveB").hidden = frozen;
  $("#conceptsB").classList.toggle("waiting", !frozen);
  if (!frozen) { wasFrozen = false; return; }
  if (!wasFrozen) { wasFrozen = true; net = "t"; which = "b"; setChips("#nnPick", "net", net); setChips("#detPick", "img", which); }
  renderTracking();
  renderNets();
  if (pose.state !== "ready") {
    for (const id of ["#detMath", "#robMath"]) $(id).textContent = "The pose model is still loading.";
    return;
  }
  const outB = buildBlurB(opts);
  mirror.width = frame.W; mirror.height = frame.H;
  mctx.setTransform(-1, 0, 0, 1, frame.W, 0); mctx.drawImage(outB, 0, 0); mctx.setTransform(1, 0, 0, 1, 0, 0);
  const lmM = detect("b", mirror);
  const lmB = detect("b", outB);   // last, so pose.b stays the Fix B image's pose (step 4 and Compare read it)
  renderDetection(pose.live, lmB, outB);
  renderRobust(lmB, lmM, outB);
}

// change: ask for a redraw (main.js)
export function initConceptsB(change) {
  onChange = change;
  $$("#nnPick button").forEach(b => b.addEventListener("click", () => { net = b.dataset.net; setChips("#nnPick", "net", net); onChange(); }));
  $$("#detPick button").forEach(b => b.addEventListener("click", () => { which = b.dataset.img; setChips("#detPick", "img", which); onChange(); }));
  $("#thB").addEventListener("input", () => { $("#thBOut").textContent = (+$("#thB").value).toFixed(2); onChange(); });
}
