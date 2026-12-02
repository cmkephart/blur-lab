// Panel UI: sliders and their readouts, the tracking verdict, the slip counter,
// both papers' Table 2 charts, the walk-throughs, and warnings.
import { $, $$, clamp, shutter, exposureMs } from "./util.js";
import { pose, vis, LEFT, RIGHT } from "./pose.js";

let walkA = 1;   // Fix A walk-through step, 1–4
let walkB = 1;   // Fix B walk-through step, 1–4

// ---------- current settings (read live from the sliders) ----------
export const controls = {
  get stepA() { return walkA; },
  get stepB() { return walkB; },
  get nPatch() { return +$("#nPatch").value; },
  get nPass() { return +$("#nPass").value; },
  get len() { return +$("#len").value; },
  // radians when "Fixed angle" is chosen, null when each patch follows its own motion
  get fixedAngle() { return $("#dirMode").value === "fixed" ? (+$("#angle").value) * Math.PI / 180 : null; },
  get showHeat() { return $("#showHeat").checked; },
  get poseOnA() { return $("#poseOnA").checked; },
  get evThr() { return +$("#evThr").value; },
  get bSteps() { return +$("#bSteps").value; },
  get bStrength() { return +$("#bStrength").value; },
  get showFlow() { return $("#showFlow").checked; },
  get poseOnB() { return $("#poseOnB").checked; },
};

// ---------- verdict ----------
export function setVerdict(cls, word, sub) {
  const v = $("#verdict"); if (v.textContent !== word) v.textContent = word;
  v.className = "verdict " + cls; $("#verdictSub").textContent = sub;
}
export function showPoseState(state, hasSource) {
  if (state === "loading") setVerdict("none", "Loading", "Downloading the pose model (about 5 MB)…");
  else if (state === "failed") setVerdict("none", "No model", "The pose model didn’t load. Check your connection and reload. The blur tools in steps 2 to 4 still work.");
  else if (state === "ready" && !hasSource) setVerdict("none", "Waiting", "Start the camera to begin.");
}

// ---------- tracking readout and slip counter (step 1) ----------
let lEma = 0, rEma = 0, slips = 0, lastSlip = 0, prevWrists = null, lastLevel = "none";
export function updateTracking(motion) {
  $("#mBar").style.width = (motion * 100).toFixed(0) + "%"; $("#mVal").textContent = motion > 0.5 ? "high" : motion > 0.2 ? "some" : "low";
  if (pose.state !== "ready") return;
  const lm = pose.live;
  if (!lm) {
    lEma *= 0.8; rEma *= 0.8; paintArms();
    if (lastLevel !== "none" && lastLevel !== "lost" && motion > 0.3) countSlip();
    lastLevel = "none"; setVerdict("none", "No one in view", "Step back so your upper body and both arms are visible.");
    prevWrists = null; return;
  }
  const l = vis(lm, LEFT), r = vis(lm, RIGHT);
  lEma = 0.5 * l + 0.5 * lEma; rEma = 0.5 * r + 0.5 * rEma; paintArms();
  const wr = [lm[15], lm[16]];
  let jumped = false;
  if (prevWrists) for (let k = 0; k < 2; k++) if (Math.hypot(wr[k].x - prevWrists[k].x, wr[k].y - prevWrists[k].y) > 0.18) jumped = true;
  prevWrists = wr.map(p => ({ x: p.x, y: p.y }));
  const worst = Math.min(lEma, rEma);
  const level = worst > 0.8 ? "ok" : worst > 0.55 ? "slip" : "lost";
  if ((level !== "ok" && lastLevel === "ok") || (jumped && motion > 0.25)) countSlip();
  lastLevel = level;
  if (level === "ok") setVerdict("ok", "Locked on", motion > 0.4 ? "Holding on through the motion. Try swinging faster." : "Every joint tracked. Now swing an arm as fast as you can.");
  else if (level === "slip") setVerdict("slip", "Slipping", "The tracker is unsure where your arm is.");
  else setVerdict("lost", "Lost you", "Your arm smeared too much to track. A pitcher’s arm does this on TV footage.");
}
function paintArms() {
  for (const [v, bar, val] of [[lEma, "#lBar", "#lVal"], [rEma, "#rBar", "#rVal"]]) {
    $(bar).style.width = (v * 100).toFixed(0) + "%"; $(val).textContent = (v * 100).toFixed(0) + "%";
  }
}
function countSlip() { const now = performance.now(); if (now - lastSlip > 600) { slips++; lastSlip = now; $("#slipCount").textContent = slips; } }

// ---------- step 3 readout ----------
// Events per second, refreshed at most twice a second so it can be read (e.g. "48.2K").
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
let rateShownAt = 0;
export function showEventStats({ rate }) {
  const now = performance.now(); if (now - rateShownAt < 500) return;
  rateShownAt = now; $("#evRate").textContent = compact.format(rate);
}

