export const urlOf = (tab) => tab.pendingUrl || tab.url;

export const maskSecrets = (url) =>
  url.replace(/([?&#](?:access_token|id_token|refresh_token|token|signature|sig)=)[^&#]*/gi, '$1…');

export function domainOf(url) {
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== 'http:' && protocol !== 'https:') return null;
    return hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

export const shortTitle = (title) => {
  const letters = [...title];
  return letters.length > 40 ? `${letters.slice(0, 39).join('').trimEnd()}…` : title;
};

export const idleDays = (tab, now = Date.now()) =>
  !tab.active && tab.lastAccessed ? Math.max(0, Math.floor((now - tab.lastAccessed) / 86_400_000)) : 0;

export function matches(text, query) {
  const haystack = text.toLowerCase();
  return query.toLowerCase().split(/\s+/).every((word) => haystack.includes(word));
}

const webTabs = (tabs) => tabs.filter((tab) => domainOf(urlOf(tab)));

export function addressHints(tabs) {
  const hints = new Map();
  for (const same of Map.groupBy(webTabs(tabs), (tab) => `${domainOf(urlOf(tab))} ${tab.title}`).values()) {
    const urls = same.map((tab) => maskSecrets(urlOf(tab)).replace('//www.', '//'));
    const [first] = urls;
    let shared = 0;
    while (shared < first.length && urls.every((url) => url[shared] === first[shared])) shared += 1;
    if (urls.every((url) => url.length === shared)) continue;
    const prefix = first.slice(0, shared);
    const mark = Math.max(...['/', '?', '&', '#'].map((each) => prefix.lastIndexOf(each, shared - 2))) + 1;
    const path = new URL(first).origin.length + 1;
    const start = shared >= path ? Math.max(mark, path) : mark;
    const near = shared - 20;
    same.forEach((tab, index) => hints.set(tab.id, near > start ? `…${urls[index].slice(near)}` : urls[index].slice(start)));
  }
  return hints;
}

export function duplicates(tabs, userGroupIds = new Set()) {
  const held = (tab) => tab.pinned || userGroupIds.has(tab.groupId);
  const copies = [...Map.groupBy(webTabs(tabs), urlOf).values()].filter((same) => same.length > 1);
  const keeperFirst = (a, b) =>
    held(b) - held(a) || b.active - a.active || (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0);
  return {
    all: new Set(copies.flat().map((t) => t.id)),
    extra: copies.flatMap((same) => [...same].sort(keeperFirst).slice(1).filter((t) => !held(t)).map((t) => t.id)),
  };
}
