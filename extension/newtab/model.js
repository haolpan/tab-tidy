import { GROUPING_KEY, looseTabs, ownedGroups, userGroups } from '../shared/grouping.js';
import { SAVED_PREFIX } from '../shared/saved.js';
import { addressHints, domainOf, duplicates, idleDays, urlOf } from '../shared/tabs.js';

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

const shownTab = (tab) => [tab.id, tab.windowId, urlOf(tab), tab.title, tab.favIconUrl, idleDays(tab)];

export function dashboard(tabs, groups, stored, sessions = []) {
  const listed = tabs.filter((tab) => !tab.pinned && domainOf(urlOf(tab)));
  const state = stored[GROUPING_KEY];
  const own = new Map(userGroups(groups, state?.made).map((group) => [group.id, group]));
  const clustered = (members) => [...Map.groupBy(members, urlOf).values()].flat();
  const theirs = [...Map.groupBy(listed.filter((tab) => own.has(tab.groupId)), (tab) => tab.groupId)]
    .map(([id, members]) => [own.get(id), clustered(members)]);
  const sites = [...Map.groupBy(listed.filter((tab) => !own.has(tab.groupId)), (tab) => domainOf(urlOf(tab)))]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([domain, members]) => [domain, clustered(members)]);
  const saved = Object.entries(stored).filter(isSavedPage).sort(([, a], [, b]) => b.at - a.at);
  const closed = recoverable(sessions, tabs, saved);
  const copies = duplicates(tabs, new Set(own.keys()));
  const extraIds = new Set(copies.extra);
  const owned = ownedGroups(groups, state?.made);
  const grouped = Boolean(state && (state.restoring || Object.keys(owned).length));
  const loose = grouped && !state.restoring ? looseTabs(tabs, groups, owned).length : 0;

  const openTabs = new Map(tabs.map((tab) => [urlOf(tab), tab]));
  const hints = addressHints(listed);
  const layout = JSON.stringify([
    theirs.map(([group, members]) => [group.id, group.title, group.color, members.map((tab) => tab.id)]),
    sites.map(([domain, members]) => [domain, members.map((tab) => tab.id)]),
    saved.map(([key]) => key),
    closed.map((tab) => tab.sessionId),
  ]);
  const content = JSON.stringify([
    layout,
    [...theirs, ...sites].map(([, members]) => members.map(shownTab)),
    saved.map(([, item]) => [item.title, item.at, openTabs.has(item.url) && shownTab(openTabs.get(item.url))]),
    closed.map((tab) => [tab.title, tab.url]),
    [...copies.all],
    [...extraIds],
    [...hints],
  ]);

  return {
    theirs,
    sites,
    saved,
    closed,
    openTabs,
    copies: { all: copies.all, extra: extraIds },
    hints,
    extraTabs: tabs.filter((tab) => extraIds.has(tab.id)),
    grouped,
    loose,
    layout,
    content,
  };
}
