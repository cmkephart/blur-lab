// Guided tour of Fix A, spoken and captioned. It works on whatever is playing (the camera,
// an uploaded video or the pitcher clip): it freezes a moment of fast motion, then walks
// through the four steps, quoting that frame's own numbers. Facts and figures come from
// Bright, Chen & Zelek, MMSports '23 (arXiv 2309.01010). Captions always show, so the tour
// still gets its message across with the voice off or where the browser has no speech.
import { $, $$ } from "./util.js";
import { motionLevel, motionRaw, frameMoved, topPatches, patchInfo } from "./fixA.js";
import { pose, armScore } from "./pose.js";
import { setWalkA, setRange } from "./ui.js";

const TRIGGER = 0.5;     // "Motion in frame" level that counts as a fast, blurry moment
const WAIT_MS = 12000;   // freeze anyway if nothing moves that fast within this time
const SETTLE_MS = 500;   // ignore motion right after resuming (the first new frame jumps)
const SEAM_S = 0.4;      // and the start of each video loop (jumping back looks like motion)
const PEAK_MS = 1500;    // after the trigger, wait at most this long for the motion to peak
const STRUGGLE = 10;     // points of arm confidence lost on the training image that count as struggling
const PHASES = 6;        // progress bar: intro, catching a moment, steps 1–4

const WHERE_ROW = ["near the top", "in the upper middle", "in the lower middle", "near the bottom"];
const WHERE_COL = ["on the left", "left of center", "in the center", "right of center", "on the right"];
const DIRECTION = ["to the right", "down and to the right", "down", "down and to the left",
                   "to the left", "up and to the left", "up", "up and to the right"];
const dirIndex = a => ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8;   // angle in image coords (y down)
const pct = v => Math.round(v * 100);

const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
let api, token = 0, playing = false, voiceOn = true, voice = null;
let utterance = null;   // held so Chrome can't garbage-collect it mid-line (it would never fire "end")

class Stopped extends Error {}
const check = t => { if (t !== token) throw new Stopped(); };
const wait = (ms, t) => new Promise((ok, no) => setTimeout(() => (t === token ? ok() : no(new Stopped())), ms));

// The most natural English voice available: Edge's "Natural" voices, then Google's,
// then Apple's Samantha, then any US or other English voice. Offline, only voices
// installed on the device (localService) can speak, so the online ones are skipped.
function pickVoice(localOnly = !navigator.onLine) {
  const en = synth.getVoices().filter(v => /^en[-_]/i.test(v.lang) && (!localOnly || v.localService));
  for (const re of [/natural/i, /google us english/i, /samantha/i, /en[-_]us/i]) {
    const v = en.find(v => re.test(v.name) || re.test(v.lang)); if (v) return v;
  }
  return en[0] || null;
}

// Show a line as a caption and speak it. Resolves when the voice finishes, or, with no voice
// (muted, unsupported, no voices installed, or speech fails), after the time it takes to read.
function say(text, t) {
  check(t);
  $("#tourText").textContent = text;
  const readMs = text.split(/\s+/).length * 370 + 600;   // about 160 words a minute
  return new Promise((ok, no) => {
    const t0 = performance.now();
    let settled = false;
    const finish = spoke => {
      if (settled) return; settled = true; clearTimeout(guard);
      const elapsed = performance.now() - t0;
      const rest = spoke && elapsed > readMs * 0.4 ? 0 : Math.max(0, readMs - elapsed);
      setTimeout(() => (t === token ? ok() : no(new Stopped())), rest + 250);
    };
    const guard = setTimeout(() => finish(false), readMs * 2 + 1500);   // speech can stall with no end event
    if (!voiceOn || !synth || !voice) return finish(false);
    const u = utterance = new SpeechSynthesisUtterance(text);
    let started = false;
    u.voice = voice; u.lang = voice.lang;
    u.onstart = () => { started = true; };
    u.onend = () => finish(true); u.onerror = () => finish(false);
    // A voice that hasn't started within 2.5 s is stuck: typically an online voice on wifi with
    // no internet, which never reports an error. Switch to a voice installed on the device, or
    // to captions only if that was one, so the rest of the tour keeps its pace.
    setTimeout(() => { if (!started && !settled) { voice = voice.localService ? null : pickVoice(true); synth.cancel(); finish(false); } }, 2500);
    synth.speak(u);
  });
}

