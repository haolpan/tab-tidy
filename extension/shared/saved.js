import { urlOf } from './tabs.js';

export const SAVED_PREFIX = 'saved:';

export function savedEntry(tab, at) {
  const url = urlOf(tab);
  return [SAVED_PREFIX + url, { title: tab.title || url, url, at }];
}
