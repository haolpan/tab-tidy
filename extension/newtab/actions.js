import { GROUPING_KEY, NO_GROUP, ownedGroups, userGroups } from '../shared/grouping.js';
import { savedEntry } from '../shared/saved.js';
import { duplicates, urlOf } from '../shared/tabs.js';

const readGrouping = async () => (await chrome.storage.local.get(GROUPING_KEY))[GROUPING_KEY];

async function userGroupIds() {
  const [groups, state] = await Promise.all([chrome.tabGroups.query({}), readGrouping()]);
  return new Set(userGroups(groups, state?.made).map((group) => group.id));
}

async function verifyTabs(tabs, checkDuplicates = false) {
  const current = await chrome.tabs.query({ windowType: 'normal' });
  const byId = new Map(current.map((tab) => [tab.id, tab]));
  const extra = checkDuplicates && new Set(duplicates(current, await userGroupIds()).extra);
  for (const tab of tabs) {
    const live = byId.get(tab.id);
    if (!live || live.pinned || urlOf(live) !== urlOf(tab) || (extra && !extra.has(tab.id))) {
      throw new Error('Your tabs changed. Check the list and try again.');
    }
  }
  return current;
}

async function regroup({ id, title, color, collapsed, ours, members }, reopened) {
  const current = await chrome.tabs.query({ windowType: 'normal' });
  const live = new Map(current.map((tab) => [tab.id, tab]));
  const exists = current.some((tab) => tab.groupId === id);
  const others = members.filter((tab) => !reopened.has(tab.id) && live.has(tab.id));
  const stayed = new Set(others.filter((tab) => {
    const now = live.get(tab.id);
    return exists ? now.groupId === id : now.groupId === NO_GROUP && now.windowId === tab.windowId;
  }));
  const dissolvedByUser = !exists && others.length > 0 && !(ours && stayed.size === 1);
  const state = ours && await readGrouping();
  if (dissolvedByUser || (ours && (!state || state.restoring))) return;

  const tabIds = members.filter((tab) => reopened.has(tab.id) || stayed.has(tab))
    .map((tab) => reopened.get(tab.id)?.id ?? tab.id);
  let groupId = id;
  try {
    await chrome.tabs.group({ tabIds, groupId });
  } catch {
    const { windowId } = members.map((tab) => reopened.get(tab.id)).find(Boolean);
    groupId = await chrome.tabs.group({ tabIds, createProperties: { windowId } });
    await chrome.tabGroups.update(groupId, { title, color });
    if (ours) {
      const made = ownedGroups(await chrome.tabGroups.query({}), state.made);
      await chrome.storage.local.set({ [GROUPING_KEY]: { ...state, made: { ...state.made, ...made, [groupId]: title } } });
    }
    await chrome.tabGroups.move(groupId, { index: members[0].index }).catch(() => {});
  }
  const [first] = await chrome.tabs.query({ groupId });
  for (const [offset, tabId] of tabIds.entries()) await chrome.tabs.move(tabId, { index: first.index + offset });
  await chrome.tabGroups.update(groupId, { collapsed });
}

async function restoreHere(sessionId) {
  const self = await chrome.tabs.getCurrent();
  const { tab } = await chrome.sessions.restore(sessionId);
  await chrome.tabs.update(self.id, { active: true });
  await chrome.windows.update(self.windowId, { focused: true });
  return tab;
}

async function bringBack(tab, sessionId) {
  const url = urlOf(tab);
  const windowOpen = sessionId &&
    (await chrome.tabs.query({ windowType: 'normal' })).some((open) => open.windowId === tab.windowId);
  const restored = windowOpen && await restoreHere(sessionId).catch(() => null);
  const back = restored || await chrome.tabs.create({ url, windowId: tab.windowId, index: tab.index, active: false })
    .catch(() => chrome.tabs.create({ url, active: false }));
  if (back.groupId > NO_GROUP) await chrome.tabs.ungroup(back.id);
  return back;
}

async function reopen(tabs, groups, sessionId) {
  const reopened = new Map();
  for (const tab of tabs) reopened.set(tab.id, await bringBack(tab, sessionId));
  for (const group of groups) await regroup(group, reopened);
}

async function sessionOf({ url }) {
  const [latest] = await chrome.sessions?.getRecentlyClosed({ maxResults: 1 }) ?? [];
  return latest?.tab?.url === url ? latest.tab.sessionId : undefined;
}

export async function closeTabs(tabs, { checkDuplicates = false } = {}) {
  const current = await verifyTabs(tabs, checkDuplicates);
  const closing = new Set(tabs.map((tab) => tab.id));
  const closed = current.filter((tab) => closing.has(tab.id));
  const [all, state] = await Promise.all([chrome.tabGroups.query({}), readGrouping()]);
  const owned = ownedGroups(all, state?.made);
  const groups = all
    .map((group) => ({ ...group, ours: Object.hasOwn(owned, group.id), members: current.filter((tab) => tab.groupId === group.id) }))
    .filter((group) => group.members.some((tab) => closing.has(tab.id)));
  await chrome.tabs.remove([...closing]);
  const sessionId = closed.length === 1 ? await sessionOf(closed[0]) : undefined;
  return () => reopen(closed, groups, sessionId);
}

export async function saveTabs(tabs) {
  const now = Date.now();
  const entries = Object.fromEntries(tabs.map((tab, index) => {
    const url = urlOf(tab);
    return savedEntry({ url, title: url === tab.url ? tab.title : '' }, now + index);
  }));
  const keys = Object.keys(entries);
  await verifyTabs(tabs);
  const before = await chrome.storage.local.get(keys);
  await chrome.storage.local.set(entries);
  const undoClose = await closeTabs(tabs);

  return async () => {
    await undoClose();
    const current = await chrome.storage.local.get(keys);
    const unchanged = keys.filter((key) => current[key]?.at === entries[key].at);
    const restore = unchanged.filter((key) => key in before);
    const remove = unchanged.filter((key) => !(key in before));
    if (restore.length) await chrome.storage.local.set(Object.fromEntries(restore.map((key) => [key, before[key]])));
    if (remove.length) await chrome.storage.local.remove(remove);
  };
}

async function restoreSaved(key, item) {
  const current = await chrome.storage.local.get(key);
  if (!(key in current)) await chrome.storage.local.set({ [key]: item });
}

export async function moveBack(key, item) {
  const { id, lastAccessed } = await chrome.tabs.create({ url: item.url, active: false });
  await chrome.storage.local.remove(key);
  return async () => {
    await restoreSaved(key, item);
    const current = await chrome.tabs.get(id).catch(() => null);
    if (current && !current.pinned && !current.active && current.lastAccessed === lastAccessed) {
      await chrome.tabs.remove(id);
    }
  };
}

export async function removeSaved(key, item) {
  await chrome.storage.local.remove(key);
  return () => restoreSaved(key, item);
}

async function leave() {
  const dashboard = await chrome.tabs.getCurrent();
  if (history.length === 1 && dashboard && !dashboard.pinned) await chrome.tabs.remove(dashboard.id);
}

export async function focusTab(tab) {
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
  await leave();
}

export async function restoreClosed(tab) {
  await restoreHere(tab.sessionId);
}

export async function reopenClosed(tab) {
  await chrome.sessions.restore(tab.sessionId);
  await leave();
}
