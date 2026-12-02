// Guided tours of Fix A and Fix B, spoken and captioned. Each works on whatever is playing (the
// camera, an uploaded video or the pitcher clip): it freezes a moment of fast motion, then walks
// through that fix's four steps. The voice is pre-recorded (tour-lines.js, audio/tour/), so it sounds
// human and the same in every browser, offline too; this frame's own numbers appear on screen
// beside each line. If a recording can't play it falls back to the browser's voice, and
// captions always show, so the tour gets its message across even with no sound at all.
import { $, $$ } from "./util.js";
import { motionLevel, motionRaw, frameMoved, topPatches, patchInfo } from "./fixA.js";
import { pose, armScore } from "./pose.js";
import { eventStats } from "./fixB.js";
import { setWalkA, setWalkB, setRange, controls } from "./ui.js";
import { LINES, WALK, WALK_B } from "./tour-lines.js";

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

const player = new Audio();   // one element for every line, so Safari lets it play after the first click
const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
let api, token = 0, playing = false, voiceOn = true, voice = null, recordingsOk = true;
let utterance = null;         // held so Chrome can't garbage-collect it mid-line (it would never fire "end")
let endVoice = () => {};      // resolves the line that's speaking right now, as not finished
let walkToken = 0;            // the manual walk-through's narration, like token for the tour

class Stopped extends Error {}
const check = t => { if (t !== token) throw new Stopped(); };
const wait = (ms, t) => new Promise((ok, no) => setTimeout(() => (t === token ? ok() : no(new Stopped())), ms));

// ---------- voices ----------
// Play line id's recording. Resolves true if it played to the end, false if it couldn't play.
function playRecording(id) {
  return new Promise(done => {
    if (!recordingsOk) return done(false);
    endVoice = () => { player.pause(); done(false); };
    player.onended = () => done(true);
    player.onerror = () => { recordingsOk = false; done(false); };   // missing files: stop trying them
    player.src = `audio/tour/${id}.mp3`;
    player.play().catch(() => done(false));
  });
}
// The most natural English browser voice: Edge's "Natural" voices, then Google's, then Apple's
// Samantha, then any US or other English voice. Offline, only voices installed on the device.
function pickVoice(localOnly = !navigator.onLine) {
  const en = synth.getVoices().filter(v => /^en[-_]/i.test(v.lang) && (!localOnly || v.localService));
  for (const re of [/natural/i, /google us english/i, /samantha/i, /en[-_]us/i]) {
    const v = en.find(v => re.test(v.name) || re.test(v.lang)); if (v) return v;
  }
  return en[0] || null;
}
// Fallback: speak with the browser's voice. Resolves true if it finished, false if it couldn't.
function speakText(text) {
  return new Promise(done => {
    if (!synth || !voice) return done(false);
    const u = utterance = new SpeechSynthesisUtterance(text);
    let started = false;
    u.voice = voice; u.lang = voice.lang;
    u.onstart = () => { started = true; };
    u.onend = () => done(true); u.onerror = () => done(false);
    endVoice = () => { synth.cancel(); done(false); };
    // A voice that hasn't started within 2.5 s is stuck (typically an online voice on wifi with
    // no internet, which never reports an error): switch to a device voice, or to captions only.
    setTimeout(() => { if (!started) { voice = voice.localService ? null : pickVoice(true); synth.cancel(); done(false); } }, 2500);
    synth.speak(u);
  });
}

// Show line id as a caption (and `data`, this frame's numbers, beneath it) and voice it.
// Resolves when the voice finishes, or, with no voice, after the time it takes to read.
async function say(id, t, data = "") {
  check(t);
  const { text, say: spoken = text } = LINES[id];
  $("#tourText").textContent = text;
  const d = $("#tourData"); d.textContent = data; d.hidden = !data;
  const readMs = text.split(/\s+/).length * 370 + 600;   // about 160 words a minute
  const t0 = performance.now(), limit = new Promise(r => setTimeout(() => r(false), readMs * 2 + 1500));
  let spoke = false;
  if (voiceOn) { spoke = await Promise.race([playRecording(id), limit]); if (!spoke) endVoice(); }
  if (!spoke && voiceOn && t === token) { spoke = await Promise.race([speakText(spoken), limit]); if (!spoke) endVoice(); }
  const elapsed = performance.now() - t0;
  await wait((spoke && elapsed > readMs * 0.4 ? 0 : Math.max(0, readMs - elapsed)) + 250, t);
}

// ---------- catching a moment ----------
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

