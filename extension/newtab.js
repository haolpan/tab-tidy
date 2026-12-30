import { colorOf, domainOf, duplicates, isOurs, looseTabs, urlOf } from './grouping.js';

const PREFIX = 'saved:';
const svg = (path) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
const ICONS = { back: svg('M19 12H5M11 6l-6 6 6 6'), save: svg('M6 4h12v16l-6-4-6 4z'), close: svg('M6 6l12 12M18 6L6 18') };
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

function iconButton(icon, hint, label, onclick) {
  const node = el('button', { type: 'button', className: `act ${icon}`, innerHTML: ICONS[icon], ariaLabel: label, onclick });
  node.dataset.tip = hint;
  return node;
}

let expiry;

function notify(text, undo, keep) {
  const status = $('status');
  clearTimeout(expiry);
  status.replaceChildren(el('span', { textContent: text }));
  if (undo) {
    status.append(button('undo', 'Undo', 'Undo', async () => {
      status.replaceChildren();
      await undo();
    }));
  }
  if (keep) return;
  expiry = setTimeout(function hide() {
    if (status.matches(':hover, :focus-within')) expiry = setTimeout(hide, 2000);
    else status.replaceChildren();
  }, 10000);
}

async function reopen(tabs) {
  for (const tab of tabs) {
    const url = urlOf(tab);
    await chrome.tabs.create({ url, windowId: tab.windowId, active: false })
      .catch(() => chrome.tabs.create({ url, active: false }));
  }
}

async function closeTabs(tabs, message) {
  await chrome.tabs.remove(tabs.map((t) => t.id));
  notify(message, () => reopen(tabs));
}

async function saveTabs(tabs, message) {
  const keys = tabs.map((t) => PREFIX + urlOf(t));
  const before = await chrome.storage.local.get(keys);
  const now = Date.now();
  await chrome.storage.local.set(Object.fromEntries(tabs.map((tab, i) => {
    const url = urlOf(tab);
    return [PREFIX + url, { title: tab.title || url, url, at: now + i }];
  })));
  await chrome.tabs.remove(tabs.map((t) => t.id));
  notify(message, async () => {
    await chrome.storage.local.remove(keys.filter((key) => !(key in before)));
    await chrome.storage.local.set(before);
    await reopen(tabs);
  });
}

