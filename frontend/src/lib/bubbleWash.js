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
 * @property {number} start progress at which it begins entering from below
 * @property {number} dur   how much progress its full travel takes (smaller = faster)
 * @property {number} drift horizontal sway amplitude, px
 * @property {number} rot   total rotation over its travel, degrees
 * @property {number} phase offsets the sway so neighbours don't move in lockstep
 * @property {1|2|3} depth  1 back (dim, slow, blurred) · 2 mid · 3 front (fast, crisp)
 * @property {1|2|3} art    which bubble drawing
 * @property {1|2|3} tier   1 shows on mobile, <=2 tablet, <=3 desktop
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

/**
 * Generates one deterministic layer of bubbles (fixed seed, so the layout is
 * identical on every visit and while scrubbing backwards).
 *
 * Density builds gradually: bubble `i`'s `start` is spread across progress by
 * its index (early index = starts near t=0, alone; late index = starts later,
 * once earlier bubbles are already in flight) — so the number of bubbles
 * concurrently on screen grows from "just one" toward "many" as the user keeps
 * scrolling, rather than the whole set entering in a single synchronized burst.
 *
 * Mobile gets only every `mobileEvery`-th small bubble (tier 1); the rest of
 * the small ones plus every mid/large bubble only appear from tablet width up
 * (tier 2/3) — so mobile stays calm while laptop/desktop get a fuller, more
 * scattered field.
 */
// Heading text (e.g. "Sponsors") sits centred in this x-range on every section
// the wash plays over. Large/bold bubbles are excluded from it, and anything
// that does land there is forced small and dim, so headings stay legible
// through the whole transition rather than only at one moment.
const TEXT_SAFE_MIN = 32;
const TEXT_SAFE_MAX = 78;

function buildBubbles(count, seed, { sizeMin, sizeMid, sizeMax, mobileEvery = 3 }) {
  const rnd = mulberry32(seed);
  const out = [];
  for (let i = 0; i < count; i++) {
    const r = rnd();
    // Seven narrower bands with jitter wide enough to overlap its neighbours,
    // so the field reads as a continuous spread rather than discrete clumps
    // (five wider bands still read as columns), pulled in slightly from the
    // very edges.
    const band = i % 7;
    const x = Math.max(2, Math.min(98, +(4 + band * 13.7 + rnd() * 12).toFixed(1)));
    const inTextSafeColumn = x >= TEXT_SAFE_MIN && x <= TEXT_SAFE_MAX;

    const size = Math.round(
      inTextSafeColumn
        ? sizeMin + rnd() * (sizeMid - sizeMin) * 0.6
        : r < 0.55
          ? sizeMin + rnd() * (sizeMid - sizeMin)
          : r < 0.88
            ? sizeMid + rnd() * (sizeMax - sizeMid) * 0.6
            : sizeMax * 0.6 + rnd() * sizeMax * 0.4,
    );
    // Curved (not linear) so early bubbles stay sparse even as total counts
    // grow — density should still build from "just one" at the very start
    // regardless of how many bubbles are in the full set. Exponent < 1 pushes
    // most indices' start times LATER (sqrt(x) > x for 0<x<1), concentrating
    // more of the set toward higher t instead of spreading evenly.
    const frac = Math.pow(i / Math.max(1, count - 1), 0.5);
    // Capped at 0.62 so every bubble, at its widest possible duration, still
    // fully completes (fades back to 0) at or before t=0.98 — otherwise a
    // bubble could still be mid-fade when the overlay's hard t>=0.999 cutoff
    // hides it, which reads as an abrupt snap rather than a gradual clearing.
    const start = +Math.max(0.02, Math.min(0.62, 0.02 + frac * 0.55 + (rnd() - 0.5) * 0.1)).toFixed(3);
    const maxDur = Math.max(0.28, 0.98 - start);
    const dur = +Math.min(maxDur, 0.4 + rnd() * 0.35).toFixed(3);
    const small = size <= sizeMid;
    const depth = inTextSafeColumn ? 1 : small ? 1 + Math.round(rnd()) : rnd() < 0.5 ? 2 : 3;
    const tier = small ? (i % mobileEvery === 0 ? 1 : 2) : rnd() < 0.5 ? 2 : 3;
    out.push({
      x,
      size,
      start,
      dur,
      drift: +((rnd() * 20 + 6) * (rnd() < 0.5 ? -1 : 1)).toFixed(1),
      rot: +((rnd() * 10 + 4) * (rnd() < 0.5 ? -1 : 1)).toFixed(1),
      phase: +(rnd() * 3).toFixed(2),
      depth,
      art: size <= sizeMid ? 1 : size < sizeMax * 0.8 ? 2 : 3,
      tier,
      foam: !small,
    });
  }
  return out;
}

/**
 * Two layers: a smaller set of crisper "feature" bubbles (bigger, but capped
 * well short of the old giants) and a finer, more numerous "foam" field of
 * small ones filling in around them. Both are calmer and smaller than before —
 * no single bubble is large enough to read as a glob.
 * @type {Bubble[]}
 */
export const BUBBLES = [
  ...buildBubbles(18, 0x0b0b13, { sizeMin: 100, sizeMid: 160, sizeMax: 220, mobileEvery: 2 }),
  ...buildBubbles(68, 0x5eed1e, { sizeMin: 50, sizeMid: 90, sizeMax: 150, mobileEvery: 2 }),
];

/** Per-depth base opacity: background bubbles read dimmer than foreground ones. */
export const LAYER_OPACITY = [0, 0.55, 0.85, 1];

export const ART_SRC = ["", "/figma/bubble1.webp", "/figma/bubble1.webp", "/figma/bubble1.webp"];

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
  const yStart = vh + px * 0.5;
  const yEnd = -(px + vh * 0.06);
  const y = yStart + (yEnd - yStart) * e;
  const topFadeLinear = clamp01(y / (vh * 0.32));
  const topFade = topFadeLinear * topFadeLinear;
  return {
    visible: true,
    p,
    y,
    dx: Math.sin(p * Math.PI * 1.15 + b.phase) * b.drift,
    rot: b.rot * e,
    scale: 1 + 0.05 * Math.sin(Math.PI * p),
    opacity: clamp01(Math.min(p / 0.1, 1) * Math.min((1 - p) / 0.14, 1)) * LAYER_OPACITY[b.depth] * topFade,
  };
}

/**
 * Opacity of the faint backing wash behind the bubbles.
 *
 * Kept deliberately subtle — this used to be an opaque wall that hid the
 * outgoing section; now the bubbles themselves carry the transition and this
 * only adds a light underwater tint, never enough to fade the background much.
 */
export function veilOpacity(t) {
  return Math.sin(Math.PI * clamp01(t)) ** 2 * 0.16;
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
 * 900px-tall viewport, and on a short window a big bubble would swallow more of
 * the screen than intended.
 */
export function sizeScaleFrom(viewportWidth, viewportHeight) {
  const byHeight = Math.max(0.6, Math.min(1.1, viewportHeight / 900));
  return sizeScaleFor(viewportWidth) * byHeight;
}
