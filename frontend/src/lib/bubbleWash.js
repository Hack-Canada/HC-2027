/**
 * Bubble-wash transition: configuration and motion maths.
 *
 * Kept as a plain module so the same data and functions drive the rendered
 * component AND can be exercised directly by Node (see scripts/bubble-wash-check.mjs).
 * Nothing here touches the DOM or reads the clock — `bubbleState` is a pure
 * function of scroll progress, so the transition is fully scrubbable and
 * deterministic.
 */

/**
 * @typedef {object} Bubble
 * @property {number} x     horizontal position, % of viewport width
 * @property {number} size  diameter in px at desktop scale
 * @property {number} start progress at which it begins entering from above
 * @property {number} dur   how much progress its full travel takes (smaller = faster)
 * @property {number} drift horizontal sway amplitude, px
 * @property {number} rot   total rotation over its travel, degrees
 * @property {number} phase offsets the sway so neighbours don't move in lockstep
 * @property {1|2|3} depth  1 back (dim, slow, blurred) · 2 mid · 3 front (fast, crisp)
 * @property {1|2|3} art    which bubble drawing
 * @property {1|2|3} tier   1 shows on mobile, <=2 tablet, <=3 desktop
 */

/**
 * Deterministic bubble set — never regenerated at runtime, so the wash looks
 * identical every visit and while scrubbing backwards.
 *
 * Positions are clustered on purpose: knots around x 4-26, 43-64 and 74-94 with
 * thinner gaps near 30 and 68, so the wall has texture instead of reading as an
 * evenly spaced grid. `start`/`dur` are tuned so most bubbles sit mid-viewport
 * around t=0.5 (peak coverage) and the wall has cleared by t~0.8, leaving five
 * late stragglers that drift out by t=1.
 * @type {Bubble[]}
 */
export const BUBBLES = [
  // ── back layer: small, dim, slow, softly out of focus ──
  { x: 6, size: 90, start: 0.0, dur: 0.78, drift: 18, rot: -14, phase: 0.2, depth: 1, art: 1, tier: 3 },
  { x: 14, size: 56, start: 0.158, dur: 0.702, drift: -14, rot: 10, phase: 1.1, depth: 1, art: 2, tier: 3 },
  { x: 22, size: 122, start: 0.0, dur: 0.78, drift: 22, rot: 8, phase: 2.0, depth: 1, art: 3, tier: 1 },
  { x: 35, size: 73, start: 0.187, dur: 0.683, drift: -20, rot: -9, phase: 0.7, depth: 1, art: 1, tier: 3 },
  { x: 47, size: 140, start: 0.0, dur: 0.78, drift: 16, rot: 12, phase: 1.6, depth: 1, art: 2, tier: 3 },
  { x: 56, size: 82, start: 0.216, dur: 0.654, drift: -16, rot: -11, phase: 2.6, depth: 1, art: 3, tier: 3 },
  { x: 68, size: 109, start: 0.0, dur: 0.78, drift: 20, rot: 7, phase: 0.4, depth: 1, art: 1, tier: 3 },
  { x: 79, size: 64, start: 0.173, dur: 0.697, drift: -18, rot: -8, phase: 1.9, depth: 1, art: 2, tier: 3 },
  { x: 88, size: 133, start: 0.0, dur: 0.78, drift: 14, rot: 10, phase: 2.3, depth: 1, art: 3, tier: 1 },
  { x: 95, size: 49, start: 0.245, dur: 0.625, drift: -12, rot: -6, phase: 1.3, depth: 1, art: 1, tier: 3 },
  // ── mid layer: the body of the cluster ──
  { x: 8, size: 281, start: 0.129, dur: 0.691, drift: 26, rot: -10, phase: 0.9, depth: 2, art: 3, tier: 1 },
  { x: 18, size: 153, start: 0.202, dur: 0.628, drift: -22, rot: 12, phase: 1.7, depth: 2, art: 1, tier: 2 },
  { x: 26, size: 229, start: 0.086, dur: 0.734, drift: 20, rot: 8, phase: 2.4, depth: 2, art: 2, tier: 2 },
  { x: 33, size: 82, start: 0.26, dur: 0.58, drift: -16, rot: -13, phase: 0.3, depth: 2, art: 1, tier: 3 },
  { x: 43, size: 306, start: 0.158, dur: 0.672, drift: 24, rot: 9, phase: 1.2, depth: 2, art: 3, tier: 1 },
  { x: 51, size: 168, start: 0.231, dur: 0.609, drift: -20, rot: -11, phase: 2.8, depth: 2, art: 2, tier: 2 },
  { x: 59, size: 255, start: 0.115, dur: 0.705, drift: 18, rot: 11, phase: 0.6, depth: 2, art: 1, tier: 2 },
  { x: 64, size: 102, start: 0.289, dur: 0.561, drift: -14, rot: -7, phase: 1.5, depth: 2, art: 2, tier: 3 },
  { x: 74, size: 293, start: 0.173, dur: 0.657, drift: 22, rot: 10, phase: 2.1, depth: 2, art: 3, tier: 1 },
  { x: 83, size: 161, start: 0.216, dur: 0.624, drift: -24, rot: -9, phase: 0.8, depth: 2, art: 1, tier: 2 },
  { x: 91, size: 237, start: 0.1, dur: 0.72, drift: 16, rot: 12, phase: 1.8, depth: 2, art: 2, tier: 1 },
  { x: 39, size: 122, start: 0.303, dur: 0.547, drift: -18, rot: -10, phase: 2.5, depth: 2, art: 1, tier: 2 },
  // ── front layer: the big ones that do the actual covering ──
  { x: 4, size: 433, start: 0.245, dur: 0.555, drift: 30, rot: -8, phase: 1.0, depth: 3, art: 3, tier: 1 },
  { x: 21, size: 497, start: 0.187, dur: 0.603, drift: -28, rot: 9, phase: 2.2, depth: 3, art: 2, tier: 1 },
  { x: 45, size: 459, start: 0.274, dur: 0.526, drift: 26, rot: 7, phase: 0.5, depth: 3, art: 1, tier: 1 },
  { x: 62, size: 408, start: 0.216, dur: 0.574, drift: -30, rot: -10, phase: 1.4, depth: 3, art: 3, tier: 1 },
  { x: 80, size: 523, start: 0.289, dur: 0.511, drift: 28, rot: 8, phase: 2.7, depth: 3, art: 2, tier: 1 },
  { x: 94, size: 382, start: 0.202, dur: 0.588, drift: -26, rot: -9, phase: 0.1, depth: 3, art: 1, tier: 1 },
  { x: 31, size: 369, start: 0.318, dur: 0.492, drift: 20, rot: 11, phase: 1.6, depth: 3, art: 3, tier: 1 },
  // ── trailing stragglers: widely spaced, still drifting after the wall passes ──
  { x: 16, size: 71, start: 0.54, dur: 0.44, drift: 14, rot: -8, phase: 0.4, depth: 2, art: 1, tier: 1 },
  { x: 37, size: 43, start: 0.62, dur: 0.37, drift: -10, rot: 6, phase: 1.5, depth: 1, art: 2, tier: 2 },
  { x: 58, size: 92, start: 0.57, dur: 0.41, drift: 16, rot: 9, phase: 2.3, depth: 2, art: 3, tier: 1 },
  { x: 76, size: 51, start: 0.66, dur: 0.34, drift: -12, rot: -7, phase: 0.9, depth: 1, art: 1, tier: 2 },
  { x: 90, size: 79, start: 0.59, dur: 0.39, drift: 12, rot: 8, phase: 1.9, depth: 2, art: 2, tier: 1 },
];

