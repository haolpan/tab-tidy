import { pageUrl, savedEntry } from '../shared/saved.js';
import { domainOf } from '../shared/tabs.js';

export async function saveAndClose(tab) {
  if (!tab || tab.pinned || !domainOf(pageUrl(tab))) return false;
  const [key, item] = savedEntry(tab, Date.now());
  await chrome.storage.local.set({ [key]: item });
  const inWindow = await chrome.tabs.query({ windowId: tab.windowId, windowType: 'normal' });
  if (inWindow.length === 1) await chrome.tabs.create({ windowId: tab.windowId });
  const live = await chrome.tabs.get(tab.id);
  if (live.pinned || pageUrl(live) !== item.url) return false;
  await chrome.tabs.remove(tab.id);
  return true;
}
