import { colorOf, domainOf, duplicates } from './grouping.js';

const PREFIX = 'saved:';
const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function animated(node, name, kind) {
  node.style.viewTransitionName = name.replace(/[^a-z0-9-]/gi, '_');
  node.style.viewTransitionClass = kind;
  return node;
}

function keyed(node, key) {
  node.dataset.focus = key;
  return node;
}

const button = (className, text, label, onclick) =>
  el('button', { type: 'button', className, textContent: text, ariaLabel: label, onclick });

function notify(text, undo) {
  const status = $('status');
  status.replaceChildren(text);
  if (!undo) return;
  status.append(button('quiet undo', 'Undo', 'Undo', async () => {
    status.replaceChildren();
    await undo();
  }));
}

async function reopen(tabs) {
  for (const { url, windowId } of tabs) {
    await chrome.tabs.create({ url, windowId, active: false })
      .catch(() => chrome.tabs.create({ url, active: false }));
  }
}

async function closeTabs(tabs, message) {
  await chrome.tabs.remove(tabs.map((t) => t.id));
  notify(message, () => reopen(tabs));
}

async function removeSaved(key, item) {
  await chrome.storage.local.remove(key);
  notify(`Removed "${item.title}".`, () => chrome.storage.local.set({ [key]: item }));
}

function favicon(pageUrl) {
  const src = new URL(chrome.runtime.getURL('/_favicon/'));
  src.search = new URLSearchParams({ pageUrl, size: '32' });
  return el('img', { src: src.href, alt: '', width: 16, height: 16 });
}

async function focusTab(tab) {
  await chrome.tabs.update(tab.id, { active: true });
  await chrome.windows.update(tab.windowId, { focused: true });
  const dashboard = await chrome.tabs.getCurrent();
  if (history.length === 1 && !dashboard.pinned) await chrome.tabs.remove(dashboard.id);
}

async function saveForLater(tab) {
  const title = tab.title || tab.url;
  await chrome.storage.local.set({
    [PREFIX + tab.url]: { title, url: tab.url, done: false, at: Date.now() },
  });
  await chrome.tabs.remove(tab.id);
}

function tabRow(tab, isCopy) {
  const title = tab.title || tab.url;
  return animated(el('li', { className: isCopy ? 'dupe' : '' },
    favicon(tab.url),
    keyed(el('button', { type: 'button', className: 'title', textContent: title, title: tab.url, onclick: () => focusTab(tab) }), `title:${tab.id}`),
    ...(isCopy ? [el('span', { className: 'badge', textContent: 'Duplicate' })] : []),
    el('span', { className: 'actions' },
      keyed(button('quiet', 'Save', `Save "${title}" for later and close it`, () => saveForLater(tab)), `save:${tab.id}`),
      keyed(button('quiet', 'Close', `Close "${title}"`, () => chrome.tabs.remove(tab.id)), `close:${tab.id}`),
    ),
  ), `tab-${tab.id}`, 'row');
}

function card(name, members, color, copies, ...extras) {
  const node = el('article', {},
    el('header', {},
      el('h2', { textContent: name }),
      el('span', { className: 'count', textContent: members.length }),
      ...extras,
    ),
    el('ul', {}, ...members.map((tab) => tabRow(tab, copies.has(tab.id)))),
  );
  node.dataset.color = color;
  return animated(node, `site-${name}`, 'card');
}

function siteCard([domain, members], copies) {
  const closeAll = button('quiet close-all', 'Close all', `Close all ${members.length} tabs from ${domain}`,
    () => closeTabs(members, `Closed ${plural(members.length, 'tab')} from ${domain}.`));
  return card(domain, members, colorOf(domain), copies, keyed(closeAll, `all:${domain}`));
}

