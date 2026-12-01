// Intro: a full-screen webcam with the pose skeleton on top, asking you to swing an arm.
// Once the frame is both moving fast and visibly blurred, it freezes on that frame, rings the
// blurred hand (or foot), then fades in two lines of text. The Skip button stays in the lower
// right the whole time and becomes "Into Blur Lab". It can be replayed from the lab.
//
// runIntro(stream?) resolves when the intro closes, with { stream }: a promise of the camera
// stream it used (or null if there is none), so the lab can keep using the same camera.
// Pass the lab's live camera stream to reuse it instead of asking for the camera again.
import { $, clamp, toGray, drawMirrored, shutter, FrameAverager, exposureMs } from "./util.js";
import { detect, drawSkeleton } from "./pose.js";
import { SHUTTER_OFF_LABEL } from "./ui.js";

const COLS = 5, ROWS = 4;          // same 4×5 grid as Fix A
const AW = 160;                    // analysis width, in px
const WARMUP_MS = 1500;            // let auto-exposure settle before anything can trigger
const STILL = 0.15;                // below this motion, a patch updates its sharpness baseline
const MOTION_HIGH = 0.6;           // a patch moving this fast...
const BLUR_HIGH = 0.2;             // ...whose sharpness also fell 20% below its baseline
const TEXTURE_MIN = 12;            // patches plainer than this (blank wall, dark shirt) can't show a
                                   // sharpness drop, so there motion alone counts
const MOTION_HIGH_SLOW = 0.4;      // with slow shutter on, averaging guarantees moving things
                                   // ghost, so less speed is needed and blur needn't be checked
const MOTION_EXTREME = 0.9;        // or motion this high anywhere, blur or not
const HITS_NEEDED = 2;             // consecutive frames that must pass
const READ_AT = 1400, LINE1_AT = 1600, LINE2_AT = 4600;   // ms after the freeze

// Extremities that can be highlighted: the tip landmark and the joint before it.
const LIMBS = [
  { tip: 15, joint: 13, name: "hand" }, { tip: 16, joint: 14, name: "hand" },
  { tip: 27, joint: 25, name: "foot" }, { tip: 28, joint: 26, name: "foot" },
];
const SEEN_MS = 700;               // how long a last-known extremity position stays usable

const MESSAGES = {
  waiting: "Allow camera access to begin",
  live: "Swing your arm fast to blur the frame",
  error: "No camera available. Skip ahead to use a video file instead.",
};

const averager = new FrameAverager();
let runId = 0;                     // so a closing run's hide timer can't hide a newer run
const inFrame = p => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;