// Wait for a fast moment and freeze on it, just after its motion peaks (the first frame to
// cross TRIGGER is usually the start of the movement, not its blurriest moment, such as a
// pitcher's stride rather than the release). True if motion reached TRIGGER.
async function catchMoment(t) {
  const t0 = performance.now();
  let peak = 0, peakT = 0, falling = false;
  for (;;) {
    check(t);
    if (api.isFrozen()) return motionLevel() >= TRIGGER;   // the viewer froze it first
    const now = performance.now(), raw = motionRaw();
    if (peak) {
      if (raw < peak * 0.9 || now - peakT > PEAK_MS) falling = true; else peak = Math.max(peak, raw);
      // freeze on a new frame, not a repeated one (which would show no motion in step 1)
      if (falling && (frameMoved() || now - peakT > PEAK_MS + 500)) { api.setFrozen(true); return true; }
    } else if (motionLevel() >= TRIGGER && now - t0 > SETTLE_MS && (api.isLive() || api.videoTime() > SEAM_S)) { peak = raw; peakT = now; }
    else if (now - t0 > WAIT_MS) { api.setFrozen(true); return false; }
    await wait(30, t);
  }
}

// Ring patch i on the canvas inside the given figure.
function spot(i, fig) {
  const s = $("#tourSpot"), f = $(fig), c = f.querySelector("canvas"), p = patchInfo(i);
  const w = c.clientWidth / p.cols, h = c.clientHeight / p.rows;
  f.append(s);
  Object.assign(s.style, { left: c.offsetLeft + p.col * w + "px", top: c.offsetTop + p.row * h + "px", width: w + "px", height: h + "px" });
  s.hidden = false;
}
const progress = phase => { $("#tourFill").style.width = phase / PHASES * 100 + "%"; };

