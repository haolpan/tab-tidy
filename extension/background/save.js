import { savedEntry } from '../shared/saved.js';
import { domainOf, urlOf } from '../shared/tabs.js';

export async function saveAndClose(tab) {
  if (!tab || tab.pinned || !domainOf(urlOf(tab))) return false;
  const [key, item] = savedEntry(tab, Date.now());
  await chrome.storage.local.set({ [key]: item });
  const inWindow = await chrome.tabs.query({ windowId: tab.windowId });
  if (inWindow.length === 1) await chrome.tabs.create({ windowId: tab.windowId });
  await chrome.tabs.remove(tab.id);
  return true;
}
