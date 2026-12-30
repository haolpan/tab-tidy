import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { addMenus } from '../extension/background/menu.js';
import { CHROME_PAGE_KEY } from '../extension/shared/newtab.js';

afterEach(() => { delete globalThis.chrome; });

test('each menu item does its own job', async () => {
  let click;
  const stored = {};
  const opened = [];
  const saved = [];
  const event = { addListener() {} };
  globalThis.chrome = {
    runtime: { onInstalled: event },
    contextMenus: { onClicked: { addListener(fn) { click = fn; } } },
    storage: { local: { async set(values) { Object.assign(stored, values); }, onChanged: event } },
    tabs: { async create({ url }) { opened.push(url); } },
  };
  addMenus(async (tab) => { saved.push(tab.id); });

  await click({ menuItemId: 'show', checked: false });
  assert.equal(stored[CHROME_PAGE_KEY], true);
  await click({ menuItemId: 'show', checked: true });
  assert.equal(stored[CHROME_PAGE_KEY], false);
  await click({ menuItemId: 'save' }, { id: 3 });
  await click({ menuItemId: 'open' });
  assert.deepEqual(saved, [3]);
  assert.deepEqual(opened, ['newtab.html?open']);
});
