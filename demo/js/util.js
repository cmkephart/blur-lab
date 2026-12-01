// Shared helpers: DOM lookup, canvases, downscaling, block matching,
// and the shared working frame that every step reads from.

export const $ = s => document.querySelector(s);
export const $$ = s => document.querySelectorAll(s);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---------- canvas utilities ----------
export function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  if (w) { c.width = w; c.height = h; }
  return c;
}
export const readableCtx = c => c.getContext("2d", { willReadFrequently: true });

// Draw a video (or any image source) into ctx at w×h, optionally mirrored left-right.
export function drawMirrored(ctx, src, w, h, mirror) {
  ctx.save();
  if (mirror) { ctx.translate(w, 0); ctx.scale(-1, 1); }
  ctx.drawImage(src, 0, 0, w, h);
  ctx.restore();
}

// The current video frame at working resolution (640 px wide).
// raw: the camera frame as captured. Motion analysis (Fix A's patches, Fix B's events) reads this.
// canvas: the image the rest of the lab sees (pose model, views, blur tools). It equals raw,
//         or in slow shutter mode the average of the last few raw frames.
const frameCanvas = makeCanvas(640, 480), rawCanvas = makeCanvas(640, 480);
export const frame = {
  canvas: frameCanvas, ctx: readableCtx(frameCanvas),
  raw: rawCanvas, rawCtx: readableCtx(rawCanvas),
  W: 640, H: 480
};
export function setFrameSize(vw, vh) {
  frame.W = 640; frame.H = Math.round(640 * vh / vw) || 480;
  frame.canvas.width = frame.raw.width = frame.W; frame.canvas.height = frame.raw.height = frame.H;
  return frame;
}

// ---------- slow shutter ----------
// A real camera blurs because its shutter stays open while things move. Averaging the last
// n frames fakes a longer exposure (n × one frame time). Fast motion shows up as overlapping
// ghost copies rather than a perfectly smooth smear, but on a fast swing it reads as blur.
export const shutter = { on: false, n: 4, min: 3, max: 6 };
export class FrameAverager {
  constructor(capacity = shutter.max) { this.cap = capacity; this.frames = []; this.sum = null; }
  reset() { this.frames.length = 0; }
  // Store the frame currently in ctx (w×h), keeping only the most recent `cap` frames.
  push(ctx, w, h) {
    const d = ctx.getImageData(0, 0, w, h).data;
    if (this.frames.length && this.frames[0].length !== d.length) this.reset();
    if (this.frames.length >= this.cap) this.frames.shift();
    this.frames.push(d);
  }
  // Draw the average of the last n stored frames into ctx.
  render(ctx, w, h, n) {
    const fr = this.frames.slice(-n);
    if (!fr.length || fr[0].length !== w * h * 4) return;
    if (!this.sum || this.sum.length !== fr[0].length) this.sum = new Uint16Array(fr[0].length);
    const sum = this.sum, len = sum.length, k = fr.length;
    sum.set(fr[0]);
    for (let f = 1; f < k; f++) { const d = fr[f]; for (let i = 0; i < len; i++) sum[i] += d[i]; }
    const out = ctx.createImageData(w, h), o = out.data;
    for (let i = 0; i < len; i++) o[i] = sum[i] / k;
    ctx.putImageData(out, 0, 0);
  }
}
// Approximate exposure for n averaged frames at 30 fps, for labels.
export const exposureMs = n => Math.round(n * 1000 / 30);

// ---------- downscaling ----------
// RGBA pixels to luma (Rec. 601 weights).
export function toGray(d, n = d.length / 4) {
  const g = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  return g;
}
// Shrink src into ctx (whose canvas must be w×h) and return its luma.
export function downscaleGray(ctx, src, w, h) {
  ctx.drawImage(src, 0, 0, w, h);
  return toGray(ctx.getImageData(0, 0, w, h).data, w * h);
}

// ---------- block matching ----------
// Find the shift (dx, dy) within ±search that best maps the block at (x0, y0, bw, bh)
// in `cur` back onto `prev`, by sum of absolute differences. Both are w×h luma arrays.
// `step` subsamples the block; `penalty` adds penalty·(dx² + dy²) to prefer small motions.
export function blockMatch(cur, prev, w, h, x0, y0, bw, bh, search, step = 1, penalty = 0) {
  let best = Infinity, bdx = 0, bdy = 0;
  for (let dy = -search; dy <= search; dy++) for (let dx = -search; dx <= search; dx++) {
    let cost = (dx * dx + dy * dy) * penalty;
    scan: for (let y = y0; y < y0 + bh; y += step) {
      const sy = clamp(y - dy, 0, h - 1) * w;
      for (let x = x0; x < x0 + bw; x += step) {
        cost += Math.abs(cur[y * w + x] - prev[sy + clamp(x - dx, 0, w - 1)]);
        if (cost >= best) break scan;   // can no longer win
      }
    }
    if (cost < best) { best = cost; bdx = dx; bdy = dy; }
  }
  return [bdx, bdy];
}
