import { groupTabs, releaseLoneTabs, summary, ungroupTabs } from './background/organize.js';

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

chrome.tabs.onRemoved.addListener((id, { isWindowClosing }) => {
  if (!isWindowClosing) tidyLoneTabs();
});
chrome.tabs.onDetached.addListener(tidyLoneTabs);
chrome.tabs.onUpdated.addListener((id, change) => {
  if (change.groupId !== undefined) tidyLoneTabs();
});
