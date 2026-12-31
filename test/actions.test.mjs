import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { closeTabs, moveBack, removeSaved, saveTabs } from '../extension/newtab/actions.js';

const page = { id: 1, windowId: 3, url: 'https://a.com/', title: 'A', pinned: false, active: false, index: 0 };
const key = 'saved:' + page.url;
const item = { url: page.url, title: 'Original', at: 1 };

function setup() {
  const stored = {};
  const tabs = new Map([[page.id, page]]);
  const local = {
    async get(keys) {
      return Object.fromEntries([keys].flat().filter((k) => k in stored).map((k) => [k, stored[k]]));
    },
    async set(entries) { Object.assign(stored, entries); },
    async remove(keys) { for (const k of [keys].flat()) delete stored[k]; },
  };
  globalThis.chrome = {
    storage: { local },
    tabGroups: { async query() { return []; } },
    tabs: {
      async query() { return [...tabs.values()]; },
      async get(id) { return tabs.get(id); },
      async create(props) {
        const tab = { ...props, id: 10 };
        tabs.set(tab.id, tab);
        return tab;
      },
      async remove(ids) { for (const id of [ids].flat()) tabs.delete(id); },
    },
  };
  return { stored, tabs, local };
}

afterEach(() => { delete globalThis.chrome; });

test('a tab still loading is saved as the address its row shows', async () => {
  const { stored, tabs } = setup();
  const loading = { ...page, pendingUrl: 'https://next.com/' };
  tabs.set(page.id, loading);
  await saveTabs([loading]);
  assert.deepEqual(Object.keys(stored), ['saved:https://next.com/']);
  assert.equal(stored['saved:https://next.com/'].title, 'https://next.com/');
});

test('a failed save leaves the tab open', async () => {
  const { local, tabs } = setup();
  local.set = async () => { throw new Error('quota exceeded'); };
  await assert.rejects(saveTabs([page]), /quota exceeded/);
  assert.equal(tabs.get(page.id), page);
});

test('a stale save leaves the original saved entry alone', async () => {
  const { stored, tabs } = setup();
  stored[key] = item;
  tabs.set(page.id, { ...page, pinned: true });
  await assert.rejects(saveTabs([page]), /tabs changed/);
  assert.equal(stored[key], item);
  assert.equal(tabs.size, 1);
});

test('Undo reopens in the original window and restores the previous saved entry', async () => {
  const { stored, tabs } = setup();
  stored[key] = item;
  const undo = await saveTabs([page]);
  assert.equal(tabs.size, 0);
  assert.equal(stored[key].title, page.title);
  await undo();
  assert.deepEqual(stored[key], item);
  assert.deepEqual([...tabs.values()], [{ id: 10, url: page.url, windowId: 3, index: 0, active: false }]);
});

test('a failed Undo keeps the saved link when neither window can reopen the tab', async () => {
  const { stored } = setup();
  const undo = await saveTabs([page]);
  chrome.tabs.create = async () => { throw new Error('cannot reopen'); };
  await assert.rejects(undo(), /cannot reopen/);
  assert.equal(stored[key].url, page.url);
});

test('Undo does not overwrite a more recent save from another dashboard', async () => {
  const { stored } = setup();
  const undo = await saveTabs([page]);
  stored[key] = { ...item, at: stored[key].at + 1 };
  await undo();
  assert.equal(stored[key].title, item.title);
  const restore = await removeSaved(key, stored[key]);
  stored[key] = { ...item, title: 'Changed' };
  await restore();
  assert.equal(stored[key].title, 'Changed');
});

test('a stale close or duplicate action leaves changed, pinned and unique tabs alone', async () => {
  const { tabs } = setup();
  for (const change of [{ pendingUrl: 'https://b.com/' }, { pinned: true }]) {
    tabs.set(page.id, { ...page, ...change });
    await assert.rejects(closeTabs([page]), /tabs changed/);
  }
  tabs.set(page.id, page);
  await assert.rejects(closeTabs([page], { checkDuplicates: true }), /tabs changed/);
  assert.equal(tabs.size, 1);
});

test('Undo of Move back restores the saved entry and protects a tab now in use', async () => {
  const { stored, tabs } = setup();
  for (const change of [{ active: true }, { pinned: true }, { url: 'https://b.com/', lastAccessed: 2 }]) {
    stored[key] = item;
    const undo = await moveBack(key, item);
    assert.equal(stored[key], undefined);
    Object.assign(tabs.get(10), change);
    await undo();
    assert.equal(stored[key], item);
    assert.ok(tabs.has(10));
  }
});

test('Undo of Move back closes a tab that only redirected', async () => {
  const { stored, tabs } = setup();
  stored[key] = item;
  const undo = await moveBack(key, item);
  tabs.get(10).url = 'https://a.com/landed';
  await undo();
  assert.ok(!tabs.has(10));
});