async function moveBack(key, item) {
  const tab = await chrome.tabs.create({ url: item.url, active: false });
  await chrome.storage.local.remove(key);
  notify(`Moved "${item.title}" back to your tabs.`, async () => {
    await chrome.storage.local.set({ [key]: item });
    await chrome.tabs.remove(tab.id).catch(() => {});
  });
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

function tabRow(tab, copies) {
  const url = urlOf(tab);
  const title = tab.title || url;
  const copy = copies.all.has(tab.id);
  const badge = copies.extra.includes(tab.id) ? 'Extra copy' : 'Keeping';
  return animated(el('li', { className: copy ? 'dupe' : '' },
    favicon(url),
    keyed(el('button', { type: 'button', className: 'title', textContent: title, title: `${title}\n${url}`, onclick: () => focusTab(tab) }), `title:${tab.id}`),
    ...(copy ? [el('span', { className: 'badge', textContent: badge })] : []),
    keyed(iconButton('save', 'Save for later and close', `Save "${title}" for later and close it`, () => saveTabs([tab], `Saved "${title}" for later.`)), `save:${tab.id}`),
    keyed(iconButton('close', 'Close tab', `Close "${title}"`, () => closeTabs([tab], `Closed "${title}".`)), `close:${tab.id}`),
  ), `tab-${tab.id}`, 'row');
}

function card(name, members, color, copies, ...extras) {
  const node = el('article', {},
    el('header', {},
      el('h2', { textContent: name }),
      el('span', { className: 'count', textContent: members.length }),
      ...extras,
    ),
    el('ul', {}, ...members.map((tab) => tabRow(tab, copies))),
  );
  node.dataset.color = color;
  return animated(node, `site-${name}`, 'card');
}

function siteCard([domain, members], copies) {
  const count = plural(members.length, 'tab');
  const saveAll = button('quiet', 'Save all', `Save all ${count} from ${domain} for later and close them`,
    () => saveTabs(members, `Saved ${count} from ${domain} for later.`));
  const closeAll = button('quiet danger', 'Close all', `Close all ${count} from ${domain}`,
    () => closeTabs(members, `Closed ${count} from ${domain}.`));
  return card(domain, members, colorOf(domain), copies,
    el('span', { className: 'all' }, keyed(saveAll, `saveall:${domain}`), keyed(closeAll, `all:${domain}`)));
}

function greet() {
  const now = new Date();
  const part = now.getHours() < 12 ? 'morning' : now.getHours() < 18 ? 'afternoon' : 'evening';
  const date = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  $('greeting').textContent = `Good ${part}. It's ${date}.`;
}

function savedRow([key, item]) {
  return animated(el('li', {},
    favicon(item.url),
    keyed(el('a', { href: item.url, textContent: item.title, title: `${item.title}\n${item.url}` }), `link:${key}`),
    keyed(iconButton('back', 'Move back to tabs', `Move "${item.title}" back to tabs`, () => moveBack(key, item)), `back:${key}`),
    keyed(iconButton('close', 'Remove from list', `Remove "${item.title}"`, () => removeSaved(key, item)), `remove:${key}`),
  ), `saved-${item.at}`, 'row');
}

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

let draw;
let shown;
let grouped = false;

async function render() {
  const [tabs, groups, stored] = await Promise.all([
    chrome.tabs.query({ windowType: 'normal' }),
    chrome.tabGroups.query({}),
    chrome.storage.local.get(null),
  ]);

  const byDomain = new Map();
  for (const tab of tabs) {
    const domain = !tab.pinned && domainOf(urlOf(tab));
    if (!domain) continue;
    if (!byDomain.has(domain)) byDomain.set(domain, []);
    byDomain.get(domain).push(tab);
  }
  const sites = [...byDomain].sort(([a], [b]) => a.localeCompare(b));
  const saved = Object.entries(stored)
    .filter(([key]) => key.startsWith(PREFIX))
    .sort(([, a], [, b]) => b.at - a.at);
  const tabCount = sites.reduce((sum, [, members]) => sum + members.length, 0);
  const several = sites.filter(([, members]) => members.length > 1);
  const singles = sites.filter(([, members]) => members.length === 1).flatMap(([, members]) => members);
  const copies = duplicates(tabs);

  draw = () => {
    const focused = document.activeElement?.dataset.focus;
    const sameKind = `[data-focus^="${focused?.split(':')[0]}:"]`;
    const position = [...document.querySelectorAll(sameKind)].indexOf(document.activeElement);
    $('summary').textContent = tabCount
      ? `${plural(tabCount, 'tab')} on ${plural(sites.length, 'site')}`
      : 'All tidy';
    $('dedupe').hidden = !copies.extra.length;
    $('dedupe').textContent = `Close ${plural(copies.extra.length, 'duplicate')}`;
    const cards = several.map((site) => siteCard(site, copies));
    if (singles.length) cards.push(card('Everything else', singles, 'grey', copies));
    $('open').replaceChildren(
      ...(cards.length
        ? cards
        : [el('p', { className: 'empty', textContent: 'No web tabs open. Pages you open show up here.' })]),
    );
    $('saved').replaceChildren(
      ...(saved.length
        ? saved.map(savedRow)
        : [el('li', { className: 'empty', textContent: 'Nothing saved yet. The bookmark button on a tab keeps it here and closes it.' })]),
    );
    if (focused) {
      const others = document.querySelectorAll(sameKind);
      const next = others[Math.min(position, others.length - 1)];
      (document.querySelector(`[data-focus="${CSS.escape(focused)}"]`) ?? next)?.focus();
    }
  };

  if (!$('group').disabled) {
    const state = stored.grouping;
    const ours = state ? groups.filter((g) => isOurs(g, tabs, state.made)) : [];
    grouped = Boolean(state?.restoring) || ours.length > 0;
    const loose = state && !state.restoring && ours.length ? looseTabs(tabs, groups, state.made).length : 0;
    $('group').textContent = grouped ? 'Ungroup tab bar' : 'Group tab bar';
    $('regroup').hidden = !loose;
    $('regroup').textContent = `Group ${plural(loose, 'new tab')}`;
  }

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
  if (!ok) return `Chrome stopped part of that: ${error}. Try the button again.`;
  if (!on) return 'Tabs are back where they were.';
  if (!groups) return 'Nothing to group yet. A site needs 2 or more tabs in the same window.';
  return `Grouped ${plural(tabs, 'tab')} into ${plural(groups, 'group')}. Tabs you open from now on stay where they are.`;
}

const RELOAD = 'Tab Tidy needs a reload. Open chrome://extensions, press the reload icon on Tab Tidy, then open a new tab.';

async function checkVersion() {
  const { version } = await (await fetch('manifest.json')).json();
  if (version !== chrome.runtime.getManifest().version) notify(RELOAD, undefined, true);
}

async function arrange(groupTabs) {
  const buttons = [$('group'), $('regroup')];
  const held = document.activeElement;
  for (const node of buttons) node.disabled = true;
  try {
    const response = await chrome.runtime.sendMessage({ groupTabs });
    notify(describe(groupTabs, response), undefined, !response.ok);
  } catch {
    notify(RELOAD, undefined, true);
  } finally {
    for (const node of buttons) node.disabled = false;
    await render();
    if (buttons.includes(held)) $('group').focus();
  }
}

$('group').onclick = () => arrange(!grouped);
$('regroup').onclick = () => arrange(true);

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
  if (change.url || change.title || change.pinned !== undefined || change.groupId !== undefined) scheduleRender();
});
chrome.tabGroups.onUpdated.addListener(scheduleRender);
chrome.tabGroups.onRemoved.addListener(scheduleRender);
chrome.storage.local.onChanged.addListener(scheduleRender);

$('version').textContent = `Tab Tidy ${chrome.runtime.getManifest().version}`;
greet();
render();
checkVersion();
