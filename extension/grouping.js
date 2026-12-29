export const NO_GROUP = -1;

export function domainOf(url) {
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== 'http:' && protocol !== 'https:') return null;
    return hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

// Our groups are titled with a domain. Any other title means the user made it.
// shortcut: a hand-made group named like a domain is treated as ours; track group IDs if that bites.
const isOurs = (group) => /^(localhost|\[\S+\]|\S+\.\S+)$/.test(group.title ?? '');

// Decides what one window should look like. `tabs` and `groups` are Chrome's own objects.
export function plan(tabs, groups) {
  const ours = new Map(groups.filter(isOurs).map((g) => [g.id, g.title]));
  const byDomain = new Map();
  for (const tab of tabs) {
    if (tab.pinned || (tab.groupId !== NO_GROUP && !ours.has(tab.groupId))) continue;
    const domain = domainOf(tab.pendingUrl || tab.url);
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
      size: members.length,
      add: members.filter((t) => groupId === undefined || t.groupId !== groupId).map((t) => t.id),
    });
  }
  wanted.sort((a, b) => a.domain.localeCompare(b.domain));
  return { ungroup, groups: wanted };
}
