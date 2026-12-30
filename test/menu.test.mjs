import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { addMenus } from '../extension/background/menu.js';
import { CHROME_PAGE_KEY } from '../extension/shared/newtab.js';

afterEach(() => { delete globalThis.chrome; });

test('each menu item does its own job', async () => {
  let click;
  let install;
  const titles = {};
  const stored = {};
  const opened = [];
  const saved = [];
  const event = { addListener() {} };
  globalThis.chrome = {
    runtime: {
      onInstalled: { addListener(fn) { install = fn; } },
      getManifest: () => ({ name: 'Tabs by Site' }),
    },
    contextMenus: {
      onClicked: { addListener(fn) { click = fn; } },
      async removeAll() {},
      create({ id, title }) { titles[id] = title; },
    },
    storage: { local: { async get() { return stored; }, async set(values) { Object.assign(stored, values); }, onChanged: event } },
    tabs: { async create({ url }) { opened.push(url); } },
  };
  addMenus(async (tab) => { saved.push(tab.id); });

  await install();
  assert.equal(titles.show, 'Show Tabs by Site on new tabs');
  assert.equal(titles.open, 'Open Tabs by Site');
  await click({ menuItemId: 'show', checked: false });
  assert.equal(stored[CHROME_PAGE_KEY], true);
  await click({ menuItemId: 'show', checked: true });
  assert.equal(stored[CHROME_PAGE_KEY], false);
  await click({ menuItemId: 'save' }, { id: 3 });
  await click({ menuItemId: 'open' });
  assert.deepEqual(saved, [3]);
  assert.deepEqual(opened, ['newtab.html?open']);
});
