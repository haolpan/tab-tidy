import { domainOf, maskSecrets, urlOf } from './tabs.js';

export const GROUPING_KEY = 'grouping';
export const NO_GROUP = -1;

const COLORS = ['blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange'];

export const colorOf = (domain) =>
  COLORS[[...domain].reduce((sum, char) => sum + char.charCodeAt(0), 0) % COLORS.length];

function recorded(group, made) {
  return Object.hasOwn(made, group.id) && made[group.id] === group.title;
}

export function ownedGroups(groups, made) {
  const record = made ?? {};
  let ours = groups.filter((group) => recorded(group, record));
  if (!ours.length) {
    const titles = new Set(Object.values(record));
    ours = groups.filter(({ title, color }) => title && color === colorOf(title) && titles.has(title));
  }
  return Object.fromEntries(ours.map((group) => [group.id, group.title]));
}

export function userGroups(groups, made) {
  const ours = ownedGroups(groups, made);
  return groups.filter((group) => !Object.hasOwn(ours, group.id));
}

export function plan(tabs, groups, made = {}) {
  const ours = new Map(groups.filter((g) => recorded(g, made)).map((g) => [g.id, g.title]));
  const free = tabs.filter((tab) =>
    !tab.pinned && (tab.groupId === NO_GROUP || ours.has(tab.groupId)) && domainOf(urlOf(tab)));
  const byDomain = Map.groupBy(free, (tab) => domainOf(urlOf(tab)));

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

export const looseTabs = (tabs, groups, made) =>
  [...new Set(tabs.map((t) => t.windowId))].flatMap((windowId) =>
    plan(tabs.filter((t) => t.windowId === windowId), groups.filter((g) => g.windowId === windowId), made)
      .groups.flatMap((group) => group.add));

export const loneTabs = (tabs, groups, made = {}) =>
  groups
    .filter((group) => recorded(group, made))
    .map((group) => tabs.filter((t) => t.groupId === group.id))
    .filter((members) => members.length === 1)
    .map(([tab]) => tab.id);

export function originalOrder(tabs, snapshot) {
  const before = snapshot ?? [];
  const rank = new Map();
  const used = new Set();
  const matchers = [
    (tab, saved) => tab.id === saved.id && maskSecrets(urlOf(tab)) === saved.url,
    (tab, saved) => maskSecrets(urlOf(tab)) === saved.url,
    (tab, saved) => tab.id === saved.id,
  ];
  for (const matches of matchers) {
    before.forEach((saved, position) => {
      if (used.has(position)) return;
      const tab = tabs.find((t) => !rank.has(t.id) && matches(t, saved));
      if (!tab) return;
      rank.set(tab.id, position);
      used.add(position);
    });
  }
  const rankOf = (tab) => rank.get(tab.id) ?? before.length;
  return [...tabs].sort((a, b) => rankOf(a) - rankOf(b));
}
