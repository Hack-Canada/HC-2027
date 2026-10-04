import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { addAlphaHitGuard } from '../src/lib/alphaHitGuard.ts';

function fixture({ alpha = 255, complete = true, sampleFails = false } = {}) {
  const dom = new JSDOM('<div data-alpha-drag><img data-alpha-mask /></div>');
  const { window } = dom;
  const element = window.document.querySelector('div');
  const image = element.querySelector('img');
  Object.assign(globalThis, {
    document: window.document,
    HTMLImageElement: window.HTMLImageElement,
    getComputedStyle: () => ({ transform: 'none' }),
  });
  for (const node of [element, image]) {
    Object.defineProperties(node, {
      offsetWidth: { value: 9 }, offsetHeight: { value: 9 },
    });
  }
  Object.defineProperties(image, {
    complete: { configurable: true, value: complete },
    naturalWidth: { value: 9 }, naturalHeight: { value: 9 },
  });
  // A 10x CSS scale must still select the same intrinsic alpha pixel.
  element.getBoundingClientRect = () => ({ left: 0, top: 0, width: 90, height: 90 });
  let samples = 0;
  const rgba = new Uint8ClampedArray(9 * 9 * 4);
  // Nonzero RGB in transparent pixels must not make them draggable.
  for (let i = 0; i < rgba.length; i += 4) rgba[i] = 255;
  rgba[(4 * 9 + 4) * 4 + 3] = alpha;
  window.HTMLCanvasElement.prototype.getContext = () => ({
    drawImage() { if (sampleFails) throw new Error('tainted canvas'); },
    getImageData() { samples += 1; return { data: rgba }; },
  });
  addAlphaHitGuard(element);
  return {
    image, element,
    samples: () => samples,
    press(x, y) {
      const event = new window.MouseEvent('pointerdown', {
        clientX: x * 10, clientY: y * 10, bubbles: true, cancelable: true,
      });
      element.dispatchEvent(event);
      return event;
    },
    load() {
      Object.defineProperty(image, 'complete', { value: true });
      image.dispatchEvent(new window.Event('load'));
    },
  };
}

test('untouched and newly loaded artwork does no sampling; first press samples once', () => {
  const f = fixture({ complete: false });
  assert.equal(f.samples(), 0);
  f.load();
  assert.equal(f.samples(), 0);
  assert.equal(f.press(4, 4).defaultPrevented, false);
  assert.equal(f.samples(), 1);
  assert.equal(f.press(4, 4).defaultPrevented, false);
  assert.equal(f.samples(), 1);
});

test('transparent corners reject dragging, including propagation to the drag handler', () => {
  const f = fixture();
  let dragPresses = 0;
  f.element.addEventListener('pointerdown', () => { dragPresses += 1; });
  assert.equal(f.press(0, 0).defaultPrevented, true);
  assert.equal(dragPresses, 0);
  assert.equal(f.press(4, 4).defaultPrevented, false);
  assert.equal(dragPresses, 1);
  assert.equal(f.press(3, 4).defaultPrevented, false, 'one pixel edge tolerance remains');
});

test('native alpha threshold remains greater than 16', () => {
  assert.equal(fixture({ alpha: 16 }).press(4, 4).defaultPrevented, true);
  assert.equal(fixture({ alpha: 17 }).press(4, 4).defaultPrevented, false);
});

test('unloaded and unsampleable images retain the rectangular fallback', () => {
  assert.equal(fixture({ complete: false }).press(0, 0).defaultPrevented, false);
  assert.equal(fixture({ sampleFails: true }).press(0, 0).defaultPrevented, false);
});
