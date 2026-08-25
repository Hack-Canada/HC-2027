/**
 * Exercises the real bubble-wash config against the spec'd timeline.
 *
 * The browser preview pane pauses requestAnimationFrame while it is backgrounded,
 * so scroll-scrubbed state cannot be measured reliably in it. `bubbleState` is a
 * pure function, so the arc is checked here instead: bubble count on screen and
 * the fraction of the viewport covered, sampled across progress.
 *
 * Design intent (gradual underwater build, not a top-down screen wipe):
 *   - Bubbles enter below the viewport and travel upward past the top.
 *   - Density starts near zero (a bubble or two) and increases as t grows —
 *     no synchronized mid-transition peak/wall.
 *   - Coverage and veil opacity stay low throughout: bubbles are decorative,
 *     never an opaque blanket hiding the section behind.
 *
 *   node scripts/bubble-wash-check.mjs
 */
import {
  BUBBLES,
  bubbleState,
  tierFor,
  sizeScaleFrom,
  idleOffset,
  veilOpacity,
} from "../src/lib/bubbleWash.js";

const VW = 1440;
const VH = 900;

function sample(t, viewportWidth = VW, vh = VH) {
  const maxTier = tierFor(viewportWidth);
  const scale = sizeScaleFrom(viewportWidth, vh);
  const active = BUBBLES.filter((b) => b.tier <= maxTier);

  const G = 64;
  const grid = new Uint8Array(G * G);
  let onScreen = 0;
  const centres = [];

  for (const b of active) {
    const s = bubbleState(b, t, vh, scale);
    if (!s.visible || s.opacity < 0.06) continue;
    const px = b.size * scale;
    const cx = (b.x / 100) * viewportWidth + s.dx;
    const cy = s.y + px / 2;
    if (cy + px / 2 < 0 || cy - px / 2 > vh) continue;
    onScreen++;
    centres.push(cy);
    const rad = (px / 2) * 0.92 * s.scale;
    for (let gy = 0; gy < G; gy++) {
      for (let gx = 0; gx < G; gx++) {
        const sx = ((gx + 0.5) * viewportWidth) / G;
        const sy = ((gy + 0.5) * vh) / G;
        if ((sx - cx) ** 2 + (sy - cy) ** 2 <= rad * rad) grid[gy * G + gx] = 1;
      }
    }
  }
  let covered = 0;
  for (const c of grid) covered += c;
  centres.sort((a, b) => a - b);
  return {
    onScreen,
    coverage: covered / (G * G),
    medianY: centres.length ? centres[Math.floor(centres.length / 2)] : null,
    veil: veilOpacity(t),
  };
}

let failures = 0;
const check = (label, ok, detail) => {
  if (!ok) failures++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  — ${detail}` : ""}`);
};

console.log(`\nBubble wash — ${BUBBLES.length} bubbles, viewport ${VW}x${VH}\n`);
console.log("    t   onScreen  coverage  medianY  veil");
const rows = {};
for (let i = 0; i <= 20; i++) {
  const t = i / 20;
  const s = sample(t);
  rows[t.toFixed(2)] = s;
  const bar = "#".repeat(Math.round(s.coverage * 40));
  console.log(
    `  ${t.toFixed(2)}   ${String(s.onScreen).padStart(5)}   ${(s.coverage * 100)
      .toFixed(0)
      .padStart(6)}%   ${String(s.medianY === null ? "-" : Math.round(s.medianY)).padStart(6)}  ${s.veil.toFixed(2)}  ${bar}`,
  );
}