// An uploaded video's fastest moment (main.js scans the whole file with scan.js), waiting for the
// scan if it's still running. Null for the camera, or if the video couldn't be scanned.
async function fastestMoment(t) {
  if (api.isLive()) return null;
  if (!api.fastest() && api.scanning()) await Promise.all([say("scanning", t), api.scanning()]);
  check(t); return api.fastest();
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

// Use the viewer's frozen frame, or freeze a fast moment (both tours).
async function freezeMoment(t) {
  check(t); progress(1);
  if (api.isFrozen()) await say("usingYours", t);
  else if (api.isPitch()) {   // the pitcher clip's release time is known, so land exactly on it
    api.playPitchToRelease();
    await say("watchPitch", t);
    for (let i = 0; i < 60 && !api.isFrozen(); i++) await wait(100, t);
    await say("gotRelease", t);
  } else if (await fastestMoment(t)) {   // an uploaded video: land on the fastest moment the scan found
    const f = api.fastest();
    api.playToFastest();
    await say("watchFastest", t);
    for (let i = 0; i < 60 && !api.isFrozen(); i++) await wait(100, t);
    await say(f.level >= TRIGGER ? "gotFastest" : "gentle", t, `This frame: ${f.t.toFixed(1)} s into the ${f.duration.toFixed(1)} s video, its fastest moment.`);
  } else {
    const caught = catchMoment(t); caught.catch(() => {});
    await say(api.isLive() ? "swing" : "watchVideo", t);
    await say((await caught) ? "gotIt" : "gentle", t);
  }
}

// ---------- the Fix A tour ----------
async function tourA(t) {
  progress(0);
  if (!api.isReady()) { await say("needSource", t); return; }
  setWalkA(1);
  await say("hook1", t);
  await say("hook2", t);
  await say("hook3", t);

  await freezeMoment(t);

  check(t); progress(2); setWalkA(1);
  await say("s1a", t);
  await say("s1b", t);
  await say("s1c", t);

  check(t); progress(3); setWalkA(2);
  const top = topPatches(1)[0], p = patchInfo(top);
  await say("s2a", t);
  check(t); spot(top, "#fig1");
  await say("s2b", t, `This frame: patch #1 is ${WHERE_ROW[p.row]}, ${WHERE_COL[p.col]}, with a motion score of ${p.score} out of 100.`);
  await say("s2c", t);
  await say("s2d", t);

  check(t); progress(4); setWalkA(3); spot(top, "#fig2");
  await say("s3a", t);
  await say("s3b", t, `This frame: patch #1 moved ${DIRECTION[dirIndex(p.angle)]}.`);
  await say("s3c", t);
  await say("s3d", t);
  await say("s3e", t);

  check(t); progress(5); $("#tourSpot").hidden = true;
  if (!$("#poseOnA").checked) { $("#poseOnA").checked = true; $("#poseOnA").dispatchEvent(new Event("change", { bubbles: true })); }
  setWalkA(4);
  await say("s4a", t);
  await say("s4b", t);
  if (pose.state === "ready") {
    if (!pose.live) await say("s4noPerson", t);
    else {
      const sharp = pct(armScore(pose.live)), blurred = pose.a ? pct(armScore(pose.a)) : null;
      await say("s4c", t, `This frame: ${sharp}% sure of the arms on the sharp frame, ` + (blurred === null ? "and it loses the person on the training image." : `${blurred}% on the training image.`));
      await say(blurred === null || sharp - blurred >= STRUGGLE ? "s4struggles" : "s4copes", t);
    }
  }
  check(t);
  await say("s4d", t);
  for (const n of [0, 1, 2]) { check(t); setRange("nPass", n); await wait(700, t); }
  await say("s4e", t);
  for (const n of [3, 4, 5]) { check(t); setRange("nPass", n); await wait(700, t); }
  await say("s4f", t);
  check(t); setRange("nPass", 2);
  await say("s4g", t);
  progress(6);
  await say("outro", t);
}

// ---------- the manual walk-through's voice ----------
// When the viewer changes step themselves (step buttons, Back / Next, arrow keys or a clicker),
// read that step's panel text aloud, so a live demo with the camera is narrated too. A new step
// cuts off the previous one; Voice off, or starting the tour, silences it.
// which: "a" (Fix A) or "b" (Fix B).
export async function narrateStep(which = "a") {
  const step = which === "b" ? controls.stepB : controls.stepA;
  endVoice();
  const my = ++walkToken;
  if (!voiceOn || playing) return;
  if (synth && !voice) voice = pickVoice();
  for (const id of (which === "b" ? WALK_B : WALK)[step]) {
    if (my !== walkToken) return;
    const ok = await playRecording(id) || (my === walkToken && await speakText(LINES[id].say || LINES[id].text));
    if (!ok) return;
  }
}

// ---------- the Fix B tour ----------
// Tick a checkbox (and tell the page) if it isn't ticked.
function tick(id) { const c = $("#" + id); if (!c.checked) { c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); } }
async function tourB(t) {
  progress(0);
  if (!api.isReady()) { await say("needSource", t); return; }
  setWalkB(1);
  await say("bHook1", t);
  await say("bHook2", t);
  await say("bHook3", t);

  await freezeMoment(t);

  check(t); progress(2); setWalkB(1);
  const ev = eventStats();
  await say("b1a", t);
  await say("b1b", t, `This frame: ${ev.events.toLocaleString()} events.`);

  check(t); progress(3); tick("showFlow"); setWalkB(2);
  await say("b2a", t);
  await say("b2b", t);
  await say("b2c", t, `This frame: ${ev.moving} of ${ev.cells} regions moved.`);

  check(t); progress(4); setWalkB(3);
  await say("b3a", t);
  await say("b3b", t);
  await say("b3c", t);
  await say("b3d", t);

  check(t); progress(5); tick("poseOnB"); setRange("bStage", 0); setWalkB(4);
  await say("b4a", t);
  if (pose.state === "ready") {   // the same lines as Fix A's step 4, about the Fix B training image
    if (!pose.live) await say("s4noPerson", t);
    else {
      const sharp = pct(armScore(pose.live)), blurred = pose.b ? pct(armScore(pose.b)) : null;
      await say("s4c", t, `This frame: ${sharp}% sure of the arms on the sharp frame, ` + (blurred === null ? "and it loses the person on the training image." : `${blurred}% on the training image.`));
      await say(blurred === null || sharp - blurred >= STRUGGLE ? "s4struggles" : "s4copes", t);
    }
  }
  await say("b4b", t);
  await say("b4c", t);
  await say("b4d", t);
  await say("b4e", t);
  await say("b4f", t);
  for (const n of [1, 2, 3]) { check(t); setRange("bStage", n); await wait(700, t); }
  await say("b4g", t);
  await say("b4h", t);
  await say("b4i", t);
  progress(6);
  await say("outro", t);
}

