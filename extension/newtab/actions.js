import { GROUPING_KEY, NO_GROUP, userGroups } from '../shared/grouping.js';
import { savedEntry } from '../shared/saved.js';
import { duplicates, urlOf } from '../shared/tabs.js';

async function userGroupIds() {
  const [groups, stored] = await Promise.all([chrome.tabGroups.query({}), chrome.storage.local.get(GROUPING_KEY)]);
  return new Set(userGroups(groups, stored[GROUPING_KEY]?.made).map((group) => group.id));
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

async function regroup({ id, title, color, collapsed, members }, reopened) {
  const current = await chrome.tabs.query({ windowType: 'normal' });
  const free = new Set(current.filter((tab) => tab.groupId === NO_GROUP || tab.groupId === id).map((tab) => tab.id));
  const tabIds = members.map((tab) => reopened.get(tab.id)?.id ?? tab.id).filter((tabId) => free.has(tabId));
  let groupId = id;
  try {
    await chrome.tabs.group({ tabIds, groupId });
  } catch {
    const { windowId } = members.map((tab) => reopened.get(tab.id)).find(Boolean);
    groupId = await chrome.tabs.group({ tabIds, createProperties: { windowId } });
    await chrome.tabGroups.update(groupId, { title, color, collapsed });
    await chrome.tabGroups.move(groupId, { index: members[0].index }).catch(() => {});
  }
  const [first] = await chrome.tabs.query({ groupId });
  for (const [offset, tabId] of tabIds.entries()) await chrome.tabs.move(tabId, { index: first.index + offset });
}

async function reopen(tabs, groups) {
  const reopened = new Map();
  for (const tab of tabs) {
    const url = urlOf(tab);
    reopened.set(tab.id, await chrome.tabs.create({ url, windowId: tab.windowId, active: false })
      .catch(() => chrome.tabs.create({ url, active: false })));
  }
  for (const group of groups) await regroup(group, reopened);
}

export async function closeTabs(tabs, { checkDuplicates = false } = {}) {
  const current = await verifyTabs(tabs, checkDuplicates);
  const closing = new Set(tabs.map((tab) => tab.id));
  const groups = (await chrome.tabGroups.query({}))
    .map((group) => ({ ...group, members: current.filter((tab) => tab.groupId === group.id) }))
    .filter((group) => group.members.some((tab) => closing.has(tab.id)));
  await chrome.tabs.remove([...closing]);
  return () => reopen(current.filter((tab) => closing.has(tab.id)), groups);
}

export async function saveTabs(tabs) {
  const now = Date.now();
  const entries = Object.fromEntries(tabs.map((tab, index) => savedEntry({ ...tab, url: urlOf(tab) }, now + index)));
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
  const tab = await chrome.tabs.create({ url: item.url, active: false });
  await chrome.storage.local.remove(key);
  return async () => {
    await restoreSaved(key, item);
    const current = await chrome.tabs.get(tab.id).catch(() => null);
    if (current && !current.pinned && !current.active && urlOf(current) === item.url) {
      await chrome.tabs.remove(tab.id);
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
  const self = await chrome.tabs.getCurrent();
  await chrome.sessions.restore(tab.sessionId);
  await chrome.tabs.update(self.id, { active: true });
  await chrome.windows.update(self.windowId, { focused: true });
}

export async function reopenClosed(tab) {
  await chrome.sessions.restore(tab.sessionId);
  await leave();
}
