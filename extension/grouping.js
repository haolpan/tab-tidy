export const NO_GROUP = -1;

const COLORS = ['blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange'];

export const colorOf = (domain) =>
  COLORS[[...domain].reduce((sum, char) => sum + char.charCodeAt(0), 0) % COLORS.length];

export const urlOf = (tab) => tab.pendingUrl || tab.url;

export function domainOf(url) {
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== 'http:' && protocol !== 'https:') return null;
    return hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

export const isOurs = (group, tabs, made = {}) =>
  made[group.id] === group.title ||
  tabs.some((t) => t.groupId === group.id && domainOf(urlOf(t)) === group.title);

export function plan(tabs, groups, made = {}) {
  const ours = new Map(groups.filter((g) => isOurs(g, tabs, made)).map((g) => [g.id, g.title]));
  const byDomain = new Map();
  for (const tab of tabs) {
    if (tab.pinned || (tab.groupId !== NO_GROUP && !ours.has(tab.groupId))) continue;
    const domain = domainOf(urlOf(tab));
    if (!domain) continue;
    if (!byDomain.has(domain)) byDomain.set(domain, []);
    byDomain.get(domain).push(tab);
  }

  const wanted = [];
  const ungroup = [];
  for (const [domain, members] of byDomain) {
    if (members.length < 2) {
      ungroup.push(...members.filter((t) => ours.has(t.groupId)).map((t) => t.id));
      continue;
    }
    const groupId = [...ours].find(([, title]) => title === domain)?.[0];
    wanted.push({
      domain,
      groupId,
      add: members.filter((t) => groupId === undefined || t.groupId !== groupId).map((t) => t.id),
    });
  }
  wanted.sort((a, b) => a.domain.localeCompare(b.domain));
  return { ungroup, groups: wanted };
}

export function duplicates(tabs) {
  const byUrl = new Map();
  for (const tab of tabs) {
    const url = urlOf(tab);
    if (!domainOf(url)) continue;
    if (!byUrl.has(url)) byUrl.set(url, []);
    byUrl.get(url).push(tab);
  }
  const copies = [...byUrl.values()].filter((same) => same.length > 1);
  const keeperFirst = (a, b) => b.pinned - a.pinned || b.active - a.active || (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0);
  return {
    all: new Set(copies.flat().map((t) => t.id)),
    extra: copies.flatMap((same) => [...same].sort(keeperFirst).slice(1).filter((t) => !t.pinned).map((t) => t.id)),
  };
}

export const looseTabs = (tabs, groups, made) =>
  [...new Set(tabs.map((t) => t.windowId))].flatMap((windowId) =>
    plan(tabs.filter((t) => t.windowId === windowId), groups.filter((g) => g.windowId === windowId), made)
      .groups.flatMap((group) => group.add));

export const loneTabs = (tabs, groups, made) =>
  groups
    .filter((group) => made[group.id] === group.title)
    .map((group) => tabs.filter((t) => t.groupId === group.id))
    .filter((members) => members.length === 1)
    .map(([tab]) => tab.id);

export function originalOrder(tabs, snapshot) {
  const rank = new Map();
  const used = new Set();
  const matchers = [
    (tab, saved) => tab.id === saved.id && urlOf(tab) === saved.url,
    (tab, saved) => urlOf(tab) === saved.url,
    (tab, saved) => tab.id === saved.id,
  ];
  for (const matches of matchers) {
    snapshot.forEach((saved, position) => {
      if (used.has(position)) return;
      const tab = tabs.find((t) => !rank.has(t.id) && matches(t, saved));
      if (!tab) return;
      rank.set(tab.id, position);
      used.add(position);
    });
  }
  const rankOf = (tab) => rank.get(tab.id) ?? snapshot.length;
  return [...tabs].sort((a, b) => rankOf(a) - rankOf(b));
}
