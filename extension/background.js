import { groupTabs, releaseLoneTabs, summary, ungroupTabs } from './background/organize.js';
import { addMenus } from './background/menu.js';
import { saveAndClose } from './background/save.js';
import { urlOf } from './shared/tabs.js';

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
  queue = result.catch((error) => console.warn('Tabs by Site could not move tabs:', error));
  return result;
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || typeof message?.groupTabs !== 'boolean') return;
  enqueue(message.groupTabs ? groupTabs : ungroupTabs)
    .then(summary)
    .then(
      (counts) => reply({ ok: true, ...counts }),
      (error) => reply({ ok: false, error: error.message }),
    );
  return true;
});

let cleanupPending = false;

function tidyLoneTabs() {
  if (cleanupPending) return;
  cleanupPending = true;
  enqueue(async () => {
    cleanupPending = false;
    await releaseLoneTabs();
  });
}

async function flash(saved) {
  await chrome.action.setBadgeBackgroundColor({ color: saved ? '#188038' : '#5f6368' });
  await chrome.action.setBadgeText({ text: saved ? '✓' : '!' });
  setTimeout(() => chrome.action.setBadgeText({ text: '' }), 1500);
}

async function savePage(tab) {
  const saved = await saveAndClose(tab).catch((error) => {
    console.warn('Tabs by Site could not save this page:', error);
    return false;
  });
  await flash(saved);
}

addMenus(savePage);

chrome.action.onClicked.addListener(async (tab) => {
  if (urlOf(tab)?.startsWith('chrome://new-tab-page')) {
    await chrome.tabs.update(tab.id, { url: chrome.runtime.getURL('newtab.html?open') });
    return;
  }
  await savePage(tab);
});

chrome.tabs.onRemoved.addListener((id, { isWindowClosing }) => {
  if (!isWindowClosing) tidyLoneTabs();
});
chrome.tabs.onDetached.addListener(tidyLoneTabs);
chrome.tabs.onUpdated.addListener((id, change) => {
  if (change.groupId !== undefined) tidyLoneTabs();
});