// ---------- tour buttons ----------
const TOURS = { a: { run: tourA, btn: "#tourBtn", label: "#tourBtnLabel" }, b: { run: tourB, btn: "#tourBtnB", label: "#tourBtnLabelB" } };
function showTourBtn({ btn, label }, on) {
  $(label).textContent = on ? "Stop the tour" : "Play the guided tour"; $(btn + " use").setAttribute("href", on ? "#i-stop" : "#i-play");
}

export function stopTour() {
  if (!playing) return;
  token++; playing = false;
  endVoice();
  $("#tourCap").hidden = true; $("#tourSpot").hidden = true;
  Object.values(TOURS).forEach(x => showTourBtn(x, false));
}
function startTour(which) {
  const t = ++token; playing = true; recordingsOk = true; walkToken++;
  endVoice();
  if (synth) voice = pickVoice();   // re-pick each time: the connection may have changed
  showTourBtn(TOURS[which], true); $("#tourCap").hidden = false;
  TOURS[which].run(t).catch(e => { if (!(e instanceof Stopped)) console.error(e); })
         .finally(() => { if (t === token) stopTour(); });
}

// a: { isReady, isLive, isFrozen, setFrozen, videoTime, isPitch, playPitchToRelease, fastest, scanning, playToFastest } from main.js
export function initTours(a) {
  api = a;
  $$("#walkSay [data-line], #walkSayB [data-line]").forEach(p => { p.textContent = LINES[p.dataset.line].text; });   // panel text = what the voice reads
  if (synth) { voice = pickVoice(); synth.addEventListener("voiceschanged", () => { voice = pickVoice(); }); }
  for (const [which, x] of Object.entries(TOURS)) $(x.btn).addEventListener("click", () => (playing ? stopTour() : startTour(which)));
  // One voice setting for both tabs, shown on both Voice buttons.
  const VOICE_BTNS = [["#voiceBtn", "#voiceBtnLabel"], ["#voiceBtnB", "#voiceBtnLabelB"]];
  for (const [btn] of VOICE_BTNS) $(btn).addEventListener("click", () => {
    voiceOn = !voiceOn; if (!voiceOn) endVoice();   // the caption stays up for its reading time
    for (const [b, l] of VOICE_BTNS) {
      $(b).setAttribute("aria-pressed", String(voiceOn)); $(l).textContent = voiceOn ? "Voice on" : "Voice off";
      $(b + " use").setAttribute("href", voiceOn ? "#i-sound" : "#i-mute");
    }
  });
  $("#tourStop").addEventListener("click", stopTour);   // the Stop button in the caption bar, beside the video
  // Anything the viewer does to take over ends the tour, so it never fights them.
  $$(".steps button, #switchSrc, #sourceBtn, #uploadBtn, #introBtn, #replayBtn, #releaseBtn").forEach(b => b.addEventListener("click", () => { stopTour(); walkToken++; endVoice(); }));
  // changing step yourself ends the tour and narrates the new step (ui.js has already set it)
  $$("#walkA button, #walkBack, #walkNext, #barBack, #barNext").forEach(b => b.addEventListener("click", () => { stopTour(); narrateStep("a"); }));
  $$("#walkB button, #walkBackB, #walkNextB, #barBackB, #barNextB").forEach(b => b.addEventListener("click", () => { stopTour(); narrateStep("b"); }));
  document.addEventListener("keydown", e => { if (e.key === "Escape") { stopTour(); walkToken++; endVoice(); } });
}