export function runIntro(existing = null) {
  const root = $("#intro"), canvas = $("#introCanvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
  const prompt = $("#introPrompt"), skip = $("#introSkip");
  const lines = [$("#introLine1"), $("#introLine2")];
  const focus = $("#introFocus"), focusLabel = $("#introFocusLabel");
  const shutterWrap = $("#introShutterWrap"), shutterBox = $("#introShutter"), shutterText = $("#introShutterLabel");
  const ana = document.createElement("canvas"), actx = ana.getContext("2d", { willReadFrequently: true });
  const video = document.createElement("video"); video.muted = true; video.playsInline = true;
  const lab = [...document.body.children].filter(el => el !== root && el.tagName !== "SCRIPT");
  const ac = new AbortController(), on = (el, ev, fn) => el.addEventListener(ev, fn, { signal: ac.signal });

  const energy = new Float32Array(COLS * ROWS), base = new Float32Array(COLS * ROWS);
  let diffMap = null;                // per-pixel motion (smoothed |frame difference|), for the highlight
  const lastSeen = {};
  let state = "waiting", raf = 0, timers = [], lastTime = -1, startT = 0, hits = 0, prev = null, AH = 120;
  let lm = null, focusAt = null;
  let resolveDone;
  const done = new Promise(r => { resolveDone = r; });
  const myRun = ++runId;

  // ---------- reset the overlay (it may be a replay) ----------
  if (root.hidden) { root.hidden = false; root.className = "intro leaving"; void root.offsetWidth; }
  root.className = "intro";
  lines.forEach(l => l.classList.remove("show"));
  skip.textContent = "Skip"; skip.classList.remove("ready");
  focus.hidden = true; shutterWrap.hidden = true;
  prompt.textContent = MESSAGES.waiting;
  averager.reset();
  lab.forEach(el => { el.inert = true; });
  document.documentElement.classList.add("intro-open");

  // ---------- camera ----------
  const reuse = existing && existing.getVideoTracks().some(t => t.readyState === "live");
  const streamPromise = (reuse ? Promise.resolve(existing)
    : navigator.mediaDevices?.getUserMedia
      ? navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" }, audio: false })
      : Promise.reject(new Error("Camera API unavailable"))
  ).then(
    s => { if (state === "waiting") start(s); return s; },
    () => { if (state === "waiting") prompt.textContent = MESSAGES.error; return null; }
  );

  async function start(s) {
    video.srcObject = s;
    try { await video.play(); } catch { prompt.textContent = MESSAGES.error; return; }
    if (state !== "waiting") return;
    const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
    canvas.width = Math.min(960, vw); canvas.height = Math.round(canvas.width * vh / vw);
    AH = Math.max(ROWS * 3, Math.round(AW * canvas.height / canvas.width));
    ana.width = AW; ana.height = AH; diffMap = new Float32Array(AW * AH);
    state = "live"; startT = performance.now();
    prompt.textContent = MESSAGES.live; root.classList.add("live");
    shutterWrap.hidden = false; syncShutter();
    nextFrame(tick);
  }

  // ---------- slow shutter switch ----------
  function syncShutter() {
    shutterBox.checked = shutter.on;
    shutterText.textContent = shutter.on ? `Slow shutter on: ${exposureMs(shutter.n)} ms exposure` : SHUTTER_OFF_LABEL;
  }
  on(shutterBox, "change", () => {
    shutter.on = shutterBox.checked; syncShutter();
    hits = 0; base.fill(0);   // re-learn each patch's "sharp" baseline for the new exposure
  });

  // ---------- per-frame work ----------
  // Run once per new camera frame. On a live stream, currentTime advances with the clock rather
  // than per frame, so a plain rAF loop on a 60 Hz screen would analyze each 30 fps frame twice
  // and see zero motion every other time.
  const nextFrame = video.requestVideoFrameCallback
    ? cb => video.requestVideoFrameCallback(cb)
    : cb => { raf = requestAnimationFrame(cb); };

  function tick() {
    if (state !== "live") return;
    nextFrame(tick);
    if (video.readyState < 2 || video.currentTime === lastTime) return;
    lastTime = video.currentTime;
    const cw = canvas.width, ch = canvas.height, now = performance.now();
    drawMirrored(ctx, video, cw, ch, true);
    const gray = () => { actx.drawImage(canvas, 0, 0, AW, AH); return toGray(actx.getImageData(0, 0, AW, AH).data); };
    const raw = gray();                    // motion is measured on the raw frames
    averager.push(ctx, cw, ch);
    let shown = raw;                       // blur is measured on what's on screen
    if (shutter.on) { averager.render(ctx, cw, ch, shutter.n); shown = gray(); }
    lm = detect("live", canvas);           // the pose model sees what's on screen too
    remember(lm, now);
    drawSkeleton(ctx, lm, cw, ch);
    if (prev) {
      const high = measure(raw, prev, shown) && now - startT > WARMUP_MS;
      hits = high ? hits + 1 : 0;
      if (hits >= HITS_NEEDED) freeze();   // the canvas still holds the blurred frame
    }
    prev = raw;
  }

  // Per patch: motion = smoothed mean difference between raw frames (same scale as the lab's
  // "Motion in frame"), sharpness = mean absolute Laplacian of the shown image. Blur = how far
  // sharpness fell below the patch's baseline, learned while the patch is still.
  // True when some patch is fast and blurred (or too plain to judge, or slow shutter is on),
  // or when motion anywhere is extreme.
  function measure(g, p, s) {
    let top = 0, blurred = false;
    const need = shutter.on ? MOTION_HIGH_SLOW : MOTION_HIGH;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      const x0 = Math.max(1, Math.floor(c * AW / COLS)), x1 = Math.min(AW - 1, Math.floor((c + 1) * AW / COLS));
      const y0 = Math.max(1, Math.floor(r * AH / ROWS)), y1 = Math.min(AH - 1, Math.floor((r + 1) * AH / ROWS));
      let diff = 0, lap = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const k = y * AW + x, d = Math.abs(g[k] - p[k]);
        diff += d; diffMap[k] = 0.5 * diffMap[k] + 0.5 * d;
        lap += Math.abs(4 * s[k] - s[k - 1] - s[k + 1] - s[k - AW] - s[k + AW]);
      }
      const n = (x1 - x0) * (y1 - y0);
      energy[i] = 0.6 * diff / (n * 255) + 0.4 * energy[i];
      const motion = Math.min(1, energy[i] * 6), sharp = lap / n;
      if (motion < STILL) base[i] = base[i] ? 0.9 * base[i] + 0.1 * sharp : sharp;
      const blur = base[i] ? clamp(1 - sharp / base[i], 0, 1) : 0;
      const blurOk = shutter.on || blur > BLUR_HIGH || base[i] < TEXTURE_MIN;
      if (motion > need && blurOk) blurred = true;
      top = Math.max(top, motion);
    }
    return blurred || top > MOTION_EXTREME;
  }

  // Keep where each extremity was last seen clearly: a fast hand is often lost exactly
  // on the frame that triggers the freeze.
  function remember(lm, now) {
    if (!lm) return;
    for (const { tip } of LIMBS) {
      const p = lm[tip];
      if (p && (p.visibility ?? 0) > 0.5 && inFrame(p)) lastSeen[tip] = { x: p.x, y: p.y, t: now };
    }
  }

  // ---------- freeze, highlight, text ----------
  function freeze() {
    state = "frozen";
    root.classList.add("frozen");
    highlight();
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    later(() => root.classList.add("reading"), READ_AT);
    later(() => lines[0].classList.add("show"), LINE1_AT);
    later(() => {
      lines[1].classList.add("show");
      skip.textContent = "Into Blur Lab"; skip.classList.add("ready");
      skip.focus({ preventScroll: true });
    }, LINE2_AT);
  }

  // Motion (same 0–1 scale as the trigger) in a window around a normalized point.
  function motionNear(pt, radius = Math.round(AW * 0.07)) {
    const cx = Math.round(pt.x * AW), cy = Math.round(pt.y * AH);
    let sum = 0, n = 0;
    for (let y = Math.max(0, cy - radius); y <= Math.min(AH - 1, cy + radius); y++)
      for (let x = Math.max(0, cx - radius); x <= Math.min(AW - 1, cx + radius); x++) { sum += diffMap[y * AW + x]; n++; }
    return n ? Math.min(1, sum / (n * 255) * 6) : 0;
  }
  // Centre of the strongest motion in the frame, for when no hand or foot is near it.
  function motionCentre() {
    let max = 0;
    for (let k = 0; k < diffMap.length; k++) if (diffMap[k] > max) max = diffMap[k];
    let sx = 0, sy = 0, sw = 0;
    for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
      const d = diffMap[y * AW + x]; if (d < max * 0.5) continue;
      sx += x * d; sy += y * d; sw += d;
    }
    return sw ? { x: (sx / sw + 0.5) / AW, y: (sy / sw + 0.5) / AH } : { x: 0.5, y: 0.5 };
  }

  // Ring the hand or foot with the most motion around it.
  // The labels say "hand"/"foot" without a side, because the image is mirrored.
  function highlight() {
    const cw = canvas.width, ch = canvas.height, now = performance.now();
    let best = null;
    for (const limb of LIMBS) {
      const p = lm?.[limb.tip], seen = lastSeen[limb.tip];
      const vis = p && inFrame(p) ? (p.visibility ?? 0) : 0;
      const pt = vis > 0.2 ? p : seen && now - seen.t < SEEN_MS ? seen : null;
      if (!pt) continue;
      const score = motionNear(pt);
      if (!best || score > best.score) best = { limb, pt, score, vis };
    }
    let x, y, text;
    if (best && best.score > 0.2) {
      x = best.pt.x * cw; y = best.pt.y * ch;
      const status = best.vis >= 0.55 ? "" : best.vis > 0.2 ? " · tracker unsure" : " · tracker lost it";
      text = `Blurred ${best.limb.name}${status}`;
      const j = lm?.[best.limb.joint];
      if (best.vis > 0.2 && j && (j.visibility ?? 0) > 0.2) {   // paint the limb segment amber
        ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = "#FFB52E"; ctx.lineWidth = 10;
        ctx.beginPath(); ctx.moveTo(j.x * cw, j.y * ch); ctx.lineTo(x, y); ctx.stroke(); ctx.restore();
      }
    } else {
      const c = motionCentre();
      x = c.x * cw; y = c.y * ch;
      text = "Motion blur";
    }
    focusAt = { x, y }; focusLabel.textContent = text; focus.hidden = false;
    placeFocus();
  }
  // Map canvas coordinates to the screen, matching the canvas's object-fit: cover.
  function placeFocus() {
    if (!focusAt) return;
    const W = root.clientWidth, H = root.clientHeight, cw = canvas.width, ch = canvas.height;
    const s = Math.max(W / cw, H / ch), ox = (W - cw * s) / 2, oy = (H - ch * s) / 2;
    focus.style.left = ox + focusAt.x * s + "px"; focus.style.top = oy + focusAt.y * s + "px";
    focus.style.setProperty("--d", Math.round(Math.min(cw, ch) * 0.22 * s) + "px");
  }
  on(window, "resize", placeFocus);

  // ---------- close ----------
  function finish() {
    if (state === "done") return;
    state = "done"; cancelAnimationFrame(raf); timers.forEach(clearTimeout); ac.abort();
    video.pause(); video.srcObject = null;    // the stream itself keeps running for the lab
    lab.forEach(el => { el.inert = false; });
    document.documentElement.classList.remove("intro-open");
    document.activeElement?.blur();           // so space freezes the lab instead of pressing a button
    root.classList.add("leaving");
    setTimeout(() => { if (runId === myRun) { root.hidden = true; focus.hidden = true; } }, 500);
    resolveDone({ stream: streamPromise });
  }
  on(skip, "click", finish);
  on(document, "keydown", e => { if (e.key === "Escape") finish(); });
  return done;
}
