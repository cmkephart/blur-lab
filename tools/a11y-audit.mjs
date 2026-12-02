// WCAG 2.2 AA audit of the demo. Run before every push that touches the UI:
//
//   node tools/a11y-audit.mjs
//
// Needs Node 22+ and Google Chrome (set CHROME=/path/to/chrome if it isn't found). It serves demo/
// itself, opens it in headless Chrome with a fake camera, and checks every view: the landing, the
// intro, all four tabs, Fix A step 4, the core concepts and the guided tour. It exits with code 1 if
// anything fails, and prints what failed and where.
//
// Checks (the rules are listed in CLAUDE.md, "Accessibility"):
//  - axe-core 4.14.1 (the engine inside Lighthouse) with the WCAG 2.0/2.1/2.2 A and AA rules:
//    text contrast, names and labels, ARIA, target size, and more. It is downloaded once from
//    jsDelivr, checked against a pinned SHA-256, and cached in the system temp folder.
//  - Keyboard focus: Tab through the page; every stop needs a visible ring of 3:1 or more, on screen,
//    not covered by anything (2.4.7, 2.4.11, 1.4.11).
//  - Target size: controls at least 24×24 px, or spaced so 24 px circles don't touch (2.5.8).
//  - Text over video (the landing): contrast against the brightest pixels behind it, over the whole
//    loop, at a laptop and a phone size (1.4.3; axe can't measure text over video).
//  - Captions with Voice off: the tour still shows and advances captions, and plays no audio.
//  - Motion: with prefers-reduced-motion, nothing pulses or slides (fades are fine); a looping
//    video has a pause button (2.2.2).
// Automated checks find only part of WCAG. Also try the page with a screen reader before a release.
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync, createReadStream, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, extname, resolve, dirname, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "demo");
const AXE_URL = "https://cdn.jsdelivr.net/npm/axe-core@4.14.1/axe.min.js";
const AXE_SHA256 = "29348999450cdf2849a8e70b7912fc2da85a849da39c0d0d5394f51d4a9ed95c";
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- axe-core, downloaded once and checked ----------
const cacheDir = join(tmpdir(), "blur-lab-a11y"); mkdirSync(cacheDir, { recursive: true });
const axePath = join(cacheDir, "axe-4.14.1.min.js");
if (!existsSync(axePath)) {
  const res = await fetch(AXE_URL); if (!res.ok) throw new Error(`Couldn't download axe-core (${res.status}). Connect to the internet once, then it's cached.`);
  writeFileSync(axePath, Buffer.from(await res.arrayBuffer()));
}
const axeSrc = readFileSync(axePath, "utf8");
if (createHash("sha256").update(axeSrc).digest("hex") !== AXE_SHA256) { rmSync(axePath); throw new Error("axe-core download didn't match its pinned hash; deleted it. Run again."); }

// ---------- a static server for demo/ (with Range requests, so the video can seek) ----------
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".mp4": "video/mp4",
  ".mp3": "audio/mpeg", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".task": "application/octet-stream" };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
  const file = resolve(ROOT, "." + p);
  if (!file.startsWith(ROOT + sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  const size = statSync(file).size, type = TYPES[extname(file)] || "application/octet-stream", m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
  if (m) { const start = m[1] ? +m[1] : size - +m[2], end = m[1] && m[2] ? +m[2] : size - 1;
    res.writeHead(206, { "Content-Type": type, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1, "Accept-Ranges": "bytes" });
    if (req.method === "HEAD") return res.end(); createReadStream(file, { start, end }).pipe(res); return; }
  res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "bytes" });
  if (req.method === "HEAD") return res.end(); createReadStream(file).pipe(res);
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const URL0 = `http://localhost:${server.address().port}/`;

// ---------- headless Chrome ----------
const CHROMES = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Google/Chrome/Application/chrome.exe"),
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].filter(Boolean);
const chromePath = CHROMES.find(p => existsSync(p));
if (!chromePath) { server.close(); throw new Error("Chrome not found. Set CHROME=/path/to/chrome and run again."); }
const profile = join(cacheDir, "profile-" + process.pid);
const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--mute-audio",
  "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required",
  "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost", "about:blank"], { stdio: "ignore" });
