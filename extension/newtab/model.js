import { GROUPING_KEY, isOurs, looseTabs } from '../shared/grouping.js';
import { SAVED_PREFIX } from '../shared/saved.js';
import { domainOf, duplicates, urlOf } from '../shared/tabs.js';

function isSavedPage([key, item]) {
  return key.startsWith(SAVED_PREFIX) && typeof item?.url === 'string' &&
    key === SAVED_PREFIX + item.url && Boolean(domainOf(item.url));
}

export function dashboard(tabs, groups, stored) {
  const byDomain = new Map();
  for (const tab of tabs) {
    const domain = !tab.pinned && domainOf(urlOf(tab));
    if (!domain) continue;
    if (!byDomain.has(domain)) byDomain.set(domain, []);
    byDomain.get(domain).push(tab);
  }
  const sites = [...byDomain].sort(([a], [b]) => a.localeCompare(b));
  const saved = Object.entries(stored).filter(isSavedPage).sort(([, a], [, b]) => b.at - a.at);
  const copies = duplicates(tabs);
  const extraIds = new Set(copies.extra);
  const state = stored[GROUPING_KEY];
  const grouped = Boolean(state && (state.restoring || groups.some((g) => isOurs(g, tabs, state.made))));
  const loose = grouped && !state.restoring ? looseTabs(tabs, groups, state.made).length : 0;

  return {
    sites,
    saved,
    copies: { all: copies.all, extra: extraIds },
    extraTabs: tabs.filter((tab) => extraIds.has(tab.id)),
    grouped,
    loose,
    layout: JSON.stringify([
      sites.map(([domain, members]) => [domain, members.map((tab) => tab.id)]),
      saved.map(([key]) => key),
    ]),
  };
}
