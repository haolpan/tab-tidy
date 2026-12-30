import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { groupTabs, ungroupTabs } from '../extension/background/organize.js';

function setup() {
  const stored = {};
  const chromeTabs = [{ id: 1, url: 'https://a.com/', windowId: 1, groupId: -1, index: 0 }];
  const local = {
    async get() { return structuredClone(stored); },
    async set(values) { Object.assign(stored, structuredClone(values)); },
    async remove(key) { delete stored[key]; },
  };
  globalThis.chrome = {
    storage: { local },
    windows: { async getAll() { return [{ id: 1 }]; } },
    tabs: { async query() { return chromeTabs; } },
    tabGroups: { async query() { return []; } },
  };
  return stored;
}

afterEach(() => { delete globalThis.chrome; });

test('a grouping request with no eligible sites leaves no snapshot behind', async () => {
  const stored = setup();
  await groupTabs();
  assert.deepEqual(stored, {});
});

test('an interrupted restore keeps its snapshot for a retry', async () => {
  const stored = setup();
  const snapshot = [{ id: 1, url: 'https://a.com/' }];
  stored.grouping = { snapshot, made: {} };
  chrome.tabs.move = async () => { throw new Error('busy'); };
  await assert.rejects(ungroupTabs(), /busy/);
  assert.deepEqual(stored.grouping, { snapshot, made: {}, restoring: true });
  chrome.tabs.move = async () => {};
  await ungroupTabs();
  assert.deepEqual(stored, {});
});

test('the worker ignores invalid requests and replies if the final status read fails', async () => {
  setup();
  let receive;
  const event = { addListener() {} };
  let click;
  const opened = [];
  chrome.runtime = { id: 'local', onMessage: { addListener(fn) { receive = fn; } }, getURL: (path) => `ext://${path}` };
  Object.assign(chrome.tabs, { onUpdated: event, onRemoved: event, onDetached: event });
  chrome.tabs.update = async (id, change) => { opened.push([id, change.url]); };
  chrome.action = { onClicked: { addListener(fn) { click = fn; } } };
  await import('../extension/background.js');

  await click({ id: 7, url: 'chrome://new-tab-page/' });
  assert.deepEqual(opened, [[7, 'ext://newtab.html?open']]);

  assert.equal(receive(null, { id: 'local' }, assert.fail), undefined);
  assert.equal(receive({ groupTabs: true }, { id: 'other' }, assert.fail), undefined);
  chrome.tabs.query = async () => { throw new Error('unavailable'); };
  const response = await new Promise((resolve) => {
    assert.equal(receive({ groupTabs: false }, { id: 'local' }, resolve), true);
  });
  assert.deepEqual(response, { ok: false, error: 'unavailable' });
});