function savedRow([key, item]) {
  const box = keyed(el('input', {
    type: 'checkbox',
    checked: item.done,
    ariaLabel: `Done: ${item.title}`,
    onchange: () => chrome.storage.local.set({ [key]: { ...item, done: box.checked } }),
  }), `done:${key}`);
  return animated(el('li', { className: item.done ? 'done' : '' },
    box,
    favicon(item.url),
    keyed(el('a', { href: item.url, textContent: item.title, title: item.url }), `link:${key}`),
    keyed(button('quiet', '×', `Remove "${item.title}"`, () => removeSaved(key, item)), `remove:${key}`),
  ), `saved-${item.at}`, 'row');
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

let draw;
let shown;

async function render() {
  const [tabs, stored] = await Promise.all([
    chrome.tabs.query({ windowType: 'normal' }),
    chrome.storage.local.get(null),
  ]);

  const byDomain = new Map();
  for (const tab of tabs) {
    const domain = !tab.pinned && domainOf(tab.url);
    if (!domain) continue;
    if (!byDomain.has(domain)) byDomain.set(domain, []);
    byDomain.get(domain).push(tab);
  }
  const sites = [...byDomain].sort(([a], [b]) => a.localeCompare(b));
  const saved = Object.entries(stored)
    .filter(([key]) => key.startsWith(PREFIX))
    .sort(([, a], [, b]) => a.done - b.done || b.at - a.at);
  const tabCount = sites.reduce((sum, [, members]) => sum + members.length, 0);
  const several = sites.filter(([, members]) => members.length > 1);
  const singles = sites.filter(([, members]) => members.length === 1).flatMap(([, members]) => members);
  const copies = duplicates(tabs);

  draw = () => {
    const focused = document.activeElement?.dataset.focus;
    $('summary').textContent = tabCount
      ? `${plural(tabCount, 'tab')} on ${plural(sites.length, 'site')}`
      : 'All tidy';
    $('dedupe').hidden = !copies.extra.length;
    $('dedupe').textContent = `Close ${plural(copies.extra.length, 'duplicate')}`;
    const cards = several.map((site) => siteCard(site, copies.all));
    if (singles.length) cards.push(card('Everything else', singles, 'grey', copies.all));
    $('open').replaceChildren(
      ...(cards.length
        ? cards
        : [el('p', { className: 'empty', textContent: 'No web tabs open. Pages you open show up here.' })]),
    );
    $('saved').replaceChildren(
      ...(saved.length
        ? saved.map(savedRow)
        : [el('li', { className: 'empty', textContent: 'Press Save on a tab to keep it here and close it.' })]),
    );
    if (focused) document.querySelector(`[data-focus="${CSS.escape(focused)}"]`)?.focus();
  };

  if (!$('grouping').disabled) $('grouping').checked = Boolean(stored.grouping);

  const layout = JSON.stringify([
    sites.map(([domain, members]) => [domain, members.map((t) => t.id)]),
    saved.map(([key]) => key),
  ]);
  if (shown === undefined || shown === layout) draw();
  else document.startViewTransition(() => draw()).ready.catch(() => {});
  shown = layout;
}

let timer;

function scheduleRender() {
  clearTimeout(timer);
  timer = setTimeout(render, 50);
}

function describe(on, { ok, error, groups, tabs }) {
  if (!ok) return `Chrome stopped part of that: ${error}. Try the switch again.`;
  if (!on) return 'Tabs are back where they were.';
  if (!groups) return 'Nothing to group yet. A site needs 2 or more tabs in the same window.';
  return `Grouped ${plural(tabs, 'tab')} into ${plural(groups, 'group')}. Tabs you open from now on stay where they are.`;
}

const RELOAD = 'Tab Tidy needs a reload. Open chrome://extensions, press the reload icon on Tab Tidy, then open a new tab.';

async function checkVersion() {
  const { version } = await (await fetch('manifest.json')).json();
  if (version !== chrome.runtime.getManifest().version) notify(RELOAD);
}

$('grouping').onchange = async () => {
  const toggle = $('grouping');
  toggle.disabled = true;
  try {
    const response = await chrome.runtime.sendMessage({ groupTabs: toggle.checked });
    notify(describe(toggle.checked, response));
  } catch {
    notify(RELOAD);
  } finally {
    toggle.disabled = false;
    scheduleRender();
  }
};

$('dedupe').onclick = async () => {
  const tabs = await chrome.tabs.query({ windowType: 'normal' });
  const { extra } = duplicates(tabs);
  const closing = tabs.filter((t) => extra.includes(t.id));
  await closeTabs(closing, `Closed ${plural(closing.length, 'duplicate')}. One copy of each is still open.`);
};

chrome.tabs.onCreated.addListener(scheduleRender);
chrome.tabs.onRemoved.addListener(scheduleRender);
chrome.tabs.onReplaced.addListener(scheduleRender);
chrome.tabs.onAttached.addListener(scheduleRender);
chrome.tabs.onUpdated.addListener((id, change) => {
  if (change.url || change.title || change.pinned !== undefined) scheduleRender();
});
chrome.storage.local.onChanged.addListener(scheduleRender);

$('version').textContent = `Tab Tidy ${chrome.runtime.getManifest().version}`;
render();
checkVersion();