async function tour(t) {
  progress(0);
  if (!api.isReady()) { await say("First, turn on your camera or choose a video. Then press Play the guided tour again.", t); return; }
  setWalkA(1);
  await say("TV cameras film pitchers at 30 frames a second.", t);
  await say("That's too slow for a throwing arm. It smears into a blur, and pose trackers lose it.", t);
  await say("Fix A, from the University of Waterloo, trains the tracker to see through that blur. Here's how.", t);

  check(t); progress(1);
  if (api.isFrozen()) await say("I'll use the frame you froze.", t);
  else if (api.isPitch()) {   // the pitcher clip's release time is known, so land exactly on it
    api.playPitchToRelease();
    await say("Watch the pitch. I'll freeze it at the release.", t);
    for (let i = 0; i < 60 && !api.isFrozen(); i++) await wait(100, t);
    await say("There: the release. The arm moves faster than the camera can freeze it.", t);
  } else {
    const caught = catchMoment(t); caught.catch(() => {});
    await say(api.isLive() ? "Swing your arm as fast as you can. I'll freeze the moment it blurs."
                           : "Watch the video. I'll freeze the moment something moves fast.", t);
    const strong = await caught;
    await say(strong ? "Got it. The frame is frozen." : "Nothing moved very fast, so the blur will be small, but the steps are the same.", t);
  }

  check(t); progress(2); setWalkA(1);
  await say("Step one: find what moved. This frame is compared with the one just before it.", t);
  await say("Whatever changed glows amber. Whatever stayed still goes dark.", t);
  await say("The paper does this with GMA, an optical flow network that also measures which way each pixel moved.", t);

  check(t); progress(3); setWalkA(2);
  const top = topPatches(1)[0], p = patchInfo(top);
  await say("Step two: rank the patches. The frame is cut into a 4 by 5 grid, 20 patches in all.", t);
  check(t); spot(top, "#fig1");
  await say(`The busiest, marked number 1, is ${WHERE_ROW[p.row]}, ${WHERE_COL[p.col]}. It scored ${p.score} out of 100.`, t);
  await say("Only the top few go on, because real blur only hits what moves fast. The background stays sharp.", t);
  await say("The paper tried 1, 3, 5, 7 and 9 patches. Three worked best.", t);

  check(t); progress(4); setWalkA(3); spot(top, "#fig2");
  await say("Step three: smear only those patches.", t);
  await say(`Patch 1 moved ${DIRECTION[dirIndex(p.angle)]}, so it's smeared along that same line.`, t);
  await say("That's a convolution: each pixel becomes the average of its neighbors along the motion. The weights add up to one, so brightness stays the same.", t);
  await say("Why smear along the motion? The paper compared options, where lower loss is better.", t);
  await say("Blacking the patch out scored 2.12. An ordinary blur, 0.99. Blur along the motion, 0.55.", t);

  check(t); progress(5); $("#tourSpot").hidden = true;
  if (!$("#poseOnA").checked) { $("#poseOnA").checked = true; $("#poseOnA").dispatchEvent(new Event("change", { bubbles: true })); }
  setWalkA(4);
  await say("Step four: train on it. The joint positions from the sharp frame stay as the answers.", t);
  await say("So the model learns where an arm is, even when the arm is a smear.", t);
  if (pose.state === "ready") {
    if (!pose.live) await say("No person was found in this frame, so there's no skeleton to compare.", t);
    else {
      const sharp = pct(armScore(pose.live)), blurred = pose.a ? pct(armScore(pose.a)) : null;
      await say(`The pose model on this page never trained on blur. On the sharp frame it's ${sharp} percent sure of the arms. ` +
        (blurred === null ? "On this training image, it loses the person completely." : `On this training image, ${blurred} percent.`), t);
      await say(blurred === null || sharp - blurred >= STRUGGLE ? "It struggles, and that makes this a useful training example."
        : "It copes with this one. Training mixes in many such images, and the ones it finds hard teach it most.", t);
    }
  }
  check(t); $("#ablation").scrollIntoView({ block: "nearest", behavior: "smooth" });
  await say("How much blur is right? Watch the chart as the filters stack up.", t);
  for (const n of [0, 1, 2]) { check(t); setRange("nPass", n); await wait(700, t); }
  await say("No blur scored 1.15. One filter, 0.68. Two filters, 0.55, the best.", t);
  for (const n of [3, 4, 5]) { check(t); setRange("nPass", n); await wait(700, t); }
  await say("Three or more did worse than no blur at all. Too much blur wipes out the detail the model needs.", t);
  check(t); setRange("nPass", 2);
  await say("Combined with slow-motion pitching clips from the web, Fix A cut the 2D pose error by 54 percent.", t);
  progress(6);
  await say("Your turn. Move the sliders, or press space to catch your own moment.", t);
}

export function stopTour() {
  if (!playing) return;
  token++; playing = false;
  synth?.cancel();
  $("#tourCap").hidden = true; $("#tourSpot").hidden = true;
  $("#tourBtn").textContent = "Play the guided tour";
}
function startTour() {
  const t = ++token; playing = true;
  synth?.cancel();
  if (synth) voice = pickVoice();   // re-pick each time: the connection may have changed
  $("#tourBtn").textContent = "Stop the tour"; $("#tourCap").hidden = false;
  tour(t).catch(e => { if (!(e instanceof Stopped)) console.error(e); })
         .finally(() => { if (t === token) stopTour(); });
}

// a: { isReady, isLive, isFrozen, setFrozen, videoTime, isPitch, playPitchToRelease } from main.js
export function initTourA(a) {
  api = a;
  if (synth) { voice = pickVoice(); synth.addEventListener("voiceschanged", () => { voice = pickVoice(); }); }
  $("#tourBtn").addEventListener("click", () => (playing ? stopTour() : startTour()));
  $("#voiceBtn").addEventListener("click", () => {
    voiceOn = !voiceOn; if (!voiceOn) synth?.cancel();   // the caption stays up for its reading time
    $("#voiceBtn").setAttribute("aria-pressed", String(voiceOn)); $("#voiceBtn").textContent = voiceOn ? "Voice on" : "Voice off";
  });
  // Anything the viewer does to take over ends the tour, so it never fights them.
  $$(".steps button, #walkA button, #walkBack, #walkNext, #switchSrc, #sourceBtn, #uploadBtn, #introBtn, #replayBtn, #releaseBtn").forEach(b => b.addEventListener("click", stopTour));
  document.addEventListener("keydown", e => { if (e.key === "Escape") stopTour(); });
}
