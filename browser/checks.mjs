import test from 'node:test';
import assert from 'node:assert/strict';
import { launch, sleep, until } from './chrome.mjs';

const at = (path) => `http://${path}`;
const row = (area, path) => `${area} li[data-url="${at(path)}"]`;

function scenario(name, paths, body) {
  test(name, { timeout: 90_000 }, async () => {
    const browser = await launch();
    try {
      for (const path of paths) await browser.tab(at(path));
      const page = await browser.page(`chrome-extension://${browser.id}/newtab.html?open`);
      await until(() => page.run(async (count) =>
        (await chrome.tabs.query({})).filter((t) => t.url.startsWith('http') && t.status === 'complete').length === count &&
        document.querySelectorAll('#open li[data-url]').length === count, paths.length), 'the tabs to be listed');
      await page.run(async () => chrome.tabs.update((await chrome.tabs.getCurrent()).id, { pinned: true }));
      await body(page, browser);
      assert.deepEqual(browser.errors, [], 'the page threw an error');
    } finally {
      await browser.close();
    }
  });
}

const paths = (page, area) => page.run((wanted) =>
  [...document.querySelectorAll(`${wanted} li[data-url]`)].filter((n) => !n.hidden).map((n) => n.dataset.url.slice(7)), area);

const shows = (page, area, expected) => until(
  async () => JSON.stringify(await paths(page, area)) === JSON.stringify(expected),
  `${area} to list ${expected.join(', ') || 'nothing'}`,
).catch(async (error) => {
  assert.deepEqual(await paths(page, area), expected, error.message);
});

const activeUrl = (page) => page.run(async () => (await chrome.tabs.query({ active: true }))[0].url);
const order = (page) => page.run(async () =>
  (await chrome.tabs.query({})).filter((t) => t.url.startsWith('http')).map((t) => t.url.slice(7)));

scenario('tabs are listed by site and the extra copy is marked', ['b.test/1', 'a.test/1', 'a.test/2', 'c.test/x', 'c.test/x'], async (page) => {
  assert.deepEqual(await page.run(() => [...document.querySelectorAll('#open h2')].map((n) => n.textContent)),
    ['a.test', 'c.test', 'Everything else']);
  assert.equal(await page.run(() => document.querySelectorAll('#open li.dupe').length), 1);
  assert.equal(await page.run(() => document.querySelector('#dedupe').textContent), 'Close 1 duplicate');
});

scenario('every closed tab reaches Recently closed, extra copies included', ['a.test/1', 'c.test/x', 'c.test/x'], async (page) => {
  await page.click('#open li.dupe .act.close');
  await shows(page, '#recent', ['c.test/x']);
  await page.click(`${row('#open', 'a.test/1')} .act.close`);
  await shows(page, '#recent', ['a.test/1', 'c.test/x']);
  await sleep(1100);
  await page.click('.undo');
  await shows(page, '#recent', ['c.test/x']);
});

scenario('closing a page that is also saved for later still reaches Recently closed', ['a.test/1', 'c.test/x', 'c.test/x'], async (page) => {
  await page.run((url) => chrome.storage.local.set({ [`saved:${url}`]: { url, title: 'Saved earlier', at: Date.now() - 60_000 } }), at('c.test/x'));
  await shows(page, '#saved', ['c.test/x']);
  await page.click('#open li.dupe .act.close');
  await shows(page, '#recent', ['c.test/x']);
});

scenario('the arrow reopens a closed tab and stays, the title goes to it', ['a.test/1', 'b.test/1'], async (page) => {
  await page.click(`${row('#open', 'a.test/1')} .act.close`);
  await page.click(`${row('#recent', 'a.test/1')} .act.back`);
  await shows(page, '#open', ['a.test/1', 'b.test/1']);
  await shows(page, '#recent', []);
  await until(async () => (await activeUrl(page)).includes('newtab.html'), 'Tabs by Site to stay in front');
  await page.click(`${row('#open', 'a.test/1')} .act.close`);
  await page.click(`${row('#recent', 'a.test/1')} .title`);
  await until(async () => (await activeUrl(page)) === at('a.test/1'), 'the reopened tab to be in front');
});

