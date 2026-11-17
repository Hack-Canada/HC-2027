import assert from 'node:assert/strict';
import { createDockBridgeMotion } from '../src/lib/dockBridgeMotion.ts';

// Verify camera continuity and the two real document-flow handoffs, including
// tall screens where the incoming scene needs extra sand to stay out of view.
for (const [width, height] of [[1497, 806], [820, 1180], [390, 844], [3440, 1440]]) {
  const dockHeight = width < 400 ? width * 1.15 * 1114 / 1362 : width * 1114 / 1440;
  const dockFocus = { x: width * 0.5, y: dockHeight * (width < 400 ? 0.82 : 0.85) };
  const centerY = Math.min(height * 0.52, dockFocus.y * 0.8);
  const gap = Math.max(240, width * 0.2, height * 1.12 + dockFocus.y - centerY - dockHeight);
  const outgoingHeight = dockHeight + gap;
  const incomingHeight = Math.max(height * 1.4, width < 400 ? width * 1.813 - 72 : width * 1.05);
  const bridgeHeight = width * (width < 400 ? 1.5 : 0.9785) * 1703 / 1409;
  const geometry = {
    width, height, dockFocus, dockHeight, outgoingHeight, incomingHeight, bridgeHeight,
    bridgeFocus: { x: width * 0.51, y: bridgeHeight * 0.34 },
  };
  const motion = createDockBridgeMotion(geometry);
  const first = motion.frameAt(0);
  assert.equal(first.outgoing.scale, 1);
  assert.ok(first.outgoing.x === 0 && first.outgoing.y === 0);
  assert.equal(first.outgoing.opacity, 1);
  assert.equal(motion.frameAt(motion.approach).blurPx, 0);
  assert.ok(outgoingHeight - motion.approach > height, 'bridge stays below the locked dock');

  let previousBlur = 0;
  for (let i = 1; i <= 20; i++) {
    const at = motion.approach + (motion.zoomEnd - motion.approach) * i / 20;
    const { outgoing: camera, blurPx } = motion.frameAt(at);
    assert.ok(Math.abs(dockFocus.x * camera.scale + camera.x - dockFocus.x) < 0.001, 'zoom holds the same horizontal point');
    assert.ok(Math.abs(dockFocus.y * camera.scale + camera.y - centerY) < 0.001, 'zoom holds the last plank vertically');
    assert.ok(blurPx > previousBlur, 'the dock softens throughout the zoom');
    previousBlur = blurPx;
  }
  assert.equal(motion.frameAt((motion.zoomEnd + motion.dissolveEnd) / 2).blurPx, previousBlur);
  assert.equal(motion.frameAt(motion.dissolveEnd).blurPx, previousBlur);
  for (const boundary of [motion.approach, motion.zoomEnd, motion.dissolveEnd, motion.pullbackEnd]) {
    const before = motion.frameAt(boundary - 0.001);
    const after = motion.frameAt(boundary + 0.001);
    assert.ok(Math.abs(before.blurPx - after.blurPx) < 0.001, `no visible blur jump at ${boundary}`);
    for (const key of ['outgoing', 'incoming']) {
      if (Math.min(before[key].opacity, after[key].opacity) < 0.01) continue;
      // Incoming is uncovered beneath the outgoing layer at the dissolve start.
      if (key === 'incoming' && boundary === motion.zoomEnd) continue;
      for (const property of ['scale', 'x', 'y']) {
        assert.ok(Math.abs(before[key][property] - after[key][property]) < 0.05, `no visible camera jump at ${boundary}`);
      }
    }
  }
  let previousScale = Infinity;
  let previousFocusY = -Infinity;
  for (let i = 0; i <= 100; i++) {
    const distance = motion.dissolveEnd + 0.001 + (motion.pullbackEnd - motion.dissolveEnd - 0.002) * i / 100;
    const { incoming, blurPx } = motion.frameAt(distance);
    const focusY = (centerY - outgoingHeight - incoming.y) / incoming.scale;
    assert.ok(incoming.scale <= previousScale + 0.0001, 'pullback continuously zooms out');
    assert.ok(focusY >= previousFocusY - 0.0001, 'camera continues down the bridge');
    assert.ok(blurPx < previousBlur, 'the bridge sharpens throughout the pullback');
    previousScale = incoming.scale;
    previousFocusY = focusY;
    previousBlur = blurPx;
  }
  assert.equal(motion.frameAt(motion.pullbackEnd).blurPx, 0);
  const last = motion.frameAt(motion.travel);
  assert.equal(last.blurPx, 0);
  assert.ok(Math.abs(last.incoming.scale - 1) < 0.0001);
  assert.ok(Math.abs(last.incoming.x) < 0.0001);
  assert.ok(Math.abs(last.incoming.y + motion.naturalTravel) < 0.0001, 'exit matches natural document flow');
  assert.ok(Math.abs(outgoingHeight + incomingHeight + last.incoming.y - height) < 0.0001, 'no gap at the following section');
  console.log(`PASS ${width}×${height}: fixed focal point, continuous blur and handoffs, descending pullback, seamless exit`);
}