/**
 * Foam layer.
 *
 * The 34 bubbles above are the hand-placed "feature" ones. On their own they peak
 * at roughly 60% of the viewport, and because the art has transparent centres you
 * still read the page straight through the gaps. The reference animation instead
 * packs the screen edge to edge until the outgoing scene is completely hidden, so
 * this fills in around them with a much finer, denser field.
 *
 * Generated rather than hand-written, but from a fixed seed, so the layout is
 * still fully deterministic — identical on every visit and while scrubbing
 * backwards. Nothing here runs per frame; it is built once at module load.
 */
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let z = seed;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}

function buildFoam(count, seed) {
  const rnd = mulberry32(seed);
  const out = [];
  for (let i = 0; i < count; i++) {
    // Bias toward small/medium: the reference foam is many modest bubbles, not a
    // handful of giants.
    const r = rnd();
    const size = Math.round(r < 0.45 ? 62 + rnd() * 70 : r < 0.85 ? 132 + rnd() * 100 : 232 + rnd() * 110);
    // Spread entry times widely so at the peak they blanket the full height
    // rather than clumping into one horizontal ribbon.
    const start = +(0.06 + rnd() * 0.36).toFixed(3);
    const exit = 0.7 + rnd() * 0.14;
    const dur = +Math.max(0.34, exit - start).toFixed(3);
    // Thirds of the screen, with jitter, so the field stays even but not gridded.
    const band = i % 3;
    const x = +(band * 33.3 + rnd() * 36 - 2).toFixed(1);
    const depth = r < 0.4 ? 1 : r < 0.8 ? 2 : 3;
    out.push({
      x: Math.max(-4, Math.min(104, x)),
      size,
      start,
      dur,
      drift: +((rnd() * 22 + 6) * (rnd() < 0.5 ? -1 : 1)).toFixed(1),
      rot: +((rnd() * 12 + 4) * (rnd() < 0.5 ? -1 : 1)).toFixed(1),
      phase: +(rnd() * 3).toFixed(2),
      depth,
      art: 1 + Math.floor(rnd() * 3),
      // A quarter on mobile, three quarters on tablet.
      tier: i % 4 === 0 ? 1 : i % 4 <= 2 ? 2 : 3,
      foam: true,
    });
  }
  return out;
}

