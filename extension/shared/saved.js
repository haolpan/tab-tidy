export const SAVED_PREFIX = 'saved:';

export const pageUrl = (tab) => tab.url || tab.pendingUrl;

export function savedEntry(tab, at) {
  const url = pageUrl(tab);
  return [SAVED_PREFIX + url, { title: tab.title || url, url, at }];
}
