import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { JSDOM } from 'jsdom';
import { setupCtfIntro } from '../src/scripts/ctfIntro.ts';

// Exercise the controller against built markup, including every boat layer.
const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');

function mount(t) {
  const dom = new JSDOM(html, { url: 'https://hc27.test', pretendToBeVisual: true });
  const { window } = dom;
  window.matchMedia = (query) => ({
    matches: query.includes('prefers-reduced-motion'),
    addEventListener() {},
  });
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new window.Event('close'));
  };
  globalThis.window = window;
  globalThis.document = window.document;
  setupCtfIntro();
  t.after(() => { window.close(); delete globalThis.window; delete globalThis.document; });
  const query = (selector) => {
    const element = window.document.querySelector(selector);
    assert.ok(element, `Missing ${selector}`);
    return element;
  };
  return { window, query, click: (selector) => query(selector).click() };
}

function collectAll(app) {
  for (const button of app.window.document.querySelectorAll('[data-ctf-collectible]')) button.click();
  app.click('[data-ctf-rock]');
  app.click('[data-ctf-crafting-table]');
  assert.equal(app.query('[data-ctf-crafting-dialog]').open, true);
}

function dragEvent(app, type, data) {
  const event = new app.window.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: data });
  return event;
}

test('accept protected material drags without reading payloads until drop', (t) => {
  const app = mount(t);
  collectAll(app);
  const slot = app.query('[data-ctf-craft-slot][data-index="6"]');
  const over = dragEvent(app, 'dragover', {
    types: ['text/ctf-item'],
    getData() { assert.fail('dragover cannot read protected data'); },
  });
  slot.dispatchEvent(over);
  assert.equal(over.defaultPrevented, true);
  assert.equal(slot.classList.contains('is-drop-target'), true);
  slot.dispatchEvent(dragEvent(app, 'drop', { getData: () => 'log' }));
  assert.match(slot.getAttribute('aria-label'), /contains Log/);
  assert.equal(app.query('[data-ctf-craft-inventory] [data-item-type="log"]').getAttribute('aria-label'), 'Log, 2 available');
});

test('ignore unrelated drags and invalid material payloads', (t) => {
  const app = mount(t);
  collectAll(app);
  const slot = app.query('[data-ctf-craft-slot]');
  const before = app.query('[data-ctf-craft-inventory]').textContent;
  const over = dragEvent(app, 'dragover', { types: ['text/plain'] });
  slot.dispatchEvent(over);
  assert.equal(over.defaultPrevented, false);
  slot.dispatchEvent(dragEvent(app, 'drop', { getData: () => 'not-a-material' }));
  assert.equal(slot.classList.contains('is-filled'), false);
  assert.equal(app.query('[data-ctf-craft-inventory]').textContent, before);
});

test('the six-item recipe with glue crafts a paddle and sails every boat layer', async (t) => {
  const app = mount(t);
  collectAll(app);
  for (const [material, slots] of [['stick', [1, 4]], ['log', [6, 7, 8]], ['glue', [0]]]) {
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
});
