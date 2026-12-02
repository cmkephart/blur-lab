// Intro: a full-screen webcam with the pose skeleton on top, asking you to swing an arm.
// Once the frame is both moving fast and visibly blurred, it freezes on that frame, rings the
// blurred hand (or foot), then fades in six lines of text down the sides of the frame, each
// narrated by a pre-recorded voice. The Skip button stays in the lower right the whole time and
// becomes "Into Blur Lab". It can be replayed from the lab.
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
const SLOW_MOTION = 0.6;           // with slow shutter on, the motion needed is SLOW_MOTION / N.
                                   // Motion is measured on the averaged frames, and consecutive
                                   // averages differ by (newest − oldest frame) / N, so motion reads
                                   // ~N× lower (measured: median 0.35 → 0.11 at N = 4). Averaging
                                   // also guarantees moving things ghost, so blur needn't be checked.
const MOTION_EXTREME = 0.9;        // or motion this high anywhere, blur or not
const HITS_NEEDED = 2;             // consecutive frames that must pass
const READ_AT = 1400, LINES_AT = 1600;   // ms after the freeze: edges darken, then the first line
const LINE_GAP = 450;              // pause after each line's narration before the next fades in
const MS_PER_WORD = 330;           // without narration, each line stays this long per word (min 2.4 s)

// Extremities that can be highlighted: the tip landmark and the joint before it.
const LIMBS = [
  { tip: 15, joint: 13, name: "hand" }, { tip: 16, joint: 14, name: "hand" },
  { tip: 27, joint: 25, name: "foot" }, { tip: 28, joint: 26, name: "foot" },
];
const SEEN_MS = 700;               // how long a last-known extremity position stays usable
const LIMB_MOTION = 0.2;           // motion near a hand/foot needed to name it (÷ N with slow shutter)

const MESSAGES = {
  waiting: "Allow camera access to begin",
  live: "Swing your arm fast to blur the frame",
  error: "No camera available. Skip ahead to use a video file instead.",
};

const averager = new FrameAverager();
let voiceWanted = true;            // narration on unless the viewer turns it off (kept across replays)

// ---------- narration clips ----------
// Recorded ahead of time with a neural voice by tools/make_narration.py (demo/audio/). Each clip
// is fetched once into memory so it starts instantly. The manifest stores the text each clip
// says; a clip whose text no longer matches its line on the page is skipped, not played.
const norm = s => s.replace(/\s+/g, " ").trim();
const player = new Audio();        // one element for every clip (iOS unlocks elements one at a time)
let clips = null;                  // [{ text, url }] once loaded; stays null if the files are missing
const clipsReady = fetch("audio/narration.json")
  .then(r => (r.ok ? r.json() : null))
  .then(async m => {
    if (!m?.lines?.length) return;
    clips = await Promise.all(m.lines.map(async l => {
      const r = await fetch("audio/" + l.file);
      if (!r.ok) throw new Error(`audio/${l.file}: ${r.status}`);
      return { text: norm(l.text), url: URL.createObjectURL(await r.blob()) };
    }));
  })
  .catch(err => { clips = null; console.warn("Narration audio unavailable; lines will play silently.", err); });
const warned = new Set();
function warnStale(i) {
  if (warned.has(i)) return; warned.add(i);
  console.warn(`Narration clip ${i + 1} was recorded for different text. Run: uv run tools/make_narration.py`);
}
// iOS Safari only lets an element play with sound after it has played during a tap or key
// press, so the first such gesture plays it briefly, muted. (Other browsers don't need this.)
let unlocked = false;
let current = null;                // finishes the clip that's playing, if any (one intro runs at a time)
function unlockPlayer() {
  if (unlocked || !clips || current) return;
  unlocked = true; player.muted = true; player.src = clips[0].url;
  // if a real line started meanwhile, leave it playing (narrate() unmutes it)
  player.play().then(() => { if (!current) player.pause(); }).catch(() => {})
    .finally(() => { if (!current) player.muted = false; });
}
let runId = 0;                     // so a closing run's hide timer can't hide a newer run
const inFrame = p => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;