scenario('Close all can be undone, even after a double click', ['a.test/1', 'a.test/2'], async (page) => {
  await page.click('[data-focus="all:a.test"]', 2);
  await shows(page, '#open', []);
  await sleep(300);
  await page.click('.undo');
  await until(async () => (await order(page)).length === 2, 'both tabs to come back');
});

scenario('a page saved for later can be moved back', ['a.test/1', 'b.test/1'], async (page) => {
  await page.click(`${row('#open', 'a.test/1')} .act.save`);
  await shows(page, '#saved', ['a.test/1']);
  assert.deepEqual(await order(page), ['b.test/1']);
  await shows(page, '#recent', []);
  await page.click(`${row('#saved', 'a.test/1')} .act.back`);
  await shows(page, '#saved', []);
  await shows(page, '#open', ['a.test/1', 'b.test/1']);
});

scenario('a long saved list keeps Recently closed on screen', ['a.test/1', 'b.test/1'], async (page) => {
  await page.run(() => chrome.storage.local.set(Object.fromEntries(Array.from({ length: 14 }, (_, n) =>
    [`saved:http://later.test/${n}`, { url: `http://later.test/${n}`, title: `A saved article with a long headline, number ${n}, about something`, at: n + 1 }]))));
  await page.click(`${row('#open', 'a.test/1')} .act.close`);
  await shows(page, '#recent', ['a.test/1']);
  assert.equal((await paths(page, '#saved')).length, 5);
  assert.ok(await page.run(() => document.querySelector('#recent li').getBoundingClientRect().bottom <= innerHeight),
    'the newest closed tab is below the screen');
  await page.click('#more');
  await until(async () => (await paths(page, '#saved')).length === 14, 'all saved pages');
});

scenario('grouping sorts the tab bar and ungrouping restores it', ['b.test/1', 'a.test/1', 'b.test/2', 'a.test/2'], async (page) => {
  const before = await order(page);
  await page.click('#group');
  await until(async () => (await order(page)).join() === 'a.test/1,a.test/2,b.test/1,b.test/2', 'sites side by side');
  await until(() => page.run(() => !document.querySelector('#group').disabled && document.querySelector('#group').textContent === 'Ungroup tab bar'), 'the Ungroup button');
  await page.click('#group');
  await until(async () => (await order(page)).join() === before.join(), 'the old order');
});

scenario('a hand-made group keeps its name, colour and tabs, and has its own card', ['b.test/1', 'a.test/1', 'a.test/2', 'a.test/3', 'b.test/2'], async (page) => {
  const groupId = await page.run(async () => {
    const tabs = await chrome.tabs.query({});
    const id = await chrome.tabs.group({ tabIds: tabs.filter((t) => /a\.test\/1|b\.test\/1/.test(t.url)).map((t) => t.id) });
    await chrome.tabGroups.update(id, { title: 'a.test', color: 'grey' });
    return id;
  });
  const theirs = () => page.run(async (id) => {
    const { title, color } = await chrome.tabGroups.get(id);
    return [title, color, ...(await chrome.tabs.query({ groupId: id })).map((t) => t.url.slice(7))];
  }, groupId);
  const before = await theirs();
  const cards = () => page.run(() => [...document.querySelectorAll('#open article')].map((card) =>
    [card.querySelector('h2').textContent, ...[...card.querySelectorAll('li')].map((li) => li.dataset.url.slice(7))].join(' ')));
  const expected = ['a.test b.test/1 a.test/1', 'a.test a.test/2 a.test/3', 'Everything else b.test/2'];
  await until(async () => JSON.stringify(await cards()) === JSON.stringify(expected), 'a card for the hand-made group');
  for (const label of ['Ungroup tab bar', 'Group tab bar']) {
    await page.click('#group');
    await until(() => page.run((text) => !document.querySelector('#group').disabled && document.querySelector('#group').textContent === text, label), label);
    assert.deepEqual(await theirs(), before);
  }
  await page.click(`${row('#open', 'a.test/1')} .act.close`);
  await page.click('.undo');
  await until(async () => (await theirs()).includes('a.test/1'), 'Undo to put the tab back in its group');
});

