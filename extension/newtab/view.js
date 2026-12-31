import { colorOf } from '../shared/grouping.js';
import { domainOf, idleDays, matches, shortTitle, urlOf } from '../shared/tabs.js';
import { closeTabs, focusTab, moveBack, removeSaved, reopenClosed, restoreClosed, saveTabs } from './actions.js';

const IDLE_DAYS = 3;
const SAVED_SHOWN = 5;
let allSaved = false;

const ICONS = {
  back: 'M19 12H5M11 6l-6 6 6 6',
  save: 'M6 4h12v16l-6-4-6 4z',
  close: 'M6 6l12 12M18 6L6 18',
};

export const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function animated(node, name, kind) {
  node.style.viewTransitionName = CSS.escape(name);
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
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICONS[icon]);
  svg.append(path);
  const node = el('button', { type: 'button', className: `act ${icon}`, ariaLabel: label, onclick }, svg);
  node.dataset.tip = hint;
  return node;
}

export function showError(error) {
  notify(`Couldn’t finish that action. ${error.message}`, undefined, true);
}

function action(run, message) {
  let running = false;
  return async () => {
    if (running) return;
    running = true;
    drawn = undefined;
    try {
      const undo = await run();
      if (message) notify(message, undo);
    } catch (error) {
      running = false;
      showError(error);
      document.dispatchEvent(new Event('stale'));
    }
  };
}

let expiry;

export function notify(text, undo, keep) {
  const status = $('status');
  clearTimeout(expiry);
  status.replaceChildren(el('span', { textContent: text }));
  if (undo) {
    const back = button('undo', 'Undo', 'Undo', async (event) => {
      if (event.currentTarget.matches(':focus-visible')) $('search').focus({ preventScroll: true });
      status.replaceChildren();
      await undo().catch(showError);
    });
    back.ariaKeyShortcuts = 'Control+Z Meta+Z';
    status.append(back);
  }
  if (keep) return;
  expiry = setTimeout(function hide() {
    if (status.matches(':hover, :focus-within')) expiry = setTimeout(hide, 2000);
    else status.replaceChildren();
  }, 10000);
}

function favicon(pageUrl) {
  const src = new URL(chrome.runtime.getURL('/_favicon/'));
  src.search = new URLSearchParams({ pageUrl, size: '32' });
  return el('img', { src: src.href, alt: '', width: 16, height: 16 });
}

function searchable(node, title, url) {
  node.dataset.url = url;
  node.dataset.text = `${title} ${url}`;
  return node;
}

function tabRow(tab, { copies, hints }) {
  const url = urlOf(tab);
  const title = tab.title || url;
  const copy = copies.all.has(tab.id);
  const extra = copies.extra.has(tab.id);
  const idle = idleDays(tab);
  const unused = idle >= IDLE_DAYS ? `Not opened for ${idle} days` : '';
  const link = el('button', {
    type: 'button', className: 'title', textContent: title, dir: 'auto',
    title: [title, url, unused].filter(Boolean).join('\n'), onclick: () => focusTab(tab).catch(showError),
  });
  const hint = hints.get(tab.id);
  const name = keyed(link, `title:${tab.id}`);
  const label = hint
    ? el('span', { className: 'text' }, name, el('span', { className: 'where', textContent: hint }))
    : name;
  const save = iconButton('save', 'Save for later and close', `Save "${title}" for later and close it`,
    action(() => saveTabs([tab]), `Saved "${shortTitle(title)}" for later.`));
  const close = iconButton('close', 'Close tab', `Close "${title}"`,
    action(() => closeTabs([tab]), `Closed "${shortTitle(title)}".`));
  const icon = el('span', { className: 'icon' }, favicon(url));
  if (unused) icon.append(el('span', { className: 'age', textContent: `${idle}d`, role: 'img', ariaLabel: unused, title: unused }));
  return animated(searchable(el('li', { className: extra ? 'dupe' : '' },
    icon,
    label,
    ...(copy ? [el('span', { className: extra ? 'badge' : 'badge keep', textContent: extra ? 'Duplicate' : 'Keeping' })] : []),
    keyed(save, `save:${tab.id}`),
    keyed(close, `close:${tab.id}`),
  ), title, url), `tab-${tab.id}`, 'row');
}

