import { NO_GROUP, colorOf, isOurs, loneTabs, originalOrder, plan, urlOf } from './grouping.js';

const KEY = 'grouping';

const readState = async () => (await chrome.storage.local.get(KEY))[KEY];
const normalTabs = () => chrome.tabs.query({ windowType: 'normal' });
const normalWindows = () => chrome.windows.getAll({ windowTypes: ['normal'] });
const pinnedCount = (tabs) => tabs.filter((t) => t.pinned).length;

async function attempt(failures, action) {
  try {
    await action();
  } catch (error) {
    failures.push(error);
  }
}

async function organiseWindow(windowId, made, failures) {
  const tabs = await chrome.tabs.query({ windowId });
  const { ungroup, groups } = plan(tabs, await chrome.tabGroups.query({ windowId }), made);

  if (ungroup.length) await attempt(failures, () => chrome.tabs.ungroup(ungroup));

  for (const group of groups) {
    await attempt(failures, async () => {
      const isNew = group.groupId === undefined;
      if (group.add.length) {
        group.groupId = await chrome.tabs.group(
          isNew
            ? { tabIds: group.add, createProperties: { windowId } }
            : { tabIds: group.add, groupId: group.groupId },
        );
      }
      if (isNew) {
        made[group.groupId] = '';
        await chrome.tabGroups.update(group.groupId, { title: group.domain, color: colorOf(group.domain) });
      }
      made[group.groupId] = group.domain;
    });
  }

  let index = pinnedCount(tabs);
  for (const { groupId } of groups) {
    if (groupId === undefined) continue;
    await attempt(failures, async () => {
      const members = await chrome.tabs.query({ windowId, groupId });
      if (members.length && members[0].index !== index) await chrome.tabGroups.move(groupId, { index });
      index += members.length;
    });
  }
}

async function organise() {
  const state = await readState();
  if (!state) return;
  const made = { ...state.made };
  const failures = [];
  for (const { id } of await normalWindows()) {
    await attempt(failures, () => organiseWindow(id, made, failures));
  }
  await chrome.storage.local.set({ [KEY]: { ...state, made } });
  if (failures.length) throw failures[0];
}

async function turnOn() {
  const state = await readState();
  if (!state || !(await ourGroupIds(state.made)).size) {
    const snapshot = (await normalTabs()).map((t) => ({ id: t.id, url: urlOf(t) }));
    await chrome.storage.local.set({ [KEY]: { snapshot, made: {} } });
  }
  await organise();
}

async function ourGroupIds(made) {
  const tabs = await normalTabs();
  const groups = await chrome.tabGroups.query({});
  return new Set(groups.filter((g) => isOurs(g, tabs, made)).map((g) => g.id));
}

async function restoreWindow(windowId, ordered, failures) {
  const tabs = ordered.filter((t) => t.windowId === windowId);
  const moved = new Set();
  let index = pinnedCount(tabs);
  for (const tab of tabs.filter((t) => !t.pinned)) {
    if (tab.groupId === NO_GROUP) {
      await attempt(failures, () => chrome.tabs.move(tab.id, { index }));
      index += 1;
    } else if (!moved.has(tab.groupId)) {
      moved.add(tab.groupId);
      await attempt(failures, () => chrome.tabGroups.move(tab.groupId, { index }));
      index += tabs.filter((t) => t.groupId === tab.groupId).length;
    }
  }
}

async function turnOff() {
  const state = await readState();
  if (!state) return;
  await chrome.storage.local.set({ [KEY]: { ...state, restoring: true } });
  const failures = [];
  const ours = await ourGroupIds(state.made);
  const grouped = (await normalTabs()).filter((t) => ours.has(t.groupId)).map((t) => t.id);
  if (grouped.length) await attempt(failures, () => chrome.tabs.ungroup(grouped));

  const ordered = originalOrder(await normalTabs(), state.snapshot);
  for (const { id } of await normalWindows()) await restoreWindow(id, ordered, failures);
  if (failures.length) throw failures[0];
  await chrome.storage.local.remove(KEY);
}

async function summary() {
  const ours = await ourGroupIds((await readState())?.made);
  const tabs = (await normalTabs()).filter((t) => ours.has(t.groupId));
  return { groups: ours.size, tabs: tabs.length };
}

async function releaseLoneTabs() {
  const state = await readState();
  if (!state) return;
  const lone = loneTabs(await normalTabs(), await chrome.tabGroups.query({}), state.made ?? {});
  if (lone.length) await chrome.tabs.ungroup(lone);
}

async function retry(job, attempts = 4) {
  for (;;) {
    try {
      return await job();
    } catch (error) {
      if (--attempts === 0) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}

let queue = Promise.resolve();

function enqueue(job) {
  const result = queue.then(() => retry(job));
  queue = result.catch((error) => console.warn('Tab Tidy could not move tabs:', error));
  return result;
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (typeof message.groupTabs !== 'boolean') return;
  enqueue(message.groupTabs ? turnOn : turnOff).then(
    async () => reply({ ok: true, ...(await summary()) }),
    async (error) => {
      reply({ ok: false, error: error.message });
    },
  );
  return true;
});

const tidyLoneTabs = () => enqueue(releaseLoneTabs).catch(() => {});

chrome.tabs.onRemoved.addListener((id, { isWindowClosing }) => {
  if (!isWindowClosing) tidyLoneTabs();
});
chrome.tabs.onDetached.addListener(tidyLoneTabs);
chrome.tabs.onUpdated.addListener((id, change) => {
  if (change.groupId !== undefined) tidyLoneTabs();
});
