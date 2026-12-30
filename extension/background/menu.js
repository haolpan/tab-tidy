import { CHROME_PAGE_KEY } from '../shared/newtab.js';

export function addIconMenu() {
  if (!chrome.contextMenus) return;
  chrome.runtime.onInstalled.addListener(async () => {
    const stored = await chrome.storage.local.get(CHROME_PAGE_KEY);
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: 'show', type: 'checkbox', title: 'Show Tab Tidy on new tabs', contexts: ['action'],
      checked: !stored[CHROME_PAGE_KEY],
    });
    chrome.contextMenus.create({ id: 'open', title: 'Open Tab Tidy', contexts: ['action'] });
  });
  chrome.contextMenus.onClicked.addListener(async ({ menuItemId, checked }) => {
    if (menuItemId === 'show') await chrome.storage.local.set({ [CHROME_PAGE_KEY]: !checked });
    if (menuItemId === 'open') await chrome.tabs.create({ url: 'newtab.html?open' });
  });
  chrome.storage.local.onChanged.addListener((changes) => {
    if (CHROME_PAGE_KEY in changes) chrome.contextMenus.update('show', { checked: !changes[CHROME_PAGE_KEY].newValue });
  });
}
