import { GROUPING_KEY, userGroups } from '../shared/grouping.js';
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
}

async function reopen(tabs) {
  for (const tab of tabs) {
    const url = urlOf(tab);
    const made = await chrome.tabs.create({ url, windowId: tab.windowId, active: false })
      .catch(() => chrome.tabs.create({ url, active: false }));
    if (tab.groupId >= 0) await chrome.tabs.group({ tabIds: made.id, groupId: tab.groupId }).catch(() => {});
  }
}

export async function closeTabs(tabs, { checkDuplicates = false } = {}) {
  await verifyTabs(tabs, checkDuplicates);
  await chrome.tabs.remove(tabs.map((tab) => tab.id));
  return () => reopen(tabs);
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