let port; for (let i = 0; i < 80 && !port; i++) { try { port = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch { await sleep(250); } }
let targets; for (let i = 0; i < 40; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (targets.some(t => t.type === "page")) break; } catch {} await sleep(250); }
const ws = new WebSocket(targets.find(t => t.type === "page").webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener("open", r));
let id = 0; const pending = new Map(), pageErrors = [];
ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === "Runtime.exceptionThrown") pageErrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); });
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async expr => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error("In the page: " + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text)); return r.result?.result?.value; };
const key = async (k, code, vk) => { for (const type of ["rawKeyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: k, code, windowsVirtualKeyCode: vk }); await sleep(60); };
const until = async (expr, ms) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await sleep(150)) if (await ev(expr)) return true; return false; };

// ---------- reporting ----------
let failures = 0; const fail = what => { failures++; console.log(`  FAIL  ${what}`); };
const pass = what => console.log(`  ok    ${what}`);
const view = name => console.log(`\n${name}`);

// colour maths and element names, shared by the checks below
const HELPERS = `window.__a = {
  rgb(c) { const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; },
  lum(c) { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); },
  ratio(a, b) { const x = this.lum(a), y = this.lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); },
  bg(el) { for (let e = el; e; e = e.parentElement) { if (["VIDEO", "CANVAS", "IMG"].includes(e.tagName)) return null; const c = this.rgb(getComputedStyle(e).backgroundColor); if (c && c.a > 0.5) return c; } return { r: 255, g: 255, b: 255, a: 1 }; },
  name(e) { return e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\\s+/).slice(0, 2).join(".") : "")
    + (e.textContent.trim() ? ' "' + e.textContent.trim().replace(/\\s+/g, " ").slice(0, 24) + '"' : ""); },
  vis(e) { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" && !e.closest("[hidden],[inert]"); },
}; 1`;

async function axe(where) {
  if (!(await ev(`!!window.axe`))) await ev(axeSrc + "; 1");
  // let colour transitions finish first, or axe measures a button halfway between two colours
  await ev(`Promise.all(document.getAnimations().filter(a => a.effect && a.effect.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))).then(() => 1)`);
  const v = await ev(`axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } })
    .then(r => r.violations.map(x => ({ id: x.id, help: x.help, nodes: x.nodes.map(n => ({ html: n.html.slice(0, 90), msg: (n.any[0] || n.all[0] || n.none[0] || {}).message || "" })) })))`);
  if (!v.length) pass(`axe: no WCAG A/AA violations ${where}`);
  for (const x of v) for (const n of x.nodes) fail(`axe ${x.id}: ${n.html}\n        ${n.msg.slice(0, 200)}`);
}

async function focusWalk(max) {
  await ev(HELPERS); await ev(`document.activeElement && document.activeElement.blur(); 1`);
  const stops = [];
  for (let i = 0; i < max; i++) {
    await key("Tab", "Tab", 9); await sleep(60);
    const s = await ev(`(() => { const e = document.activeElement; if (!e || e === document.body) return null; const A = __a, cs = getComputedStyle(e), r = e.getBoundingClientRect();
      const ring = cs.outlineStyle !== "none" && (parseFloat(cs.outlineWidth) || 0) >= 2, oc = A.rgb(cs.outlineColor), bg = A.bg(e.parentElement);
      const cx = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), cy = Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1), top = document.elementFromPoint(cx, cy);
      return { name: A.name(e), ring, contrast: ring && oc && bg ? A.ratio(oc, bg) : null, onScreen: r.bottom > 0 && r.top < innerHeight,
        covered: top && top !== e && !e.contains(top) && !top.contains(e) ? A.name(top) : null }; })()`);
    if (!s) continue; if (stops.length && stops[0].name === s.name) break; stops.push(s);
  }
  let bad = 0;
  for (const s of stops) {
    if (!s.ring) { bad++; fail(`focus: no visible focus ring on ${s.name}`); }
    else if (s.contrast !== null && s.contrast < 3) { bad++; fail(`focus: ring only ${s.contrast.toFixed(2)}:1 on ${s.name} (needs 3:1)`); }
    if (!s.onScreen) { bad++; fail(`focus: ${s.name} is off screen when focused`); }
    if (s.covered) { bad++; fail(`focus: ${s.name} is covered by ${s.covered}`); }
  }
  if (!bad) pass(`focus: ${stops.length} tab stops, all with a visible ring of 3:1 or more, on screen and uncovered`);
}

async function targetSize() {
  await ev(HELPERS);
  const small = await ev(`(() => { const A = __a; const els = [...document.querySelectorAll('button, a[href], input, select, summary, [role=tab], [role=button], label:has(input), canvas[tabindex]')].filter(e => A.vis(e));
    const inline = e => e.tagName === "A" && e.closest("p, li, td, figcaption") && e.parentElement.textContent.trim().length > e.textContent.trim().length + 5;
    const rs = els.map(e => ({ e, r: e.getBoundingClientRect() }));
    return rs.filter(({ e, r }) => (r.width < 24 || r.height < 24) && !inline(e) && !(e.tagName === "INPUT" && e.closest("label") && e.closest("label").getBoundingClientRect().height >= 24))
      .filter(({ e, r }) => { const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        return rs.some(o => o.e !== e && !o.e.contains(e) && !e.contains(o.e) && Math.hypot(Math.max(o.r.left, Math.min(cx, o.r.right)) - cx, Math.max(o.r.top, Math.min(cy, o.r.bottom)) - cy) < 12); })
      .map(({ e, r }) => A.name(e) + " " + Math.round(r.width) + "×" + Math.round(r.height)); })()`);
  if (!small.length) pass("target size: every control is 24×24 px or more, or spaced enough");
  for (const s of small) fail(`target size: ${s} is under 24×24 px and too close to another control`);
}

async function motionUnderReduce(where) {
  const moving = await ev(`(() => { const out = [];
    for (const e of document.querySelectorAll("*")) for (const pseudo of [null, "::before", "::after"]) { const s = getComputedStyle(e, pseudo);
      const n = e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\\s+/)[0] : "") + (pseudo || "");
      if (s.animationName !== "none" && parseFloat(s.animationDuration) > 0) out.push(n + " runs the animation " + s.animationName);
      const d = s.transitionDuration.split(",").map(parseFloat), p = s.transitionProperty.split(",").map(x => x.trim());
      const slides = p.filter((x, i) => (d[i % d.length] || 0) >= 0.3 && /transform|translate|scale|rotate|left|top|right|bottom|margin|all/.test(x));
      if (slides.length) out.push(n + " slides (" + slides.join("/") + ")"); }
    return [...new Set(out)]; })()`);
  if (!moving.length) pass(`reduced motion: nothing pulses or slides ${where}`);
  for (const m of moving) fail(`reduced motion: ${m} ${where}`);
}

async function loopingVideos() {
  const r = await ev(`[...document.querySelectorAll("video[loop]")].filter(v => !v.paused && v.getBoundingClientRect().width > 0 && !v.closest("[hidden]"))
    .map(v => ({ id: v.id, control: [...v.parentElement.querySelectorAll("button")].some(b => /pause|play/i.test(b.textContent + (b.getAttribute("aria-label") || ""))) }))`);
  for (const v of r) v.control ? pass(`looping video #${v.id} has a pause button`) : fail(`looping video #${v.id} plays with no pause button (2.2.2)`);
  if (r.length) { const ok = await ev(`(() => { const b = [...document.querySelector("video[loop]").parentElement.querySelectorAll("button")].find(b => /pause/i.test(b.textContent)); if (!b) return false;
      b.click(); return new Promise(r => setTimeout(() => r(document.querySelector("video[loop]").paused), 300)); })()`);
    ok ? pass("the pause button pauses it") : fail("the pause button doesn't pause the video");
    await ev(`[...document.querySelector("video[loop]").parentElement.querySelectorAll("button")].find(b => /play/i.test(b.textContent))?.click(); 1`); }
}

// 1.4.3 for text over a video, which axe can't measure: hide the text, step the video through 12 frames
// of its loop, and compare each text colour with the brightest 10% of the pixels behind it, at a laptop
// and a phone size. Needs a scrim behind the text (see .landing-copy::before in style.css).
async function textOverVideo(videoSel, textSels) {
  for (const [W, H] of [[1400, 1000], [390, 844]]) {
    await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: W < 500 });
    await send("Page.navigate", { url: URL0 }); await sleep(2500);
    const blocks = await ev(`${JSON.stringify(textSels)}.map(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(), cs = getComputedStyle(e);
      return { s, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), color: cs.color, size: parseFloat(cs.fontSize), weight: +cs.fontWeight }; })`);
    await ev(`document.querySelector(${JSON.stringify(videoSel)}).pause(); const st = document.createElement("style");
      st.textContent = ${JSON.stringify(textSels.join(",") + " { visibility: hidden !important; }")}; document.head.append(st); 1`);
    const dur = await ev(`document.querySelector(${JSON.stringify(videoSel)}).duration`), worst = blocks.map(() => 99);
    for (let k = 0; k < 12; k++) {
      await ev(`new Promise(r => { const v = document.querySelector(${JSON.stringify(videoSel)}); v.addEventListener("seeked", () => requestAnimationFrame(() => requestAnimationFrame(r)), { once: true }); v.currentTime = ${(k + 0.5) * dur / 12}; })`);
      const png = (await send("Page.captureScreenshot", { format: "png" })).result.data;
      const ratios = await ev(`new Promise(res => { const img = new Image(); img.onload = () => { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
        const g = c.getContext("2d"); g.drawImage(img, 0, 0); const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        const L = (r, gg, b) => 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(b);
        res(${JSON.stringify(blocks)}.map(b => { const d = g.getImageData(b.x, b.y, Math.max(1, b.w), Math.max(1, b.h)).data, Ls = [];
          for (let i = 0; i < d.length; i += 4) Ls.push(L(d[i], d[i + 1], d[i + 2])); Ls.sort((a, z) => a - z);
          const m = b.color.match(/[\\d.]+/g).map(Number), Lt = L(m[0], m[1], m[2]), Lb = Ls[Math.floor(Ls.length * 0.9)];
          return (Math.max(Lt, Lb) + 0.05) / (Math.min(Lt, Lb) + 0.05); })); }; img.src = "data:image/png;base64,${png}"; })`);
      ratios.forEach((r, i) => { worst[i] = Math.min(worst[i], r); });
    }
    blocks.forEach((b, i) => { const need = b.size >= 24 || (b.size >= 18.66 && b.weight >= 700) ? 3 : 4.5;
      worst[i] >= need ? pass(`text over video at ${W}×${H}: ${b.s} at least ${worst[i].toFixed(1)}:1 over the whole loop`)
                       : fail(`text over video at ${W}×${H}: ${b.s} drops to ${worst[i].toFixed(2)}:1 on some frames (needs ${need}:1); add or darken a scrim behind it`); });
  }
  await send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
}