function card(key, name, members, color, notes, ...extras) {
  const node = el('article', {},
    el('header', {},
      el('span', { className: 'tab' },
        el('h2', { textContent: name, title: name, dir: 'auto' }),
        el('span', { className: 'count', textContent: members.length }),
      ),
      ...extras,
    ),
    el('ul', {}, ...members.map((tab) => tabRow(tab, notes))),
  );
  node.dataset.color = color;
  return animated(node, `site-${key}`, 'card');
}

function actionCard(key, name, from, members, color, notes) {
  const count = plural(members.length, 'tab');
  const saveAll = button('quiet', 'Save all', `Save all ${count} from ${from} for later and close them`,
    action(() => saveTabs(members), `Saved ${plural(new Set(members.map(urlOf)).size, 'page')} from ${from} for later.`));
  const closeAll = button('quiet danger', 'Close all', `Close all ${count} from ${from}`,
    action(() => closeTabs(members), `Closed ${count} from ${from}.`));
  return card(key, name, members, color, notes,
    el('span', { className: 'all' }, keyed(saveAll, `saveall:${key}`), keyed(closeAll, `all:${key}`)));
}

function groupCard([group, members], notes) {
  const name = group.title || 'Untitled group';
  return actionCard(`group:${group.id}`, name, `your "${name}" group`, members, group.color, notes);
}

function siteCard([domain, members], notes) {
  const node = actionCard(domain, domain, domain, members, colorOf(domain), notes);
  node.querySelector('h2').before(favicon(urlOf(members.find((tab) => tab.favIconUrl) ?? members[0])));
  return node;
}

function celebration() {
  const pieces = ['blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange'].map((color, index) => {
    const piece = el('i');
    piece.dataset.color = color;
    piece.style.setProperty('--angle', `${index * 45}deg`);
    return piece;
  });
  return el('div', { className: 'empty tidy' },
    el('span', { className: 'confetti', ariaHidden: 'true' }, ...pieces),
    el('img', { src: 'icons/128.png', alt: '', width: 64, height: 64 }),
    el('p', { textContent: 'No web tabs open. Pages you open show up here.' }),
  );
}

export function greet() {
  const now = new Date();
  const part = now.getHours() < 12 ? 'morning' : now.getHours() < 18 ? 'afternoon' : 'evening';
  const date = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  document.documentElement.dataset.daypart = part;
  $('greeting').textContent = `Good ${part}. It's ${date}.`;
}

function savedRow([key, item], openTabs) {
  const { url } = item;
  const title = item.title || url;
  const link = el('a', { href: url, textContent: title, dir: 'auto', title: `${title}\n${url}` });
  const open = openTabs.get(url);
  if (open) {
    link.onclick = (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      focusTab(open).catch(showError);
    };
  }
  const back = iconButton('back', 'Move back to tabs', `Move "${title}" back to tabs`,
    action(() => moveBack(key, item), `Moved "${shortTitle(title)}" back to your tabs.`));
  const remove = iconButton('close', 'Remove from list', `Remove "${title}"`,
    action(() => removeSaved(key, item), `Removed "${shortTitle(title)}".`));
  return animated(searchable(el('li', {},
    favicon(url),
    keyed(link, `link:${key}`),
    keyed(back, `back:${key}`),
    keyed(remove, `remove:${key}`),
  ), title, url), `saved-${item.at}`, 'row');
}

