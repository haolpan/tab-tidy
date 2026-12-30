import { GROUPING_KEY, isOurs, looseTabs } from '../shared/grouping.js';
import { SAVED_PREFIX } from '../shared/saved.js';
import { addressHints, domainOf, duplicates, urlOf } from '../shared/tabs.js';

function isSavedPage([key, item]) {
  return key.startsWith(SAVED_PREFIX) && typeof item?.url === 'string' &&
    key === SAVED_PREFIX + item.url && Boolean(domainOf(item.url));
}

const CLOSED_SHOWN = 10;

function recoverable(sessions, tabs, saved) {
  const listed = new Set();
  const closedBySaving = (url, closedAt) => saved.some(([, item]) => item.url === url && Math.abs(closedAt - item.at) < 2000);
  const reopened = (url, closedAt) => tabs.some((tab) => urlOf(tab) === url && tab.lastAccessed >= closedAt + 1000);
  const found = [];
  for (const session of sessions) {
    for (const tab of session.tab ? [session.tab] : session.window?.tabs ?? []) {
      if (found.length === CLOSED_SHOWN) return found;
      const closedAt = session.lastModified * 1000;
      if (!domainOf(tab.url) || listed.has(tab.url) || closedBySaving(tab.url, closedAt) || reopened(tab.url, closedAt)) continue;
      listed.add(tab.url);
      found.push(tab);
    }
  }
  return found;
}

export function dashboard(tabs, groups, stored, sessions = []) {
  const listed = tabs.filter((tab) => !tab.pinned && domainOf(urlOf(tab)));
  const sites = [...Map.groupBy(listed, (tab) => domainOf(urlOf(tab)))]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([domain, members]) => [domain, [...Map.groupBy(members, urlOf).values()].flat()]);
  const saved = Object.entries(stored).filter(isSavedPage).sort(([, a], [, b]) => b.at - a.at);
  const closed = recoverable(sessions, tabs, saved);
  const copies = duplicates(tabs);
  const extraIds = new Set(copies.extra);
  const state = stored[GROUPING_KEY];
  const grouped = Boolean(state && (state.restoring || groups.some((g) => isOurs(g, tabs, state.made))));
  const loose = grouped && !state.restoring ? looseTabs(tabs, groups, state.made).length : 0;

  return {
    sites,
    saved,
    closed,
    openTabs: new Map(tabs.map((tab) => [urlOf(tab), tab])),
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
