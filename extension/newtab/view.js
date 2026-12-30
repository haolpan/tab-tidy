import { colorOf } from '../shared/grouping.js';
import { idleDays, urlOf } from '../shared/tabs.js';
import { closeTabs, focusTab, moveBack, removeSaved, saveTabs } from './actions.js';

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
  return async () => {
    try {
      const undo = await run();
      if (message) notify(message, undo);
    } catch (error) {
      showError(error);
    }
  };
}

let expiry;

export function notify(text, undo, keep) {
  const status = $('status');
  clearTimeout(expiry);
  status.replaceChildren(el('span', { textContent: text }));
  if (undo) {
    status.append(button('undo', 'Undo', 'Undo', async () => {
      status.replaceChildren();
      await undo().catch(showError);
    }));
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

function tabRow(tab, copies) {
  const url = urlOf(tab);
  const title = tab.title || url;
  const copy = copies.all.has(tab.id);
  const badge = copies.extra.has(tab.id) ? 'Extra copy' : 'Keeping';
  const idle = idleDays(tab);
  const link = el('button', {
    type: 'button', className: 'title', textContent: title,
    title: `${title}\n${url}`, onclick: action(() => focusTab(tab)),
  });
  const save = iconButton('save', 'Save for later and close', `Save "${title}" for later and close it`,
    action(() => saveTabs([tab]), `Saved "${title}" for later.`));
  const close = iconButton('close', 'Close tab', `Close "${title}"`,
    action(() => closeTabs([tab]), `Closed "${title}".`));
  return animated(el('li', { className: copy ? 'dupe' : '' },
    favicon(url),
    keyed(link, `title:${tab.id}`),
    ...(copy ? [el('span', { className: 'badge', textContent: badge })] : []),
    ...(idle >= 7 ? [el('span', { className: 'age', textContent: `Idle ${idle} days` })] : []),
    keyed(save, `save:${tab.id}`),
    keyed(close, `close:${tab.id}`),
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
    action(() => saveTabs(members), `Saved ${count} from ${domain} for later.`));
  const closeAll = button('quiet danger', 'Close all', `Close all ${count} from ${domain}`,
    action(() => closeTabs(members), `Closed ${count} from ${domain}.`));
  return card(domain, members, colorOf(domain), copies,
    el('span', { className: 'all' }, keyed(saveAll, `saveall:${domain}`), keyed(closeAll, `all:${domain}`)));
}

export function greet() {
  const now = new Date();
  const part = now.getHours() < 12 ? 'morning' : now.getHours() < 18 ? 'afternoon' : 'evening';
  const date = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  $('greeting').textContent = `Good ${part}. It's ${date}.`;
}

function savedRow([key, item]) {
  const { url, title } = item;
  const link = el('a', { href: url, textContent: title, title: `${title}\n${url}` });
  const back = iconButton('back', 'Move back to tabs', `Move "${title}" back to tabs`,
    action(() => moveBack(key, item), `Moved "${title}" back to your tabs.`));
  const remove = iconButton('close', 'Remove from list', `Remove "${title}"`,
    action(() => removeSaved(key, item), `Removed "${title}".`));
  return animated(el('li', {},
    favicon(url),
    keyed(link, `link:${key}`),
    keyed(back, `back:${key}`),
    keyed(remove, `remove:${key}`),
  ), `saved-${item.at}`, 'row');
}

export const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

function draw({ sites, saved, copies, extraTabs }) {
  const tabCount = sites.reduce((sum, [, members]) => sum + members.length, 0);
  const several = sites.filter(([, members]) => members.length > 1);
  const singles = sites.filter(([, members]) => members.length === 1).flatMap(([, members]) => members);

  const focused = document.activeElement?.dataset.focus;
  const sameKind = `[data-focus^="${focused?.split(':')[0]}:"]`;
  const position = [...document.querySelectorAll(sameKind)].indexOf(document.activeElement);
  $('summary').textContent = tabCount
    ? `${plural(tabCount, 'tab')} on ${plural(sites.length, 'site')}`
    : 'All tidy';
  $('dedupe').hidden = !extraTabs.length;
  $('dedupe').textContent = `Close ${plural(extraTabs.length, 'duplicate')}`;
  $('dedupe').onclick = action(
    () => closeTabs(extraTabs, { checkDuplicates: true }),
    `Closed ${plural(extraTabs.length, 'duplicate')}. One copy of each is still open.`,
  );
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
}

let shown;
let latest;

export function render(model) {
  latest = model;
  if (!$('group').disabled) {
    $('group').textContent = model.grouped ? 'Ungroup tab bar' : 'Group tab bar';
    $('regroup').hidden = !model.loose;
    $('regroup').textContent = `Group ${plural(model.loose, 'new tab')}`;
  }

  if (shown === undefined || shown === model.layout) draw(model);
  else document.startViewTransition(() => draw(latest)).ready.catch(() => {});
  shown = model.layout;
}
