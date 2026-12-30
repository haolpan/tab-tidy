import { CHROME_PAGE_KEY } from '../shared/newtab.js';

export function addMenus(savePage) {
  if (!chrome.contextMenus) return;
  chrome.runtime.onInstalled.addListener(async () => {
    const { name } = chrome.runtime.getManifest();
    const stored = await chrome.storage.local.get(CHROME_PAGE_KEY);
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: 'show', type: 'checkbox', title: `Show ${name} on new tabs`, contexts: ['action'],
      checked: !stored[CHROME_PAGE_KEY],
    });
    chrome.contextMenus.create({ id: 'open', title: `Open ${name}`, contexts: ['action'] });
    chrome.contextMenus.create({
      id: 'save', title: 'Save for later and close', contexts: ['page'],
      documentUrlPatterns: ['http://*/*', 'https://*/*'],
    });
  });
  chrome.contextMenus.onClicked.addListener(async ({ menuItemId, checked }, tab) => {
    if (menuItemId === 'save') await savePage(tab);
    if (menuItemId === 'show') await chrome.storage.local.set({ [CHROME_PAGE_KEY]: !checked });
    if (menuItemId === 'open') await chrome.tabs.create({ url: 'newtab.html?open' });
  });
  chrome.storage.local.onChanged.addListener((changes) => {
    if (CHROME_PAGE_KEY in changes) chrome.contextMenus.update('show', { checked: !changes[CHROME_PAGE_KEY].newValue });
  });
}