console.log("\nTimeline expectations:");
check("t=0.00 nothing on screen", rows["0.00"].onScreen === 0, `${rows["0.00"].onScreen} bubbles`);
check(
  "t=0.10 at most a handful of individual bubbles (1-6)",
  rows["0.10"].onScreen >= 1 && rows["0.10"].onScreen <= 6,
  `${rows["0.10"].onScreen} bubbles`,
);
check(
  "density builds through the first two-thirds: 0.10 < 0.35 < 0.60 (individual bubbles growing to many)",
  rows["0.10"].onScreen < rows["0.35"].onScreen && rows["0.35"].onScreen < rows["0.60"].onScreen,
  `${rows["0.10"].onScreen} -> ${rows["0.35"].onScreen} -> ${rows["0.60"].onScreen}`,
);
check(
  "stays well above the opening count through the end (no snap back to near-zero)",
  rows["0.85"].onScreen > rows["0.10"].onScreen * 3,
  `${rows["0.10"].onScreen} -> ${rows["0.85"].onScreen}`,
);
check(
  "coverage never blankets the screen — stays under 45% at every sample (a wall was 90%+)",
  Object.values(rows).every((r) => r.coverage < 0.45),
  `peak ${(Math.max(...Object.values(rows).map((r) => r.coverage)) * 100).toFixed(0)}%`,
);
check(
  "veil stays subtle — never fades the background much (< 0.2 at every sample)",
  Object.values(rows).every((r) => r.veil < 0.2),
  `peak veil ${Math.max(...Object.values(rows).map((r) => r.veil)).toFixed(2)}`,
);
check(
  "every bubble travels strictly upward (bottom to top)",
  BUBBLES.every((b) => {
    let prev = Infinity;
    for (let i = 1; i < 20; i++) {
      const s = bubbleState(b, b.start + (i / 20) * b.dur, VH, 1);
      if (!s.visible) continue;
      if (s.y > prev) return false;
      prev = s.y;
    }
    return true;
  }),
);
check(
  "no abrupt jump: coverage never more than doubles between adjacent samples (count alone can ramp faster during the early build-up)",
  (() => {
    const ks = Object.keys(rows);
    for (let i = 1; i < ks.length; i++) {
      const prev = rows[ks[i - 1]].coverage;
      const cur = rows[ks[i]].coverage;
      if (prev >= 0.03 && cur > prev * 2 + 0.02) return false;
    }
    return true;
  })(),
);

check(
  "idle sway keeps bubbles moving with scroll held still",
  (() => {
    // Same t, two moments in time: every bubble should have shifted a little.
    const a = BUBBLES.map((b) => idleOffset(b, 0));
    const c = BUBBLES.map((b) => idleOffset(b, 1400));
    return BUBBLES.every(
      (_, i) => Math.abs(a[i].dx - c[i].dx) + Math.abs(a[i].dy - c[i].dy) + Math.abs(a[i].rot - c[i].rot) > 0.2,
    );
  })(),
);
check(
  "idle sway stays subtle (under 8px, 2.5deg)",
  BUBBLES.every((b) => {
    for (let ms = 0; ms < 20000; ms += 137) {
      const o = idleOffset(b, ms);
      if (Math.abs(o.dx) > 8 || Math.abs(o.dy) > 8 || Math.abs(o.rot) > 2.5) return false;
      if (Math.abs(o.scale - 1) > 0.02) return false;
    }
    return true;
  }),
);

console.log("\nResponsive density:");
for (const [label, w] of [["mobile", 390], ["tablet", 820], ["desktop", 1440]]) {
  const n = BUBBLES.filter((b) => b.tier <= tierFor(w)).length;
  const vhFor = w < 640 ? 780 : 900;
  const big = BUBBLES.filter((b) => b.tier <= tierFor(w) && b.size * sizeScaleFrom(w, vhFor) >= 150).length;
  const peak = sample(0.5, w, vhFor);
  console.log(
    `  ${label.padEnd(8)} ${String(n).padStart(2)} bubbles, ${big} large, peak coverage ${(peak.coverage * 100).toFixed(0)}%`,
  );
}
// Pulled back down from the previous round's 158 total per feedback that it
// had gotten too dense/clumped — spread over more (narrower) bands instead so
// it still reads as present rather than sparse, while being lighter-weight
// (fewer concurrent elements at peak) for scroll performance too. No tier
// should carry giant bubbles regardless of density.
const mob = BUBBLES.filter((b) => b.tier <= tierFor(390)).length;
const tab = BUBBLES.filter((b) => b.tier <= tierFor(820)).length;
check("mobile density in 20-50 (clearly present, still calmer than tablet/desktop)", mob >= 20 && mob <= 50, `${mob}`);
check("tablet density in 55-100 (more scatter than mobile)", tab >= 55 && tab <= 100, `${tab}`);
check("desktop density in 70-110 (fuller, most scattered)", BUBBLES.length >= 70 && BUBBLES.length <= 110, `${BUBBLES.length}`);
check(
  "no giant bubbles anywhere — nothing exceeds 220px at desktop scale",
  BUBBLES.every((b) => b.size <= 220),
  `max ${Math.max(...BUBBLES.map((b) => b.size))}px`,
);
check(
  "mobile stays calm — no bubble over 130px scaled at mobile size",
  BUBBLES.filter((b) => b.tier === 1).every((b) => b.size * sizeScaleFrom(390, 780) <= 130),
  `max mobile-scaled ${Math.max(0, ...BUBBLES.filter((b) => b.tier === 1).map((b) => b.size * sizeScaleFrom(390, 780))).toFixed(0)}px`,
);

console.log(`\n${failures === 0 ? "All checks passed." : `${failures} check(s) failed.`}\n`);
process.exit(failures === 0 ? 0 : 1);
