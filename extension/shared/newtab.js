import { domainOf, urlOf } from './tabs.js';

export const CHROME_PAGE_KEY = 'chromeEveryTab';
export const CHROME_PAGE = 'chrome://new-tab-page/';

export const wantsChromePage = (chosen, tabs) =>
  Boolean(chosen) || !tabs.some((tab) => !tab.pinned && domainOf(urlOf(tab)));