try {
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1400, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__clips = 0; const p = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { if ((this.src || "").includes("/audio/")) window.__clips++; return p.call(this); };` });
  console.log(`WCAG 2.2 AA audit of ${ROOT}`);

  view("Landing");
  await send("Page.navigate", { url: URL0 }); await sleep(2500);
  await axe("on the landing"); await focusWalk(20); await targetSize(); await loopingVideos();
  await textOverVideo("#landingVideo", [".landing-kicker", "#landingTitle", ".landing .lede", ".landing-upload", ".landing-note"]);
  await send("Page.navigate", { url: URL0 }); await sleep(2500);

  view("Tab 1, Break the tracker (the pitch, frozen at the release)");
  await ev(`document.querySelector("#playPitchBtn").click()`);
  await until(`!document.querySelector("#frozenBadge").hidden`, 15000);
  await until(`!["Loading", "Waiting"].includes(document.querySelector("#verdict").textContent)`, 15000);
  const verdict = await ev(`({ t: document.querySelector("#verdict").textContent.trim(), live: document.querySelector("#verdict").getAttribute("aria-live") })`);
  verdict.t && verdict.live ? pass(`tracker state is a word ("${verdict.t}") and is announced (aria-live=${verdict.live})`) : fail("tracker state has no text or isn't announced");
  await axe("on tab 1");

  view("Tab 2, Fix A, step 1, with the core concepts below");
  await ev(`document.querySelector('[data-view="flow"]').click()`); await sleep(1200);
  await ev(`speechSynthesis.cancel(); document.querySelectorAll("audio").forEach(a => a.pause()); 1`);
  await axe("on Fix A step 1"); await focusWalk(200); await targetSize();

  view("Tab 2, Fix A, step 4 (Train on it)");
  await ev(`scrollTo(0, 0)`); for (let i = 0; i < 3; i++) { await ev(`document.querySelector("#barNext").click()`); await sleep(400); }
  await ev(`speechSynthesis.cancel(); document.querySelectorAll("audio").forEach(a => a.pause()); 1`); await sleep(1200);
  await axe("on Fix A step 4"); await targetSize();

  view("Tab 3, Fix B");
  await ev(`document.querySelector('[data-view="event"]').click()`); await sleep(1200);
  await axe("on Fix B"); await targetSize();

  view("Tab 4, Compare");
  await ev(`document.querySelector('[data-view="compare"]').click()`); await sleep(1200);
  await axe("on Compare"); await targetSize();

  view("Fix A guided tour with Voice off");
  await ev(`document.querySelector('[data-view="flow"]').click()`); await sleep(800); await ev(`scrollTo(0, 0)`);
  await ev(`document.querySelector("#voiceBtn").click()`); await sleep(200);
  const clips0 = await ev(`window.__clips`); await ev(`document.querySelector("#tourBtn").click()`);
  const caps = new Set(); let shown = 0, spoke = false;
  for (let i = 0; i < 30; i++) { await sleep(500); const s = await ev(`({ vis: !document.querySelector("#tourCap").hidden, t: document.querySelector("#tourText").textContent.trim(), sp: speechSynthesis.speaking })`);
    if (s.vis && s.t) { shown++; caps.add(s.t); } if (s.sp) spoke = true; }
  const clips = (await ev(`window.__clips`)) - clips0;
  shown >= 28 && caps.size >= 2 ? pass(`captions show with Voice off (${shown}/30 samples, ${caps.size} captions in 15 s)`) : fail(`captions with Voice off: shown in ${shown}/30 samples, ${caps.size} different captions`);
  clips === 0 && !spoke ? pass("Voice off plays no audio") : fail(`Voice off still played ${clips} clip(s)${spoke ? " and browser speech" : ""}`);
  await axe("during the tour"); await focusWalk(200);
  await key("Escape", "Escape", 27);

  view("Intro (Use my camera)");
  await send("Page.navigate", { url: URL0 }); await sleep(2500);
  await ev(`document.querySelector("#useCamBtn").click()`); await sleep(3500);
  await axe("on the intro"); await targetSize();

  view("prefers-reduced-motion: reduce");
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await send("Page.navigate", { url: URL0 }); await sleep(2500);
  (await ev(`document.querySelector("#landingVideo").paused`)) ? pass("the landing shows a still frame instead of the loop") : fail("the landing video still plays under reduced motion");
  await ev(`document.querySelector("#useCamBtn").click()`); await sleep(3500);
  await motionUnderReduce("anywhere on the page (checked with the intro open)");
} catch (e) {
  failures++; console.log(`\n  FAIL  the audit itself stopped: ${e.message}\n        (an id it clicks may have changed; see the steps at the bottom of tools/a11y-audit.mjs)`);
} finally {
  if (pageErrors.length) console.log("\nPage errors seen:\n  " + [...new Set(pageErrors)].join("\n  "));
  console.log(`\n${failures ? failures + " failure(s). Fix them, then run this again." : "All checks passed."}`);
  ws.close(); chrome.kill(); server.close();
  await sleep(500); try { rmSync(profile, { recursive: true, force: true }); } catch {}
  process.exit(failures ? 1 : 0);
}