const groupsNow = (page) => page.run(async () => {
  const tabs = await chrome.tabs.query({});
  return (await chrome.tabGroups.query({})).map((group) => [group.title, group.color, group.collapsed,
    ...tabs.filter((t) => t.groupId === group.id).map((t) => `${t.index} ${t.url.slice(7)}`)]);
});

scenario('Undo rebuilds a group that lost all its tabs', ['b.test/1', 'a.test/1', 'c.test/1', 'a.test/2'], async (page) => {
  await page.run(async () => {
    const tabs = await chrome.tabs.query({});
    const id = await chrome.tabs.group({ tabIds: tabs.filter((t) => /(a|c)\.test\/1/.test(t.url)).map((t) => t.id) });
    await chrome.tabGroups.update(id, { title: 'Trip', color: 'pink', collapsed: true });
  });
  const before = await groupsNow(page);
  await page.click('[data-focus^="all:group:"]');
  await until(async () => (await groupsNow(page)).length === 0, 'the group to close');
  await page.click('.undo');
  await until(async () => JSON.stringify(await groupsNow(page)) === JSON.stringify(before), `the group back as ${JSON.stringify(before)}`);
});

scenario('Undo rebuilds a site group that was dissolved when one tab was left', ['a.test/1', 'a.test/2', 'b.test/1'], async (page) => {
  await page.click('#group');
  await until(() => page.run(() => !document.querySelector('#group').disabled && document.querySelector('#group').textContent === 'Ungroup tab bar'), 'the site group');
  const before = await groupsNow(page);
  await page.click(`${row('#open', 'a.test/1')} .act.close`);
  await until(async () => (await groupsNow(page)).length === 0, 'the last tab to be released');
  await page.click('.undo');
  await until(async () => JSON.stringify(await groupsNow(page)) === JSON.stringify(before), `the group back as ${JSON.stringify(before)}`);
});

scenario('search outlines the row that Enter opens', ['a.test/1', 'b.test/1'], async (page) => {
  await page.click('#search');
  await page.run(() => {
    const search = document.querySelector('#search');
    search.value = 'b.test';
    search.dispatchEvent(new Event('input'));
  });
  assert.equal(await page.run(() => document.querySelector('li.next').dataset.url), at('b.test/1'));
  await page.press('Enter', 13);
  await until(async () => (await activeUrl(page)) === at('b.test/1'), 'that tab to be in front');
});

scenario('with no web tabs a new tab shows the Chrome page, and Back returns', [], async (_, browser) => {
  const page = await browser.page(`chrome-extension://${browser.id}/newtab.html`);
  await until(() => page.run(() => location.href.startsWith('chrome://new-tab-page')), 'the Chrome New Tab page');
  await page.run(() => history.back());
  await until(() => page.run(() => location.protocol === 'chrome-extension:'), 'Tabs by Site again');
  await sleep(500);
  assert.ok(await page.run(() => location.protocol === 'chrome-extension:'), 'bounced away again');
});

scenario('only a real change redraws, and a long list animates just the rows near the screen', Array.from({ length: 40 }, (_, n) => `a.test/${n}`), async (page) => {
  const attached = () => page.run(() => window.marked.isConnected);
  await sleep(500);
  await page.run(() => { window.marked = document.querySelector('#open li'); });
  await page.run(() => chrome.storage.local.set({ unrelated: Date.now() }));
  await sleep(500);
  assert.ok(await attached(), 'redrawn although nothing shown had changed');
  await page.run(async () => {
    const real = document.startViewTransition.bind(document);
    document.startViewTransition = (change) => {
      const transition = real(change);
      transition.ready.then(() => { window.muted = document.querySelectorAll('li[style*="view-transition-name: none"]').length; });
      transition.finished.then(() => { window.finished = true; });
      return transition;
    };
  });
  await page.click('#open li .act.close');
  await until(() => page.run(() => window.finished), 'the animation to end');
  assert.ok(await page.run(() => window.muted > 0), 'rows far below the screen were still animated');
  assert.equal(await page.run(() => [...document.querySelectorAll('#open li')].filter((n) => ['', 'none'].includes(n.style.viewTransitionName)).length), 0,
    'a row lost its animation name');
  assert.ok(!await attached(), 'a closed tab did not redraw the list');
});