// ---------- the paper's Table 2: loss by number of stacked blur filters ----------
const TABLE2 = [1.15, 0.68, 0.55, 1.43, 2.28, 3.44];
function drawAblation(sel) {
  const svg = $("#ablation"), max = 3.6, bw = 36, gap = 14, x0 = 22, base = 96, hMax = 80;
  let s = `<line x1="${x0 - 6}" y1="${base}" x2="316" y2="${base}" stroke="currentColor" stroke-opacity=".25"/>`;
  TABLE2.forEach((v, i) => {
    const h = v / max * hMax, x = x0 + i * (bw + gap), active = i === sel;
    const fill = i >= 3 ? "var(--lost)" : i === 2 ? "var(--ok)" : "var(--muted)";
    s += `<rect x="${x}" y="${base - h}" width="${bw}" height="${h}" rx="3" fill="${fill}" opacity="${active ? 1 : 0.35}"/>`;
    s += `<text x="${x + bw / 2}" y="${base - h - 4}" text-anchor="middle">${v.toFixed(2)}</text>`;
    s += `<text x="${x + bw / 2}" y="${base + 14}" text-anchor="middle">${i}</text>`;
  });
  svg.innerHTML = s;
}

// ---------- Fix A walk-through ----------
// Each step shows one stage of Fix A on the canvases, with its narration in the panel.
// Controls marked data-from="n" appear from step n on, so step 4 shows them all.
let onWalk = () => {};
export function setWalkA(n) {
  walkA = clamp(n, 1, 4);
  $$("#walkA [data-step]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.step === walkA)));
  $$("#walkSay [data-step]").forEach(d => { d.hidden = +d.dataset.step !== walkA; });
  $$('[data-panel="flow"] [data-from]').forEach(el => { el.hidden = walkA < +el.dataset.from; });
  $("#walkBack").disabled = $("#barBack").disabled = walkA === 1;
  $("#walkNext").disabled = $("#barNext").disabled = walkA === 4;
  const title = $(`#walkA [data-step="${walkA}"]`).textContent.replace(/^\d/, "").trim();   // drop the step number
  $("#barLabel").textContent = `Step ${walkA} of 4 · ${title}`;
  onWalk();
}
export const stepWalkA = delta => setWalkA(walkA + delta);
// onStep fires after every step change, so the view can update its captions and redraw.
export function initWalkA(onStep) {
  $$("#walkA button").forEach(b => b.addEventListener("click", () => setWalkA(+b.dataset.step)));
  $$("#walkBack, #barBack").forEach(b => b.addEventListener("click", () => stepWalkA(-1)));
  $$("#walkNext, #barNext").forEach(b => b.addEventListener("click", () => stepWalkA(1)));
  // Mouse clicks don't move focus to these buttons, so space still freezes right after a click.
  $$("#walkA button, #walkBack, #walkNext, #barBack, #barNext").forEach(b => b.addEventListener("mousedown", e => e.preventDefault()));
  setWalkA(1);
  onWalk = onStep;
}

// ---------- Fix B walk-through ----------
// The same pattern as Fix A's: each step changes what the canvases show and which text and
// controls the panel shows.
let onWalkB = () => {};
export function setWalkB(n) {
  walkB = clamp(n, 1, 4);
  $$("#walkB [data-step]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.step === walkB)));
  $$("#walkSayB [data-step]").forEach(d => { d.hidden = +d.dataset.step !== walkB; });
  $$('[data-panel="event"] [data-from]').forEach(el => { el.hidden = walkB < +el.dataset.from; });
  $("#walkBackB").disabled = $("#barBackB").disabled = walkB === 1;
  $("#walkNextB").disabled = $("#barNextB").disabled = walkB === 4;
  const title = $(`#walkB [data-step="${walkB}"]`).textContent.replace(/^\d/, "").trim();   // drop the step number
  $("#barLabelB").textContent = `Step ${walkB} of 4 · ${title}`;
  onWalkB();
}
export const stepWalkB = delta => setWalkB(walkB + delta);
export function initWalkB(onStep) {
  $$("#walkB button").forEach(b => b.addEventListener("click", () => setWalkB(+b.dataset.step)));
  $$("#walkBackB, #barBackB").forEach(b => b.addEventListener("click", () => stepWalkB(-1)));
  $$("#walkNextB, #barNextB").forEach(b => b.addEventListener("click", () => stepWalkB(1)));
  // Mouse clicks don't move focus to these buttons, so space still freezes right after a click.
  $$("#walkB button, #walkBackB, #walkNextB, #barBackB, #barNextB").forEach(b => b.addEventListener("mousedown", e => e.preventDefault()));
  setWalkB(1);
  onWalkB = onStep;
}

// ---------- the Fix B paper's Table 2: blurry-image accuracy as each piece is added ----------
// mAP on EHPT-XC's blurry test images: rows A, B, D and E of Kim, Cho & Yoon's Table 2, plus
// the image+event model trained with hand labels on blurry images (Table 1) as a reference.
const TABLE2B = [37.5, 40.4, 50.4, 51.6];
const STAGES_B = ["none", "fake blur", "+ student", "+ check"];
const STAGES_B_OUT = ["none", "fake blur", "fake blur, student", "all 3"];
const ORACLE_B = 54.2;
function drawStagesB(sel) {
  const svg = $("#stagesB"), max = 60, bw = 48, gap = 26, x0 = 26, base = 104, hMax = 84, y = v => base - v / max * hMax;
  let s = `<line x1="${x0 - 6}" y1="${base}" x2="316" y2="${base}" stroke="currentColor" stroke-opacity=".25"/>`;
  TABLE2B.forEach((v, i) => {
    const x = x0 + i * (bw + gap), o = i <= sel ? 1 : 0.3;
    s += `<rect x="${x}" y="${y(v)}" width="${bw}" height="${base - y(v)}" rx="3" fill="${i ? "var(--b)" : "var(--muted)"}" opacity="${o}"/>`;
    // values sit inside the bars, so the dashed reference line can't cross them
    s += `<text x="${x + bw / 2}" y="${y(v) + 15}" text-anchor="middle" style="fill: var(--bg)" opacity="${o}">${v.toFixed(1)}</text>`;
    s += `<text x="${x + bw / 2}" y="${base + 14}" text-anchor="middle">${STAGES_B[i]}</text>`;
  });
  s += `<line x1="${x0 - 6}" y1="${y(ORACLE_B)}" x2="316" y2="${y(ORACLE_B)}" stroke="var(--ok)" stroke-width="1.5" stroke-dasharray="5 4"/>`;
  s += `<text x="${x0 - 6}" y="${y(ORACLE_B) - 4}">${ORACLE_B} hand labels</text>`;
  svg.innerHTML = s;
}

// ---------- slow shutter ----------
export const SHUTTER_OFF_LABEL = "Not fast enough? Try the slow shutter mode!";
// Reflect the shared shutter state in the lab (button, slider, hint, badge).
export function syncShutterUI() {
  const { on, n } = shutter;
  $("#shutterSwitch").checked = on;
  $("#shutterLabel").textContent = on ? "Slow shutter on" : SHUTTER_OFF_LABEL;
  $("#shutterCtl").hidden = !on;
  $("#shutterN").value = n; $("#shutterNOut").textContent = n;
  const hint = $("#shutterHint"); hint.hidden = !on;
  hint.textContent = `Each image is now the average of the last ${n} frames: about ${exposureMs(n)} ms of exposure instead of ${exposureMs(1)} ms. A longer exposure is what makes moving things blur. A fast swing shows up as overlapping ghost copies of your arm.`;
  const badge = $("#shutterBadge"); badge.hidden = !on; badge.textContent = `Slow shutter · ${n} frames`;
}
export function initShutterUI(onChange) {
  $("#shutterSwitch").addEventListener("change", e => { shutter.on = e.target.checked; syncShutterUI(); onChange(); });
  $("#shutterN").addEventListener("input", e => { shutter.n = +e.target.value; syncShutterUI(); onChange(); });
  syncShutterUI();
}

// ---------- wiring ----------
// Set a slider and fire its input event, so its readout, the chart and the view all update.
export const setRange = (id, v) => { const i = $("#" + id); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); };

// onChange fires whenever any panel setting changes, so the view can redraw.
export function initUI(onChange) {
  for (const el of [$("aside"), $("#trainCard"), $("#trainCardB")]) {   // the panel, and the step 4 cards in the stage
    el.addEventListener("input", onChange);
    el.addEventListener("change", onChange);
  }

  const bindOut = (id, fmt, after) => { const i = $("#" + id), o = $("#" + id + "Out"); const f = () => { o.textContent = fmt(i.value); after && after(+i.value); }; i.addEventListener("input", f); f(); };
  bindOut("nPatch", v => v);
  bindOut("nPass", v => v, v => { $("#tooMuch").hidden = v < 3; drawAblation(v); });
  bindOut("len", v => v + " px"); bindOut("angle", v => v + "°");
  bindOut("evThr", v => (+v).toFixed(2));
  bindOut("bSteps", v => 2 * v + 1);
  bindOut("bStrength", v => (+v).toFixed(1) + "×");
  bindOut("bStage", v => STAGES_B_OUT[v], drawStagesB);
  $("#dirMode").addEventListener("change", e => { $("#angleCtl").hidden = e.target.value !== "fixed"; });

  $("#paperBtn").addEventListener("click", () => { setRange("nPatch", 3); setRange("nPass", 2); });
  $("#paperBtnB").addEventListener("click", () => { setRange("bSteps", 5); setRange("bStrength", 1); });
  $("#resetBtn").addEventListener("click", () => { slips = 0; $("#slipCount").textContent = "0"; });
}
