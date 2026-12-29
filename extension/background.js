import { plan } from './grouping.js';

async function organiseWindow(windowId) {
  const tabs = await chrome.tabs.query({ windowId });
  const { ungroup, groups } = plan(tabs, await chrome.tabGroups.query({ windowId }));

  if (ungroup.length) await chrome.tabs.ungroup(ungroup);

  for (const group of groups) {
    if (!group.add.length) continue;
    const isNew = group.groupId === undefined;
    group.groupId = await chrome.tabs.group(
      isNew
        ? { tabIds: group.add, createProperties: { windowId } }
        : { tabIds: group.add, groupId: group.groupId },
    );
    if (isNew) await chrome.tabGroups.update(group.groupId, { title: group.domain });
  }

  // A-Z from the left, straight after any pinned tabs.
  let index = tabs.filter((t) => t.pinned).length;
  for (const group of groups) {
    const [first] = await chrome.tabs.query({ windowId, groupId: group.groupId });
    if (first && first.index !== index) await chrome.tabGroups.move(group.groupId, { index });
    index += group.size;
  }
}

async function organise() {
  const windows = await chrome.windows.getAll({ windowTypes: ['normal'] });
  for (const { id } of windows) await organiseWindow(id);
}

let timer;
let queue = Promise.resolve();

function schedule(delay = 300, retries = 3) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    queue = queue.then(organise).catch((error) => {
      // Chrome refuses tab edits while a tab is being dragged, so try again shortly.
      if (retries > 0) schedule(1000, retries - 1);
      else console.warn('Tab Tidy could not organise tabs:', error);
    });
  }, delay);
}

// onMoved is deliberately not watched, so dragging a tab is not undone on the spot.
chrome.tabs.onCreated.addListener(() => schedule());
chrome.tabs.onRemoved.addListener(() => schedule());
chrome.tabs.onAttached.addListener(() => schedule());
chrome.tabs.onUpdated.addListener((id, change) => {
  if (change.url || change.status === 'complete' || change.pinned !== undefined) schedule();
});
chrome.runtime.onInstalled.addListener(() => schedule());
chrome.runtime.onStartup.addListener(() => schedule());
