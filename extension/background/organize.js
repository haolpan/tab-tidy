import { GROUPING_KEY, NO_GROUP, colorOf, loneTabs, originalOrder, ownedGroups, plan } from '../shared/grouping.js';
import { maskSecrets, urlOf } from '../shared/tabs.js';

const readState = async () => (await chrome.storage.local.get(GROUPING_KEY))[GROUPING_KEY];
const normalTabs = () => chrome.tabs.query({ windowType: 'normal' });
const normalWindows = () => chrome.windows.getAll({ windowTypes: ['normal'] });
const pinnedCount = (tabs) => tabs.filter((t) => t.pinned).length;
const ownedNow = async (made) => ownedGroups(await chrome.tabGroups.query({}), made);

async function attempt(failures, action) {
  try {
    await action();
  } catch (error) {
    failures.push(error);
  }
}

async function organizeWindow(windowId, made, failures) {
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

async function organize(state) {
  const made = { ...state.made, ...await ownedNow(state.made) };
  const failures = [];
  for (const { id } of await normalWindows()) {
    await attempt(failures, () => organizeWindow(id, made, failures));
  }
  if (!failures.length && !Object.keys(made).length) {
    await chrome.storage.local.remove(GROUPING_KEY);
    return;
  }
  await chrome.storage.local.set({ [GROUPING_KEY]: { ...state, made } });
  if (failures.length) throw failures[0];
}

export async function groupTabs() {
  let state = await readState();
  const tabs = await normalTabs();
  if (!state || !(await ourGroupIds(state.made)).size) {
    const snapshot = tabs.map((t) => ({ id: t.id, url: maskSecrets(urlOf(t)) }));
    state = { snapshot, made: {} };
    await chrome.storage.local.set({ [GROUPING_KEY]: state });
  }
  await organize(state);
}

async function ourGroupIds(made) {
  return new Set(Object.keys(await ownedNow(made)).map(Number));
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

export async function ungroupTabs() {
  const state = await readState();
  if (!state) return;
  await chrome.storage.local.set({ [GROUPING_KEY]: { ...state, restoring: true } });
  const failures = [];
  const tabs = await normalTabs();
  const ours = await ourGroupIds(state.made);
  const grouped = tabs.filter((t) => ours.has(t.groupId)).map((t) => t.id);
  if (grouped.length) await attempt(failures, () => chrome.tabs.ungroup(grouped));

  const ordered = originalOrder(await normalTabs(), state.snapshot);
  for (const { id } of await normalWindows()) await restoreWindow(id, ordered, failures);
  if (failures.length) throw failures[0];
  await chrome.storage.local.remove(GROUPING_KEY);
}

export async function summary() {
  const [state, tabs] = await Promise.all([readState(), normalTabs()]);
  if (!state) return { groups: 0, tabs: 0 };
  const ours = await ourGroupIds(state.made);
  return { groups: ours.size, tabs: tabs.filter((t) => ours.has(t.groupId)).length };
}

export async function releaseLoneTabs() {
  const state = await readState();
  if (!state) return;
  const lone = loneTabs(await normalTabs(), await chrome.tabGroups.query({}), state.made ?? {});
  if (lone.length) await chrome.tabs.ungroup(lone);
}
