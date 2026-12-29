import { domainOf } from './grouping.js';

// One storage key per saved page, so two quick saves can never overwrite each other.
const PREFIX = 'saved:';

// Tab titles come from web pages, so they are only ever set as text, never as HTML.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const button = (text, label, onclick) =>
  el('button', { type: 'button', textContent: text, ariaLabel: label, onclick });

async function focusTab(tab) {
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
}

async function saveForLater(tab) {
  const title = tab.title || tab.url;
  // Save first: if saving fails, the tab stays open.
  await chrome.storage.local.set({
    [PREFIX + tab.url]: { title, url: tab.url, done: false, at: Date.now() },
  });
  await chrome.tabs.remove(tab.id);
}

function tabRow(tab) {
  const title = tab.title || tab.url;
  return el('li', {},
    el('button', { type: 'button', className: 'title', textContent: title, title: tab.url, onclick: () => focusTab(tab) }),
    button('Save', `Save "${title}" for later and close it`, () => saveForLater(tab)),
    button('Close', `Close "${title}"`, () => chrome.tabs.remove(tab.id)),
  );
}

async function renderOpen() {
  const tabs = await chrome.tabs.query({ windowType: 'normal' });
  const byDomain = new Map();
  for (const tab of tabs) {
    const domain = !tab.pinned && domainOf(tab.url);
    if (!domain) continue;
    if (!byDomain.has(domain)) byDomain.set(domain, []);
    byDomain.get(domain).push(tab);
  }

  const cards = [...byDomain]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([domain, members]) =>
      el('article', {},
        el('header', {},
          el('h2', { textContent: `${domain} (${members.length})` }),
          button('Close all', `Close all ${members.length} tabs from ${domain}`,
            () => chrome.tabs.remove(members.map((t) => t.id))),
        ),
        el('ul', {}, ...members.map(tabRow)),
      ));

  document.getElementById('open').replaceChildren(
    ...(cards.length ? cards : [el('p', { textContent: 'No web tabs open.' })]),
  );
}

function savedRow([key, item]) {
  const box = el('input', {
    type: 'checkbox',
    checked: item.done,
    ariaLabel: `Done: ${item.title}`,
    onchange: () => chrome.storage.local.set({ [key]: { ...item, done: box.checked } }),
  });
  return el('li', { className: item.done ? 'done' : '' },
    box,
    el('a', { href: item.url, textContent: item.title, title: item.url }),
    button('×', `Remove "${item.title}"`, () => chrome.storage.local.remove(key)),
  );
}

async function renderSaved() {
  const items = Object.entries(await chrome.storage.local.get(null))
    .filter(([key]) => key.startsWith(PREFIX))
    .sort(([, a], [, b]) => a.done - b.done || b.at - a.at);

  document.getElementById('saved').replaceChildren(
    ...(items.length ? items.map(savedRow) : [el('li', { textContent: 'Nothing saved yet.' })]),
  );
}

chrome.tabs.onCreated.addListener(renderOpen);
chrome.tabs.onRemoved.addListener(renderOpen);
chrome.tabs.onUpdated.addListener((id, change) => {
  if (change.url || change.title || change.pinned !== undefined) renderOpen();
});
chrome.storage.local.onChanged.addListener(renderSaved);

renderOpen();
renderSaved();