function closedRow(tab) {
  const { url, sessionId } = tab;
  const title = tab.title || url;
  const link = el('button', {
    type: 'button', className: 'title', textContent: title, dir: 'auto',
    title: `${title}\n${url}`, onclick: action(() => reopenClosed(tab)),
  });
  const restore = iconButton('back', 'Reopen and stay here', `Reopen "${title}" and stay here`,
    action(() => restoreClosed(tab), `Reopened "${shortTitle(title)}".`));
  return animated(searchable(el('li', {},
    favicon(url),
    keyed(link, `closed:${sessionId}`),
    keyed(restore, `restore:${sessionId}`),
  ), title, url), `closed-${sessionId}`, 'row');
}

export function applySearch() {
  const query = $('search').value.trim();
  for (const row of document.querySelectorAll('li[data-text]')) row.hidden = !matches(row.dataset.text, query);
  for (const node of document.querySelectorAll('#open article')) node.hidden = !node.querySelector('li:not([hidden])');
  const kept = [...$('saved').querySelectorAll('li[data-text]')];
  if (!query && !allSaved) for (const row of kept.slice(SAVED_SHOWN)) row.hidden = true;
  $('more').hidden = Boolean(query) || kept.length <= SAVED_SHOWN;
  $('more').textContent = allSaved ? 'Show fewer' : `Show all ${kept.length}`;
  $('more').ariaExpanded = String(allSaved);
  document.querySelector('li.next')?.classList.remove('next');
  if (query) document.querySelector('li[data-text]:not([hidden])')?.classList.add('next');
  document.body.classList.toggle('searching', Boolean(query));
  $('nomatch').hidden = !query || Boolean(document.querySelector('li[data-text]:not([hidden])'));
}

export function openFirstMatch() {
  if ($('search').value.trim()) document.querySelector('li[data-text]:not([hidden]) :is(.title, a)')?.click();
}

export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

const FLIGHT = 0.5;
const GLOW = 1;
const pageNames = new Map();
const arrivals = new Map();
let places = new Map();

function choreograph() {
  const rows = [...document.querySelectorAll('li[data-url]')];
  const open = rows.filter((row) => row.closest('#open')).map((row) => row.dataset.url);
  const repeated = new Set(open.filter((url, index) => open.indexOf(url) !== index));
  const next = new Map();
  for (const row of rows) {
    const { url } = row.dataset;
    if (next.has(url) || repeated.has(url)) continue;
    const zone = row.closest('#open') ? 'open' : row.parentElement.id;
    next.set(url, zone);
    if (!pageNames.has(url)) pageNames.set(url, pageNames.size);
    row.style.viewTransitionName = `page-${pageNames.get(url)}`;
    if (places.has(url) && places.get(url) !== zone) arrivals.set(url, { zone, at: performance.now() });
    const arrival = arrivals.get(url);
    const age = arrival && (performance.now() - arrival.at) / 1000;
    if (arrival?.zone !== zone || age > FLIGHT + GLOW) continue;
    row.style.viewTransitionClass = `row fly to-${zone}`;
    row.style.setProperty('--delay', `${FLIGHT - age}s`);
    row.classList.add('landed', `to-${zone}`);
  }
  places = next;
}