export function runIntro(existing = null) {
  const root = $("#intro"), canvas = $("#introCanvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
  const prompt = $("#introPrompt"), skip = $("#introSkip");
  const lines = [...root.querySelectorAll(".intro-line")];   // shown and narrated in this order
  const voiceBtn = $("#introVoice"), voiceLabel = $("#introVoiceLabel");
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
  lines.forEach(l => l.classList.remove("show", "past"));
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
    // the image changes character: re-learn each patch's "sharp" baseline and don't compare
    // across the switch (that difference isn't motion)
    hits = 0; base.fill(0); prev = null;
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
    averager.push(ctx, cw, ch);
    if (shutter.on) averager.render(ctx, cw, ch, shutter.n);
    // From here on everything reads the frame AFTER the blur: motion, sharpness, pose, highlight.
    actx.drawImage(canvas, 0, 0, AW, AH);
    const shown = toGray(actx.getImageData(0, 0, AW, AH).data);
    lm = detect("live", canvas);
    remember(lm, now);
    drawSkeleton(ctx, lm, cw, ch);
    if (prev) {
      const high = measure(shown, prev) && now - startT > WARMUP_MS;
      hits = high ? hits + 1 : 0;
      if (hits >= HITS_NEEDED) freeze();   // the canvas still holds the blurred frame
    }
    prev = shown;
  }

  // Per patch, on the shown (blurred) frames: motion = smoothed mean difference between
  // consecutive frames (same scale as the lab's "Motion in frame"), sharpness = mean absolute
  // Laplacian. Blur = how far sharpness fell below the patch's baseline, learned while the
  // patch is still. True when some patch is fast and blurred (or too plain to judge, or slow
  // shutter is on), or when motion anywhere is extreme.
  function measure(g, p) {
    let top = 0, blurred = false;
    const need = shutter.on ? SLOW_MOTION / shutter.n : MOTION_HIGH;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      const x0 = Math.max(1, Math.floor(c * AW / COLS)), x1 = Math.min(AW - 1, Math.floor((c + 1) * AW / COLS));
      const y0 = Math.max(1, Math.floor(r * AH / ROWS)), y1 = Math.min(AH - 1, Math.floor((r + 1) * AH / ROWS));
      let diff = 0, lap = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const k = y * AW + x, d = Math.abs(g[k] - p[k]);
        diff += d; diffMap[k] = 0.5 * diffMap[k] + 0.5 * d;
        lap += Math.abs(4 * g[k] - g[k - 1] - g[k + 1] - g[k - AW] - g[k + AW]);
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
  const sleep = ms => new Promise(r => timers.push(setTimeout(r, ms)));
  function freeze() {
    state = "frozen";
    root.classList.add("frozen");
    highlight();
    sleep(READ_AT).then(() => { if (state === "frozen") root.classList.add("reading"); });
    sleep(LINES_AT).then(playLines);
  }
  // Each line fades in and is narrated; the next one starts when the narration ends
  // (or after a reading-time pause when narration is off or not allowed yet).
  // The Skip button turns into "Into Blur Lab" as the last line appears.
  async function playLines() {
    for (let i = 0; i < lines.length; i++) {
      if (state !== "frozen") return;
      lines.forEach((l, j) => l.classList.toggle("past", j < i));
      lines[i].classList.add("show");
      if (i === lines.length - 1) {
        skip.textContent = "Into Blur Lab"; skip.classList.add("ready");
        skip.focus({ preventScroll: true });
      }
      await narrate(i, lines[i].textContent);
      if (i < lines.length - 1) await sleep(LINE_GAP);
    }
  }

  // ---------- narration (pre-rendered clips, see the top of this file) ----------
  // Browsers only allow audio with sound after the viewer has clicked or pressed a key on the
  // page (allowing the camera doesn't count), so until then the button asks for a click.
  const activated = () => !navigator.userActivation || navigator.userActivation.hasBeenActive;
  function syncVoice() {
    voiceBtn.hidden = !clips;
    const st = !voiceWanted ? "off" : activated() ? "on" : "locked";
    voiceBtn.dataset.state = st; voiceBtn.setAttribute("aria-pressed", String(st === "on"));
    voiceLabel.textContent = st === "on" ? "Narration on" : st === "off" ? "Narration off" : "Click for narration";
  }
  // Play line i's clip and resolve when it ends. Without a usable clip (narration off, no click
  // yet, files missing, or a clip recorded for different wording) wait the line's reading time.
  function narrate(i, text) {
    const readMs = Math.max(2400, norm(text).split(" ").length * MS_PER_WORD);
    const clip = clips?.[i];
    if (clip && clip.text !== norm(text)) warnStale(i);
    if (!voiceWanted || !activated() || !clip || clip.text !== norm(text)) return sleep(readMs);
    return new Promise(resolve => {
      let settled = false;
      const done = () => {
        if (settled) return; settled = true; current = null;
        player.onended = player.onerror = null; resolve();
      };
      current = done;
      player.onended = done; player.onerror = done;
      player.src = clip.url; player.currentTime = 0; player.muted = false;
      player.play().catch(() => { if (!settled) sleep(readMs).then(done); });   // blocked: keep reading pace
      timers.push(setTimeout(done, readMs * 3 + 4000));   // in case "ended" never arrives
    });
  }
  function stopNarration() { player.pause(); current?.(); }
  on(voiceBtn, "click", () => {
    unlockPlayer();
    // the click itself unlocks audio, so a "Click for narration" press just turns it on
    if (voiceBtn.dataset.state === "locked") voiceWanted = true;
    else { voiceWanted = !voiceWanted; if (!voiceWanted) stopNarration(); }
    syncVoice();
  });
  // any other click or key press also unlocks narration (the button handles its own clicks,
  // and must see the pre-click state to tell "unlock" from "turn off")
  on(document, "pointerdown", e => { if (!voiceBtn.contains(e.target)) { unlockPlayer(); setTimeout(syncVoice); } });
  on(document, "keydown", e => { if (!voiceBtn.contains(e.target)) { unlockPlayer(); setTimeout(syncVoice); } });
  clipsReady.then(syncVoice);
  syncVoice();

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
    const minScore = shutter.on ? LIMB_MOTION / shutter.n : LIMB_MOTION;   // same N-fold scaling as the trigger
    if (best && best.score > minScore) {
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
    stopNarration();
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
