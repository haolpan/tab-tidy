import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { saveAndClose } from '../extension/background/save.js';
import { idleDays } from '../extension/shared/tabs.js';

const page = { id: 1, windowId: 3, url: 'https://a.com/', title: 'A', pinned: false };

function setup(openInWindow = 2) {
  const log = [];
  globalThis.chrome = {
    storage: { local: { async set(entries) { log.push(['save', Object.keys(entries)[0]]); } } },
    tabs: {
      async query() { return Array.from({ length: openInWindow }, () => page); },
      async create() { log.push(['new tab']); },
      async remove(id) { log.push(['close', id]); },
    },
  };
  return log;
}

afterEach(() => { delete globalThis.chrome; });

test('the toolbar button stores the page before closing it', async () => {
  const log = setup();
  assert.equal(await saveAndClose(page), true);
  assert.deepEqual(log, [['save', 'saved:https://a.com/'], ['close', 1]]);
});

test('saving the only tab keeps the window open', async () => {
  const log = setup(1);
  await saveAndClose(page);
  assert.deepEqual(log.map(([step]) => step), ['save', 'new tab', 'close']);
});

test('pinned and internal pages are left alone', async () => {
  const log = setup();
  assert.equal(await saveAndClose({ ...page, pinned: true }), false);
  assert.equal(await saveAndClose({ ...page, url: 'chrome://settings/' }), false);
  assert.deepEqual(log, []);
});

test('a page that cannot be stored stays open', async () => {
  const log = setup();
  chrome.storage.local.set = async () => { throw new Error('quota exceeded'); };
  await assert.rejects(saveAndClose(page), /quota exceeded/);
  assert.deepEqual(log, []);
});

test('idle days count whole days and never flag the tab on screen', () => {
  const now = 100 * 86_400_000;
  assert.equal(idleDays({ lastAccessed: now - 8.5 * 86_400_000 }, now), 8);
  assert.equal(idleDays({ lastAccessed: now - 8 * 86_400_000, active: true }, now), 0);
  assert.equal(idleDays({}, now), 0);
});