function draw({ theirs, sites, saved, closed, openTabs, copies, hints, extraTabs }) {
  const all = [...theirs, ...sites].flatMap(([, members]) => members);
  const tabCount = all.length;
  const siteCount = new Set(all.map((tab) => domainOf(urlOf(tab)))).size;
  const several = sites.filter(([, members]) => members.length > 1);
  const singles = sites.filter(([, members]) => members.length === 1).flatMap(([, members]) => members);

  const focused = document.activeElement?.dataset.focus;
  const sameKind = `[data-focus^="${focused?.split(':')[0]}:"]`;
  const position = [...document.querySelectorAll(sameKind)].indexOf(document.activeElement);
  $('summary').textContent = tabCount
    ? `${plural(tabCount, 'tab')} on ${plural(siteCount, 'site')}`
    : 'All tidy';
  const dedupeLeaving = !extraTabs.length && $('dedupe').matches(':focus-visible');
  $('dedupe').hidden = !extraTabs.length;
  $('dedupe').textContent = `Close ${plural(extraTabs.length, 'duplicate')}`;
  $('dedupe').onclick = action(
    () => closeTabs(extraTabs, { checkDuplicates: true }),
    `Closed ${plural(extraTabs.length, 'duplicate')}. One copy of each is still open.`,
  );
  const notes = { copies, hints };
  const cards = [
    ...theirs.map((group) => groupCard(group, notes)),
    ...several.map((site) => siteCard(site, notes)),
  ];
  if (singles.length) cards.push(card('else', 'Everything else', singles, 'grey', notes));
  if (cards.length) $('open').replaceChildren(...cards);
  else if (!$('open').querySelector('.tidy')) $('open').replaceChildren(celebration());
  $('saved').replaceChildren(
    ...(saved.length
      ? saved.map((entry) => savedRow(entry, openTabs))
      : [el('li', { className: 'empty', textContent: 'Nothing saved yet. The bookmark button on a tab keeps it here and closes it.' })]),
  );
  $('more').onclick = () => {
    allSaved = !allSaved;
    applySearch();
  };
  $('recent').replaceChildren(
    ...(closed.length
      ? closed.map(closedRow)
      : [el('li', { className: 'empty', textContent: 'Tabs you close show up here.' })]),
  );
  choreograph();
  applySearch();
  if (focused) {
    const others = document.querySelectorAll(sameKind);
    const next = others[Math.min(position, others.length - 1)];
    (document.querySelector(`[data-focus="${CSS.escape(focused)}"]`) ?? next)?.focus({ preventScroll: true });
  }
  if (dedupeLeaving) $('search').focus({ preventScroll: true });
}

let drawn;
let shown;
let latest;
let moving;
let movedAt;

function unnameOffscreen(keep = new Set()) {
  const nodes = [...document.querySelectorAll('#open article, li[data-url]')];
  const near = nodes.map((node) => {
    const { top, bottom } = node.getBoundingClientRect();
    return bottom > -innerHeight / 2 && top < innerHeight * 1.5;
  });
  const named = new Set();
  const muted = [];
  nodes.forEach((node, index) => {
    const name = node.style.viewTransitionName;
    if (near[index] || keep.has(name)) return named.add(name);
    muted.push([node, name]);
    node.style.viewTransitionName = 'none';
  });
  return { named, restore: () => muted.forEach(([node, name]) => { node.style.viewTransitionName = name; }) };
}

function paint() {
  const model = latest;
  if (model.content === drawn) return;
  drawn = model.content;
  const same = shown === undefined || shown === model.layout;
  shown = model.layout;
  if (same) return draw(model);
  const { named } = unnameOffscreen();
  let after;
  movedAt = performance.now();
  moving = document.startViewTransition(() => {
    draw(model);
    after = unnameOffscreen(named);
  });
  moving.ready.catch(() => {});
  moving.finished.finally(() => {
    after?.restore();
    moving = undefined;
    if (latest !== model) paint();
  });
}

document.addEventListener('mousedown', (event) => {
  const { target, button, ctrlKey, metaKey, shiftKey, clientX, clientY } = event;
  if (!moving || target !== document.documentElement || button || ctrlKey || metaKey || shiftKey) return;
  if (performance.now() - movedAt < 200) return;
  moving.skipTransition();
  const control = document.elementFromPoint(clientX, clientY)?.closest('button, a, input');
  if (!control?.matches('input')) return control?.click();
  event.preventDefault();
  control.focus();
});

export function render(model) {
  latest = model;
  if (!$('group').disabled) {
    $('group').textContent = model.grouped ? 'Ungroup tab bar' : 'Group tab bar';
    $('regroup').hidden = !model.loose;
    $('regroup').textContent = `Group ${plural(model.loose, 'new tab')}`;
  }
  if (!moving) paint();
}
