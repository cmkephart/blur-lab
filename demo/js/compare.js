// Step 4: the original frame, simulated events, and both training images side by side,
// with how well the same pose model tracks the arms in each.
import { $, frame } from "./util.js";
import { pose, detect, drawSkeleton, armScore } from "./pose.js";
import { buildBlurA, topPatches } from "./fixA.js";
import { buildBlurB, drawEvents } from "./fixB.js";

function paintScore(id, lm) {
  const has = pose.state === "ready", s = armScore(lm);
  $("#" + id).textContent = has ? (lm ? (s * 100).toFixed(0) + "%" : "lost") : "-";
  $("#" + id + "b").style.width = has ? (s * 100).toFixed(0) + "%" : "0%";
}

export function renderCompare([c1, c2, c3, c4], opts) {
  c1.drawImage(frame.canvas, 0, 0); drawSkeleton(c1, pose.live);
  drawEvents(c2, opts.showFlow);
  const outA = buildBlurA(topPatches(opts.nPatch), opts); c3.drawImage(outA, 0, 0);
  const outB = buildBlurB(opts); c4.drawImage(outB, 0, 0);
  drawSkeleton(c3, detect("a", outA));
  drawSkeleton(c4, detect("b", outB));
  paintScore("cO", pose.live); paintScore("cA", pose.a); paintScore("cB", pose.b);
}
