import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { groupTabs, releaseLoneTabs, ungroupTabs } from '../extension/background/organize.js';

function strip(list) {
  let tabs = list.map((tab) => ({ windowId: 1, groupId: -1, pinned: false, ...tab }));
  const titles = new Map(list.filter((tab) => tab.groupId).map((tab) => [tab.groupId, 'Mine']));
  const colors = new Map();
  const stored = {};
  let next = 100;
  const take = (ids) => {
    const taken = tabs.filter((tab) => ids.includes(tab.id));
    tabs = tabs.filter((tab) => !ids.includes(tab.id));
    return taken;
  };
  const put = (index, moved) => tabs.splice(index, 0, ...moved);
  const members = (groupId) => tabs.filter((tab) => tab.groupId === groupId).map((tab) => tab.id);
  globalThis.chrome = {
    storage: {
      local: {
        async get() { return structuredClone(stored); },
        async set(values) { Object.assign(stored, structuredClone(values)); },
        async remove(key) { delete stored[key]; },
      },
    },
    windows: { async getAll() { return [{ id: 1 }]; } },
    tabs: {
      async query({ groupId } = {}) {
        return tabs.map((tab, index) => ({ ...tab, index }))
          .filter((tab) => groupId === undefined || tab.groupId === groupId);
      },
      async group({ tabIds, groupId = next++ }) {
        if (!titles.has(groupId)) titles.set(groupId, '');
        const at = tabs.findIndex((tab) => tabIds.includes(tab.id));
        const taken = take(tabIds).map((tab) => ({ ...tab, groupId }));
        put(at, taken);
        return groupId;
      },
      async ungroup(ids) {
        tabs = tabs.map((tab) => ([ids].flat().includes(tab.id) ? { ...tab, groupId: -1 } : tab));
      },
      async move(id, { index }) { put(index, take([id])); },
      async remove(id) { take([id]); },
    },
    tabGroups: {
      async query() {
        return [...titles].filter(([id]) => members(id).length)
          .map(([id, title]) => ({ id, title, color: colors.get(id), windowId: 1 }));
      },
      async update(id, { title, color }) {
        titles.set(id, title);
        colors.set(id, color);
      },
      async move(id, { index }) { put(index, take(members(id))); },
    },
  };
  return () => tabs.map((tab) => tab.id);
}

afterEach(() => { delete globalThis.chrome; });

const page = (id, url, extra) => ({ id, url, ...extra });
const start = [
  page('pin', 'https://z.com/', { pinned: true }),
  page('b1', 'https://b.com/1'),
  page('mine', 'https://m.com/', { groupId: 5 }),
  page('a1', 'https://a.com/1'),
  page('b2', 'https://b.com/2'),
  page('a2', 'https://a.com/2'),
  page('c1', 'https://c.com/1'),
];

test('grouping sorts sites A to Z after pinned tabs, and ungrouping restores the order', async () => {
  const order = strip(start);
  await groupTabs();
  assert.deepEqual(order(), ['pin', 'a1', 'a2', 'b1', 'b2', 'mine', 'c1']);
  await ungroupTabs();
  assert.deepEqual(order(), start.map((tab) => tab.id));
  const tabs = await chrome.tabs.query();
  assert.deepEqual(tabs.filter((tab) => tab.groupId !== -1).map((tab) => tab.id), ['mine']);
});

test('a group left with one tab is released', async () => {
  strip(start);
  await groupTabs();
  await chrome.tabs.remove('a1');
  await releaseLoneTabs();
  const tabs = await chrome.tabs.query();
  assert.equal(tabs.find((tab) => tab.id === 'a2').groupId, -1);
});

test('a group whose naming failed is named on the retry', async () => {
  strip([page('a1', 'https://a.com/1'), page('a2', 'https://a.com/2')]);
  const { update } = chrome.tabGroups;
  chrome.tabGroups.update = async () => { throw new Error('busy'); };
  await assert.rejects(groupTabs(), /busy/);
  chrome.tabGroups.update = update;
  await groupTabs();
  assert.deepEqual((await chrome.tabGroups.query()).map((group) => group.title), ['a.com']);
});

test('the order kept for Ungroup leaves secrets out of addresses', async () => {
  const order = strip([page('b', 'https://b.com/?token=abc'), page('a1', 'https://a.com/#access_token=xyz'), page('a2', 'https://a.com/2')]);
  await groupTabs();
  assert.doesNotMatch(JSON.stringify(await chrome.storage.local.get()), /abc|xyz/);
  await ungroupTabs();
  assert.deepEqual(order(), ['b', 'a1', 'a2']);
});

test('after a restart gave groups new ids, Group takes them back and keeps the old record', async () => {
  strip([page('a1', 'https://a.com/1'), page('a2', 'https://a.com/2')]);
  await groupTabs();
  const [group] = await chrome.tabGroups.query();
  const { grouping } = await chrome.storage.local.get();
  await chrome.storage.local.set({ grouping: { ...grouping, made: { 999: 'a.com' } } });
  await groupTabs();
  assert.deepEqual((await chrome.tabGroups.query()).map(({ id }) => id), [group.id]);
  assert.deepEqual((await chrome.storage.local.get()).grouping.made, { 999: 'a.com', [group.id]: 'a.com' });
});
