import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { setupCtfIntro } from '../src/scripts/ctfIntro.ts';

// Use the production HTML so removing an interaction hook from an Astro
// component fails the same checks as changing its controller.
const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
const storageKey = 'hc27-ctf-intro-v1';

function mount(t, { stored, reducedMotion = false } = {}) {
  const dom = new JSDOM(html, { url: 'https://hc27.test', pretendToBeVisual: true });
  const { window } = dom;
  // JSDOM does not render dialogs or media queries; the controller/state and
  // real generated markup are tested here, and layout is checked in a browser.
  window.matchMedia = () => ({ matches: reducedMotion });
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new window.Event('close'));
  };
  globalThis.window = window;
  globalThis.document = window.document;
  if (stored) window.localStorage.setItem(storageKey, stored);
  setupCtfIntro();
  t.after(() => { window.close(); delete globalThis.window; delete globalThis.document; });

  const query = (selector) => {
    const element = window.document.querySelector(selector);
    assert.ok(element, `Missing ${selector}`);
    return element;
  };
  return {
    window, query,
    state: () => JSON.parse(window.localStorage.getItem(storageKey)),
    click: (selector) => query(selector).click(),
  };
}

function collectAll(app) {
  for (const button of app.window.document.querySelectorAll('[data-ctf-collectible]')) button.click();
  app.click('[data-ctf-rock]');
  app.click('[data-ctf-crafting-table]');
  assert.equal(app.query('[data-ctf-crafting-dialog]').open, true);
  assert.equal(app.query('[data-ctf-progress]').textContent, '6/6 materials');
}

function dragEvent(app, type, data) {
  const event = new app.window.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: data });
  return event;
}

test('a protected drag payload is accepted by type, then read on drop', (t) => {
  const app = mount(t);
  collectAll(app);
  const slot = app.query('[data-ctf-craft-slot][data-index="0"]');
  const over = dragEvent(app, 'dragover', {
    types: ['text/ctf-item'],
    getData() { assert.fail('dragover cannot read protected data'); },
  });
  slot.dispatchEvent(over);
  assert.equal(over.defaultPrevented, true);
  assert.equal(slot.classList.contains('is-drop-target'), true);

  slot.dispatchEvent(dragEvent(app, 'drop', {
    types: ['text/ctf-item'], getData: () => 'log',
  }));
  assert.equal(app.state().inventory.log, 2);
  assert.equal(app.state().grid[0], 'log');
  assert.match(slot.getAttribute('aria-label'), /contains Log/);
});

test('unrelated drag types and invalid payloads do not alter inventory', (t) => {
  const app = mount(t);
  collectAll(app);
  const slot = app.query('[data-ctf-craft-slot]');
  const before = app.state();
  const over = dragEvent(app, 'dragover', { types: ['text/plain'] });
  slot.dispatchEvent(over);
  assert.equal(over.defaultPrevented, false);
  slot.dispatchEvent(dragEvent(app, 'drop', { getData: () => 'not-a-material' }));
  assert.deepEqual(app.state(), before);
});

test('crafting, sailing, completion restore and reset include every boat layer', async (t) => {
  const app = mount(t, { reducedMotion: true });
  collectAll(app);
  for (const [material, slots] of [['log', [0, 1, 2]], ['stick', [4, 7]], ['glue', [5]]]) {
    app.click(`[data-ctf-craft-inventory] [data-item-type="${material}"]`);
    for (const index of slots) app.click(`[data-ctf-craft-slot][data-index="${index}"]`);
  }
  assert.equal(app.query('[data-ctf-craft-button]').disabled, false);
  app.click('[data-ctf-craft-button]');
  assert.equal(app.query('[data-ctf-crafting-dialog]').open, false);
  assert.equal(app.query('[data-ctf-boat-target]').hidden, false);
  app.click('[data-ctf-boat-target]');
  assert.equal(app.window.document.querySelectorAll('[data-ctf-boat-part].ctf-sailing').length, 3);
  await new Promise((resolve) => app.window.setTimeout(resolve, 60));
  assert.equal(app.window.document.querySelectorAll('[data-ctf-boat-part].ctf-sailed-away').length, 3);
  assert.equal(app.query('[data-ctf-shipwrecked]').hidden, false);
  app.click('[data-ctf-shipwrecked]');
  assert.equal(app.query('[data-ctf-unlock-dialog]').open, true);

  const restored = mount(t, { stored: app.window.localStorage.getItem(storageKey) });
  assert.equal(restored.window.document.querySelectorAll('[data-ctf-boat-part].ctf-sailed-away').length, 3);
  assert.equal(restored.query('[data-ctf-shipwrecked]').hidden, false);
  restored.click('[data-ctf-reset]');
  assert.equal(restored.window.localStorage.getItem(storageKey), null);
  assert.equal(restored.window.document.querySelectorAll('.ctf-sailing, .ctf-sailed-away').length, 0);
  assert.equal(restored.query('[data-ctf-shipwrecked]').hidden, true);
  assert.equal(restored.query('[data-ctf-inventory]').hidden, true);
  assert.equal([...restored.window.document.querySelectorAll('[data-ctf-collectible]')].filter((b) => !b.hidden).length, 6);
});
