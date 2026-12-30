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

export const idleDays = (tab, now = Date.now()) =>
  !tab.active && tab.lastAccessed ? Math.max(0, Math.floor((now - tab.lastAccessed) / 86_400_000)) : 0;

export function matches(text, query) {
  const haystack = text.toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => haystack.includes(word));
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
  const keeperFirst = (a, b) =>
    b.pinned - a.pinned || b.active - a.active || (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0);
  return {
    all: new Set(copies.flat().map((t) => t.id)),
    extra: copies.flatMap((same) => [...same].sort(keeperFirst).slice(1).filter((t) => !t.pinned).map((t) => t.id)),
  };
}