BUBBLES.push(...buildFoam(120, 0x5eed1e));

/** Per-depth base opacity: background bubbles read dimmer than foreground ones. */
export const LAYER_OPACITY = [0, 0.55, 0.85, 1];

export const ART_SRC = ["", "/figma/bubble-sm.webp", "/figma/bubble-md.webp", "/figma/bubble-lg.webp"];

export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Near-linear so it tracks the scroll, with just enough ease that the cluster
 * feels carried by water rather than dragged along a rail.
 */
export const ease = (p) => 0.25 * p + 0.75 * (0.5 - 0.5 * Math.cos(Math.PI * p));

/** Density and size step down on small screens. */
export function tierFor(viewportWidth) {
  return viewportWidth < 640 ? 1 : viewportWidth < 1024 ? 2 : 3;
}
export function sizeScaleFor(viewportWidth) {
  return viewportWidth < 640 ? 0.62 : viewportWidth < 1024 ? 0.8 : 1;
}

/**
 * Where a bubble is, and how visible, at transition progress `t`.
 * Pure: same inputs always give the same output.
 *
 * @param {Bubble} b
 * @param {number} t  transition progress, 0-1
 * @param {number} vh viewport height in px
 * @param {number} sizeScale
 * @returns {{visible:boolean, y:number, dx:number, rot:number, scale:number, opacity:number, p:number}}
 */
export function bubbleState(b, t, vh, sizeScale = 1) {
  const p = clamp01((t - b.start) / b.dur);
  if (p <= 0 || p >= 1) {
    return { visible: false, y: 0, dx: 0, rot: 0, scale: 1, opacity: 0, p };
  }
  const e = ease(p);
  const px = b.size * sizeScale;
  // Always travels downward: from above the top edge to below the bottom edge.
  const yStart = -(px + vh * 0.06);
  const yEnd = vh + px * 0.5;
  return {
    visible: true,
    p,
    y: yStart + (yEnd - yStart) * e,
    dx: Math.sin(p * Math.PI * 1.15 + b.phase) * b.drift,
    rot: b.rot * e,
    scale: 1 + 0.05 * Math.sin(Math.PI * p),
    opacity: clamp01(Math.min(p / 0.1, 1) * Math.min((1 - p) / 0.14, 1)) * LAYER_OPACITY[b.depth],
  };
}

/**
 * Opacity of the wash behind the cluster.
 *
 * This is what actually hides the outgoing section. The bubble art has transparent
 * centres, so even a near-total blanket of sprites still reads through; the
 * reference transition is effectively an opaque pale mass with bubble texture over
 * it. A high exponent keeps the wash concentrated in the 0.4-0.6 window so the
 * approach and the clear-out stay light instead of fogging the whole transition.
 */
export function veilOpacity(t) {
  return Math.sin(Math.PI * clamp01(t)) ** 3 * 0.92;
}

/**
 * Continuous idle motion, layered on top of the scroll-driven travel.
 *
 * Without this the whole wall freezes solid the instant scrolling stops, which
 * reads as a static image pasted over the page rather than bubbles suspended in
 * water. The transition itself stays scroll-scrubbed — this only adds a slow
 * sway, bob, tilt and breath, deliberately small and on long periods so it never
 * looks like bouncing or like a self-playing animation.
 *
 * Pure given `ms`, and each bubble's `phase` keeps neighbours out of sync.
 * Periods are prime-ish and mutually indivisible so the motion never visibly loops.
 *
 * @param {Bubble} b
 * @param {number} ms elapsed time in milliseconds
 */
export function idleOffset(b, ms) {
  // Foreground bubbles drift a little more than the distant ones.
  const amp = 0.7 + 0.15 * b.depth;
  const ph = b.phase;
  return {
    dx: Math.sin(ms / 2600 + ph * 2.0) * 6 * amp,
    dy: Math.sin(ms / 3100 + ph * 1.7) * 4 * amp,
    rot: Math.sin(ms / 4200 + ph) * 1.6 * amp,
    scale: 1 + 0.012 * Math.sin(ms / 2900 + ph * 1.3),
  };
}

/**
 * Bubble size multiplier. Width sets the base (density and art scale step down on
 * narrow screens) and height trims it further: the sizes are tuned against a
 * 900px-tall viewport, and on a short window a 440px bubble would swallow most of
 * the screen.
 */
export function sizeScaleFrom(viewportWidth, viewportHeight) {
  const byHeight = Math.max(0.6, Math.min(1.1, viewportHeight / 900));
  return sizeScaleFor(viewportWidth) * byHeight;
}
