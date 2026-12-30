import { GROUPING_KEY, isOurs, looseTabs } from '../shared/grouping.js';
import { SAVED_PREFIX } from '../shared/saved.js';
import { addressHints, domainOf, duplicates, urlOf } from '../shared/tabs.js';

function isSavedPage([key, item]) {
  return key.startsWith(SAVED_PREFIX) && typeof item?.url === 'string' &&
    key === SAVED_PREFIX + item.url && Boolean(domainOf(item.url));
}

const CLOSED_SHOWN = 5;

function recoverable(sessions, taken) {
  const found = [];
  for (const tab of sessions.flatMap((session) => session.tab ?? session.window?.tabs ?? [])) {
    if (found.length === CLOSED_SHOWN) break;
    if (!domainOf(tab.url) || taken.has(tab.url)) continue;
    taken.add(tab.url);
    found.push(tab);
  }
  return found;
}

function copiesTogether(members) {
  const byUrl = new Map();
  for (const tab of members) {
    const url = urlOf(tab);
    if (!byUrl.has(url)) byUrl.set(url, []);
    byUrl.get(url).push(tab);
  }
  return [...byUrl.values()].flat();
}

export function dashboard(tabs, groups, stored, sessions = []) {
  const byDomain = new Map();
  for (const tab of tabs) {
    const domain = !tab.pinned && domainOf(urlOf(tab));
    if (!domain) continue;
    if (!byDomain.has(domain)) byDomain.set(domain, []);
    byDomain.get(domain).push(tab);
  }
  const sites = [...byDomain]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([domain, members]) => [domain, copiesTogether(members)]);
  const saved = Object.entries(stored).filter(isSavedPage).sort(([, a], [, b]) => b.at - a.at);
  const closed = recoverable(sessions, new Set([...tabs.map(urlOf), ...saved.map(([, item]) => item.url)]));
  const copies = duplicates(tabs);
  const extraIds = new Set(copies.extra);
  const state = stored[GROUPING_KEY];
  const grouped = Boolean(state && (state.restoring || groups.some((g) => isOurs(g, tabs, state.made))));
  const loose = grouped && !state.restoring ? looseTabs(tabs, groups, state.made).length : 0;

  return {
    sites,
    saved,
    closed,
    copies: { all: copies.all, extra: extraIds },
    hints: addressHints(sites.flatMap(([, members]) => members)),
    extraTabs: tabs.filter((tab) => extraIds.has(tab.id)),
    grouped,
    loose,
    layout: JSON.stringify([
      sites.map(([domain, members]) => [domain, members.map((tab) => tab.id)]),
      saved.map(([key]) => key),
      closed.map((tab) => tab.sessionId),
    ]),
  };
}
