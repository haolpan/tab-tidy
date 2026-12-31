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

scenario('tabs are listed by site and the duplicate is marked', ['b.test/1', 'a.test/1', 'a.test/2', 'c.test/x', 'c.test/x'], async (page) => {
  assert.deepEqual(await page.run(() => [...document.querySelectorAll('#open h2')].map((n) => n.textContent)),
    ['a.test', 'c.test', 'Everything else']);
  assert.equal(await page.run(() => document.querySelectorAll('#open li.dupe').length), 1);
  assert.equal(await page.run(() => document.querySelector('#dedupe').textContent), 'Close 1 duplicate');
  assert.deepEqual(await page.run(() => [...document.querySelectorAll('#open article')]
    .map((card) => card.querySelector('header img') !== null)), [true, true, false]);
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

scenario('Undo of one tab keeps its group collapsed', ['a.test/1', 'a.test/2', 'a.test/3'], async (page) => {
  await page.run(async () => {
    const tabs = await chrome.tabs.query({});
    const id = await chrome.tabs.group({ tabIds: tabs.filter((t) => t.url.startsWith('http')).map((t) => t.id) });
    await chrome.tabGroups.update(id, { title: 'Trip', color: 'pink', collapsed: true });
  });
  const before = await groupsNow(page);
  await page.click(`${row('#open', 'a.test/2')} .act.close`);
  await until(async () => (await order(page)).length === 2, 'the tab to close');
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

const grouped = async (page) => {
  await page.click('#group');
  await until(() => page.run(() => !document.querySelector('#group').disabled && document.querySelector('#group').textContent === 'Ungroup tab bar'), 'the site groups');
};

const groupTitles = (page) => page.run(async () => (await chrome.tabGroups.query({})).map((group) => group.title).sort());
const status = (page) => page.run(() => document.querySelector('#status').textContent);
const focused = (page) => page.run(() => document.activeElement.id || document.activeElement.tagName);
const focus = (page, selector) => page.run((wanted) => document.querySelector(wanted).focus({ focusVisible: true }), selector);

const navigate = (page, from, to) => page.run(async (before, after) => {
  const tab = (await chrome.tabs.query({})).find((t) => t.url === before);
  await chrome.tabs.update(tab.id, { url: after });
  while ((await chrome.tabs.get(tab.id)).url !== after && (await chrome.tabs.get(tab.id)).pendingUrl !== after) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}, at(from), at(to));

scenario('Undo puts a closed tab back in its place with its history, and off Recently closed', ['a.test/1', 'b.test/1', 'c.test/1'], async (page) => {
  await navigate(page, 'b.test/1', 'b.test/2');
  await until(() => page.run(() => document.querySelector('#open li[data-url="http://b.test/2"]')), 'the second page');
  await page.click(`${row('#open', 'b.test/2')} .act.close`);
  await page.click('.undo');
  await until(async () => (await order(page)).join() === 'a.test/1,b.test/2,c.test/1', 'the tab back in the middle');
  await shows(page, '#recent', []);
  assert.match(await activeUrl(page), /newtab\.html/);
  await page.run(async () => chrome.tabs.goBack((await chrome.tabs.query({})).find((t) => t.url.endsWith('b.test/2')).id));
  await until(async () => (await order(page))[1] === 'b.test/1', 'Back to work');
});

scenario('Undo of Close all puts loose tabs back where they were', ['a.test/1', 'b.test/1', 'a.test/2', 'c.test/1'], async (page) => {
  const before = await order(page);
  await page.click('[data-focus="all:a.test"]');
  await until(async () => (await order(page)).length === 2, 'both tabs to close');
  await page.click('.undo');
  await until(async () => (await order(page)).join() === before.join(), 'the old order');
});

scenario('Ungroup leaves a look-alike of a site group alone', ['a.test/1', 'a.test/2', 'x.test/1', 'y.test/1'], async (page) => {
  await grouped(page);
  await page.run(async () => {
    const [site] = await chrome.tabGroups.query({});
    const [first, second] = (await chrome.tabs.query({})).filter((t) => /x\.test|y\.test/.test(t.url)).map((t) => t.id);
    const { id: windowId } = await chrome.windows.create({ tabId: first, focused: false });
    await chrome.tabs.move(second, { windowId, index: -1 });
    const id = await chrome.tabs.group({ tabIds: [first, second], createProperties: { windowId } });
    await chrome.tabGroups.update(id, { title: site.title, color: site.color });
  });
  await until(() => page.run(() => document.querySelectorAll('#open article').length === 2), 'a card for each group');
  await page.click('#group');
  await until(async () => (await groupTitles(page)).length === 1, 'only the site group to go');
  await sleep(300);
  assert.equal(await page.run(async () => (await chrome.tabs.query({})).filter((t) => t.groupId !== -1 && /x\.test|y\.test/.test(t.url)).length), 2);
});

scenario('a site group rebuilt by Undo can still be ungrouped', ['a.test/1', 'a.test/2', 'b.test/1', 'b.test/2'], async (page) => {
  await grouped(page);
  await page.click(`${row('#open', 'a.test/1')} .act.close`);
  await until(async () => (await groupTitles(page)).join() === 'b.test', 'the last a.test tab to be released');
  await page.click('.undo');
  await until(async () => (await groupTitles(page)).join() === 'a.test,b.test', 'the group back');
  await until(() => page.run(() => document.querySelectorAll('#open article').length === 2 &&
    !document.querySelector('[data-focus^="all:group:"]')), 'both to be site cards');
  await page.click('#group');
  await until(async () => (await groupTitles(page)).length === 0, 'no groups left');
});

scenario('Undo after Ungroup does not bring a site group back', ['a.test/1', 'a.test/2', 'a.test/3', 'b.test/1'], async (page, browser) => {
  await grouped(page);
  await page.click(`${row('#open', 'a.test/1')} .act.close`);
  await until(async () => (await order(page)).length === 3, 'the tab to close');
  const other = await browser.page(`chrome-extension://${browser.id}/newtab.html?open`);
  await other.click('#group');
  await until(async () => (await groupTitles(other)).length === 0, 'Ungroup');
  await page.click('.undo');
  await until(async () => (await order(page)).length === 4, 'the tab to come back');
  await sleep(500);
  assert.deepEqual(await groupTitles(page), []);
});

const trip = (page) => page.run(async () => {
  const tabs = await chrome.tabs.query({});
  const id = await chrome.tabs.group({ tabIds: tabs.filter((t) => t.url.startsWith('http')).map((t) => t.id) });
  await chrome.tabGroups.update(id, { title: 'Trip', color: 'pink' });
});

scenario('Undo leaves a tab that has since moved to another window where it is', ['a.test/1', 'a.test/2', 'a.test/3'], async (page) => {
  await trip(page);
  await page.click(`${row('#open', 'a.test/1')} .act.close`);
  await page.run(async () => {
    const moved = (await chrome.tabs.query({})).find((t) => t.url.endsWith('a.test/3'));
    await chrome.tabs.ungroup(moved.id);
    await chrome.windows.create({ tabId: moved.id, focused: false });
  });
  await page.click('.undo');
  const members = () => page.run(async () => {
    const [group] = await chrome.tabGroups.query({});
    return (await chrome.tabs.query({ groupId: group.id })).map((t) => t.url.slice(7)).join();
  });
  await until(async () => (await members()) === 'a.test/1,a.test/2', 'only the closed tab back in the group');
  await sleep(500);
  assert.equal(await page.run(async () => new Set((await chrome.tabs.query({})).map((t) => t.windowId)).size), 2);
});

scenario('Undo does not regroup tabs that were since ungrouped by hand', ['a.test/1', 'a.test/2', 'a.test/3'], async (page) => {
  await trip(page);
  await page.click(`${row('#open', 'a.test/1')} .act.close`);
  await until(async () => (await order(page)).length === 2, 'the tab to close');
  await page.run(async () => chrome.tabs.ungroup((await chrome.tabs.query({})).filter((t) => t.groupId !== -1).map((t) => t.id)));
  await page.click('.undo');
  await until(async () => (await order(page)).length === 3, 'the tab to come back');
  await sleep(500);
  assert.deepEqual(await groupTitles(page), []);
});

scenario('a tab stuck loading can be saved on the second try, under its own address', ['a.test/start', 'b.test/1'], async (page) => {
  await navigate(page, 'a.test/start', 'a.test/hang');
  await page.click(`${row('#open', 'a.test/start')} .act.save`);
  await until(async () => (await status(page)).includes('tabs changed'), 'the first try to fail');
  await page.click(`${row('#open', 'a.test/hang')} .act.save`);
  await shows(page, '#saved', ['a.test/hang']);
  assert.equal(await page.run(() => document.querySelector('#saved a').textContent), at('a.test/hang'));
});

scenario('Undo of Move back closes a tab that was redirected', ['b.test/1'], async (page) => {
  await page.run((url) => chrome.storage.local.set({ [`saved:${url}`]: { url, title: 'Moved', at: 1 } }), at('a.test/moved'));
  await page.click(`${row('#saved', 'a.test/moved')} .act.back`);
  await until(async () => (await order(page)).includes('a.test/landed'), 'the redirect');
  await page.click('.undo');
  await until(async () => (await order(page)).join() === 'b.test/1', 'the tab to close');
  await shows(page, '#saved', ['a.test/moved']);
});

scenario('keyboard focus stays on the page after Close duplicates and Undo', ['a.test/1', 'a.test/1', 'b.test/1'], async (page) => {
  await page.click('#search');
  await focus(page, '#dedupe');
  await page.press('Enter', 13);
  await until(async () => (await focused(page)) === 'search', 'focus on search after Close duplicates');
  await focus(page, '.undo');
  await page.press('Enter', 13);
  await until(async () => (await order(page)).length === 3, 'the copy to come back');
  assert.equal(await focused(page), 'search');
});

scenario('holding Enter on Close closes one tab', ['a.test/1', 'a.test/2', 'a.test/3', 'a.test/4'], async (page) => {
  await page.click('#search');
  await focus(page, `${row('#open', 'a.test/1')} .act.close`);
  await page.press('Enter', 13, { repeats: 8 });
  await sleep(500);
  assert.equal((await order(page)).length, 3);
  const blocked = await page.run(() => ['Tab', 'ArrowDown', 'PageDown'].filter((key) => {
    const event = new KeyboardEvent('keydown', { key, repeat: true, bubbles: true, cancelable: true });
    document.querySelector('#open .act').dispatchEvent(event);
    return event.defaultPrevented;
  }));
  assert.deepEqual(blocked, [], 'held navigation keys must keep working');
});

scenario('reloading after the last web tab closed stays on Tabs by Site', ['a.test/1'], async (_, browser) => {
  const page = await browser.page(`chrome-extension://${browser.id}/newtab.html`);
  await page.click(`${row('#open', 'a.test/1')} .act.close`);
  await shows(page, '#recent', ['a.test/1']);
  await page.run(() => setTimeout(() => location.reload()));
  await sleep(1000);
  assert.equal(await page.run(() => location.protocol), 'chrome-extension:');
});

scenario('right-to-left titles are laid out right to left', ['a.test/1'], async (page) => {
  await page.run((url) => chrome.storage.local.set({ [`saved:${url}`]: { url, title: 'שלום עולם!', at: 1 } }), at('r.test/1'));
  await shows(page, '#saved', ['r.test/1']);
  assert.ok(await page.run(() => document.querySelector('#saved a').matches(':dir(rtl)')));
});

scenario('look-alike site names keep the animation', ['a.b.test/1', 'a.b.test/2', 'a_b.test/1', 'a_b.test/2'], async (page) => {
  await page.run(() => {
    const real = document.startViewTransition.bind(document);
    document.startViewTransition = (change) => {
      const transition = real(change);
      transition.ready.then(() => { window.animated = 'yes'; }, (error) => { window.animated = error.message; });
      return transition;
    };
  });
  await page.click('#open li .act.close');
  await until(() => page.run(() => window.animated), 'the animation');
  assert.equal(await page.run(() => window.animated), 'yes');
});

scenario('Save all counts the pages it saved, not the tabs', ['a.test/1', 'a.test/1', 'b.test/1'], async (page) => {
  await page.click('[data-focus="saveall:a.test"]');
  await until(async () => (await status(page)).startsWith('Saved 1 page from a.test'), 'the count');
});

scenario('moving a tab in the tab bar updates the list', ['a.test/1', 'a.test/2'], async (page) => {
  await sleep(500);
  await page.run(async () => chrome.tabs.move((await chrome.tabs.query({})).find((t) => t.url.endsWith('a.test/2')).id, { index: 1 }));
  await shows(page, '#open', ['a.test/2', 'a.test/1']);
});

const watchMotion = (page) => page.run(() => {
  const real = document.startViewTransition.bind(document);
  window.moves = 0;
  window.presses = 0;
  document.startViewTransition = (change) => {
    const transition = real(change);
    window.moves += 1;
    window.moving = true;
    transition.finished.then(() => { window.moving = false; });
    return transition;
  };
  addEventListener('click', (event) => { if (event.target.closest('button')) window.presses += 1; }, true);
});
const midway = async (page, move) => {
  await until(() => page.run((wanted) => window.moves === wanted, move), 'the animation to start');
  await sleep(250);
  assert.ok(await page.run(() => window.moving), 'the animation had already ended');
};
const presses = (page) => page.run(() => window.presses);

scenario('a press during the animation counts once, and a quick second press does not', ['a.test/1', 'a.test/2', 'a.test/3', 'a.test/4'], async (page) => {
  await watchMotion(page);
  const close = await page.locate(`${row('#open', 'a.test/1')} .act.close`);
  await page.tap(close);
  await until(() => page.run(() => window.moves === 1), 'the animation to start');
  await page.tap(close, 2);
  await sleep(900);
  assert.equal((await order(page)).length, 3, 'a double click closed two tabs');
  await page.tap(close);
  await midway(page, 2);
  await page.tap(close);
  await until(async () => (await order(page)).length === 1, 'the second press to close a tab');
  await sleep(900);
  assert.equal((await order(page)).length, 1);
  assert.equal(await presses(page), 3);
});

scenario('a mouse Undo during the animation restores the tab and leaves focus alone', ['a.test/1', 'a.test/2', 'a.test/3'], async (page) => {
  await watchMotion(page);
  await page.click(`${row('#open', 'a.test/1')} .act.close`);
  await midway(page, 1);
  await page.tap(await page.run(() => {
    const box = document.querySelector('.undo').getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }));
  await until(async () => (await order(page)).length === 3, 'the tab to come back');
  assert.notEqual(await focused(page), 'search');
  assert.equal(await presses(page), 2);
});

scenario('a press during the animation can reach the search box', ['a.test/1', 'a.test/2', 'a.test/3'], async (page) => {
  await watchMotion(page);
  const search = await page.locate('#search');
  await page.click(`${row('#open', 'a.test/1')} .act.close`);
  await midway(page, 1);
  await page.tap(search);
  assert.equal(await focused(page), 'search');
});

scenario('cutting the animation of a long list short gives every row its name back', Array.from({ length: 40 }, (_, n) => `a.test/${n}`), async (page) => {
  await watchMotion(page);
  const close = await page.locate('#open li .act.close');
  await page.tap(close);
  await midway(page, 1);
  await page.tap(close);
  await until(async () => (await order(page)).length === 38, 'both presses to count');
  await until(() => page.run(() => window.moves === 2 && !window.moving), 'the last animation to end');
  await sleep(300);
  assert.equal(await page.run(() => document.querySelectorAll('#open li[style*="view-transition-name: none"]').length), 0);
});

scenario('Ctrl+Z and Command+Z undo, except while typing a search', ['a.test/1', 'a.test/2'], async (page) => {
  const undoKey = (modifiers) => page.press('z', 90, { modifiers });
  for (const modifiers of [2, 4]) {
    await page.click(`${row('#open', 'a.test/1')} .act.close`);
    await shows(page, '#open', ['a.test/2']);
    assert.equal(await page.run(() => document.querySelector('.undo').ariaKeyShortcuts), 'Control+Z Meta+Z');
    await page.click('#search');
    await undoKey(modifiers);
    await page.run(() => document.activeElement.blur());
    await undoKey(modifiers | 8);
    await sleep(500);
    assert.equal((await order(page)).length, 1);
    await undoKey(modifiers);
    await until(async () => (await order(page)).length === 2, 'the tab to come back');
  }
});

scenario('a long group name stops at two lines and shows in full on hover', ['a.test/1'], async (page) => {
  const name = 'A very long name for a group '.repeat(12).trim();
  await page.run(async (title) => {
    const tab = (await chrome.tabs.query({})).find((t) => t.url.startsWith('http'));
    await chrome.tabGroups.update(await chrome.tabs.group({ tabIds: [tab.id] }), { title });
  }, name);
  await until(() => page.run((title) => document.querySelector('#open h2')?.textContent === title, name), 'the group card');
  const [lines, clipped, title] = await page.run(() => {
    const heading = document.querySelector('#open h2');
    return [Math.round(heading.clientHeight / parseFloat(getComputedStyle(heading).lineHeight)),
      heading.scrollHeight > heading.clientHeight, heading.title];
  });
  assert.deepEqual([lines, clipped, title], [2, true, name]);
});

scenario('closing everything celebrates once, not again on later redraws', ['a.test/1', 'a.test/2'], async (page) => {
  await page.click('#open .all .danger');
  await until(() => page.run(() => document.querySelector('#open .tidy')), 'the celebration');
  await page.run(() => { document.querySelector('#open .tidy').dataset.seen = 'yes'; });
  await page.run((url) => chrome.storage.local.set({ [`saved:${url}`]: { url, title: 'Saved', at: 1 } }), at('b.test/1'));
  await shows(page, '#saved', ['b.test/1']);
  assert.equal(await page.run(() => document.querySelector('#open .tidy').dataset.seen), 'yes');
});
