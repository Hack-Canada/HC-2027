# Performance and security review — 2026-10-04

Reviewed `Hack-Canada/HC-2027` at `324d3c5db37d38b32e74bab3b3cf710d6a1ba744`. This is the main 2027 website. The work used an isolated checkout of the latest `main` and preserved the existing local checkout.

## Coverage

Read all first-party routes, layouts, components, scripts, libraries and data; checked dependency, Astro, TypeScript and CI configuration; inventoried every source/public asset. The baseline contains three Astro routes, 18 components (including inactive components), nine script modules and two library modules. The security scan covered all 57 tracked text files and all 56 SVGs. Independent performance and security reviewers checked the implementation.

The application builds static HTML without a server adapter, API endpoints, authentication, session handling or runtime shared caching. The review covered local source and dependency advisories. It did not probe production or change hosting settings.

## Changes and measurements

All sizes below are encoded bytes. They describe particular resources or build output, not measured production transfer, LCP, frame rate or browser process memory. [Machine-readable measurements](performance-security-measurements-2026-10-04.json) preserve the exact totals.

| Resource | Before | After | Reduction |
| --- | ---: | ---: | ---: |
| Five hero layers when the browser selects 768 px variants | 416,914 | 76,780 | 81.58% |
| Same layers at 1536 px | 416,914 | 198,668 | 52.35% |
| Animated wave | 1,289,055 | 771,640 | 40.14% |
| Bubble artwork | 211,463 | 95,680 | 54.75% |
| Entire build, including all routes and copied public files | 12,932,717 | 11,829,068 | 8.53% |
| Retained hit-mask arrays if all 13 masked illustrations are used | 19,277,228 | 4,819,307 | 75% |

Hero `srcset`/`sizes` describe each full image before clipping. The 3000 px originals remain available for large/high-DPR screens. Chrome selected all five 768 px variants at 390×844 and 820×1180, DPR 1, and original 3000 px art at 1512×806, DPR 2. No horizontal overflow appeared at those widths. Resized assets retain transparent padding and aspect ratio; they are not pixel-identical to originals.

The existing animated WebP replaces a duplicate emitted GIF. Both have 19 frames, 364×1800 dimensions, 250 ms delays and infinite playback. Sharp decoding and black/white compositing comparisons matched; browser playback was inspected. A 24,658-byte still frame serves reduced-motion users. The wave is hidden on phones and remained unrequested in the phone browser check.

The bubble SVG wrapped a PNG. Its replacement is a lossless 534×499 WebP rendered with the complete original SVG bounds. Visible RGBA and alpha pixels match the original in Sharp; RGB values under fully transparent pixels may differ. Chrome comparisons at the largest 220 px bubble size preserve shape and highlights on dark/white backgrounds.

Drag hit masks now sample on the first press and retain alpha alone. Untouched artwork performs no sampling. The original intrinsic grid, threshold, edge tolerance, transform handling and rectangular fallback remain. The array reduction is calculated from dimensions; first-press sampling time and process memory were not benchmarked. Hero CSS animations now respect reduced motion.

HTML grew from 191,601 to 192,547 bytes (gzip 37,389 to 37,687), client JS from 173,344 to 173,363 bytes and CSS from 99,251 to 99,363 bytes. These small additions accompany the responsive images and accessibility rule.

| Mobile original | Mobile optimized |
| --- | --- |
| ![Original mobile hero](review-images/mobile-before.png) | ![Optimized mobile hero](review-images/mobile-after.png) |

![Original and optimized bubble on matching backgrounds](review-images/bubble-comparison.png)

## Security findings

- The lockfile contained `http-cache-semantics` 4.2.0 with high advisory [GHSA-ch52-4w7c-c8xp](https://github.com/advisories/GHSA-ch52-4w7c-c8xp). Updated only that compatible transitive dependency to 4.3.0. A fresh npm audit reports zero advisories. No reachable use of the affected shared authenticated-response cache was found in this static site.
- The original audit wrapper incorrectly returned success when npm reported a registry failure without a vulnerability object. Reproduced with a stub npm returning `ENOTFOUND` and exit 1. The wrapper now preserves npm failures and fails on launch errors/signals; its advisory allowlist is removed. Four subprocess regressions cover success, high-advisory failure, registry failure and missing npm. The npm `precheck:audit` hook runs the audit regressions before the existing live-audit command, and `check:ctf` also runs the shared drag regressions. Existing CI invokes both commands; normal production builds do not require the test-only jsdom dependency. The workflow file remains unchanged because the connected OAuth app cannot push workflow edits; no permission settings were changed.
- Six LinkedIn profile URLs now use HTTPS. One personal HTTP link remains because its HTTPS destination was not verified.

No remotely exploitable first-party defect was confirmed. Static authored JSON-LD escapes `<`; team popup text uses text nodes; CTF material drops validate an explicit whitelist. No unsafe SVG scripts/events/external references or matching credential artifacts were found in the tracked source scan. This is not a complete security guarantee or a full Git-history secret scan.

## Validation

- `npm ci`, production build, `check:audit`, `check:audit-gate`, `check:bubbles`, `check:dock-bridge`, `check:ctf` and `check:drag` passed locally. Node 24.21.0 independently passed the new tests and all existing regression scripts, matching CI's runtime family.
- Chrome production-build checks covered phone/tablet/desktop hero rendering and responsive source selection, desktop About wave playback, illustration drag/snap-back, sponsor rendering, FAQ open/Escape-close/focus return, team popup/Escape-close with an HTTPS profile destination, and the privacy route. CTF behavior is covered by the existing three regression cases. The reduced-motion preference was checked in source; native browser preference emulation was unavailable. No full interactive game walkthrough or exhaustive browser matrix is claimed.
- An isolated `@astrojs/check`/TypeScript run reports the same 37 errors before and after, with no new path/code/message diagnostics. Existing errors are in CTF nullability and the bubble `foam` type. Type checking does **not** pass; no lint command is configured.
- `git diff --check` passed. Remote CI status is reported on the PR after pushing its exact commit.

## Follow-up priorities

1. Bound loader dependence on third-party fonts and the full window load event. Its 15-second fallback prevents permanent blocking, but external font stalls can delay content. Changing that readiness behavior needs separate browser evidence.
2. Profile inactive animation/rAF and persistent `will-change` layers before adding range/visibility gates. Existing in-app browser scroll workarounds and sticky geometry make broad rewrites risky without traces.
3. Review unused public exports with the design owners. Source images total 55,465,014 bytes and public images total 8,079,709 bytes. Twenty-four source assets totaling 50,987,572 bytes had no exact emitted copy in the baseline build, including large sand/undersea SVGs. Their size affects checkout, not current page loading. Dynamically assembled public URLs prevent safe blanket deletion; original design exports were retained.
4. Repair the existing type errors, verify the remaining personal HTTP destination, and assess production headers/DNS/TLS separately. External font services and linked CTF/upstream services remain outside this source review.
