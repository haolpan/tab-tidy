import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, until } from './chrome.mjs';

const pages = [
  'docs.test/getting-started', 'docs.test/a-much-longer-page-title-that-has-to-wrap-onto-a-second-line-to-stay-readable-in-full',
  'docs.test/getting-started', 'shop.test/basket', 'shop.test/orders', 'flights.test/search', 'hotels.test/rome',
  'news.test/today', 'mail.test/inbox',
];
const folder = await mkdtemp(join(tmpdir(), 'tabs-by-site-look-'));
const browser = await launch();
try {
  for (const path of pages) await browser.tab(`http://${path}`);
  const page = await browser.page(`chrome-extension://${browser.id}/newtab.html?open`);
  await until(() => page.run(async (count) =>
    (await chrome.tabs.query({})).filter((t) => t.url.startsWith('http') && t.status === 'complete').length === count, pages.length), 'the pages');
  await page.run(async () => {
    await chrome.tabs.update((await chrome.tabs.getCurrent()).id, { pinned: true });
    const tabs = await chrome.tabs.query({});
    const id = await chrome.tabs.group({ tabIds: tabs.filter((t) => /flights|hotels/.test(t.url)).map((t) => t.id) });
    await chrome.tabGroups.update(id, { title: 'Trip to Rome', color: 'pink' });
    await chrome.storage.local.set(Object.fromEntries(['read.test/later', 'recipes.test/soup'].map((path, n) =>
      [`saved:http://${path}`, { url: `http://${path}`, title: path, at: n + 1 }])));
  });
  await page.click('#open li[data-url="http://news.test/today"] .act.close');
  await until(() => page.run(() => document.querySelector('#recent li[data-url]')), 'the closed page');
  for (const [name, options] of [['light', {}], ['dark', { scheme: 'dark' }], ['narrow', { width: 800 }]]) {
    await page.shot(join(folder, `${name}.png`), options);
    console.log(join(folder, `${name}.png`));
  }
  if (browser.errors.length) throw new Error(browser.errors.join('\n'));
} finally {
  await browser.close();
}
