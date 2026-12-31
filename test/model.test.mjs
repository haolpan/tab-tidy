import test from 'node:test';
import assert from 'node:assert/strict';
import { wantsChromePage } from '../extension/shared/newtab.js';
import { addressHints, matches } from '../extension/shared/tabs.js';
import { dashboard } from '../extension/newtab/model.js';

const tab = (id, url, extra) => ({ id, url, windowId: 1, groupId: -1, active: false, pinned: false, ...extra });

test('the dashboard orders sites independently of tab bar grouping and hides pinned and internal tabs', () => {
  const tabs = [
    tab(1, 'https://z.com/'), tab(2, 'https://a.com/'), tab(3, 'https://www.z.com/'),
    tab(4, 'chrome://settings/'), tab(5, 'https://a.com/', { pinned: true }),
  ];
  const model = dashboard(tabs, [], {});
  assert.deepEqual(model.sites.map(([name, rows]) => [name, rows.map((t) => t.id)]), [
    ['a.com', [2]], ['z.com', [1, 3]],
  ]);
  assert.equal(model.grouped, false);
  assert.deepEqual(model.extraTabs, [tabs[1]]);
});

test('group controls reflect pending restoration and loose tabs in the same window', () => {
  const tabs = [
    tab(1, 'https://a.com/', { groupId: 7 }), tab(2, 'https://a.com/x', { groupId: 7 }),
    tab(3, 'https://a.com/y'), tab(4, 'https://a.com/z', { windowId: 2 }),
  ];
  const groups = [{ id: 7, title: 'a.com', windowId: 1 }];
  const state = { grouping: { made: { 7: 'a.com' } } };
  assert.equal(dashboard(tabs, groups, state).loose, 1);
  assert.equal(dashboard(tabs, [], state).grouped, false);
  const retry = dashboard(tabs, [], { grouping: { restoring: true } });
  assert.equal(retry.grouped, true);
  assert.equal(retry.loose, 0);
});

test('saved rows accept older entries, sort newest first and ignore malformed or non-web URLs', () => {
  const stored = {
    'saved:https://a.com/': { title: 'A', url: 'https://a.com/', done: true, at: 1 },
    'saved:https://b.com/': { title: 'B', url: 'https://b.com/', at: 2 },
    'saved:chrome://settings/': { url: 'chrome://settings/' },
    'saved:other': { url: 'https://a.com/' },
    'saved:bad': null,
  };
  assert.deepEqual(dashboard([], [], stored).saved.map(([, item]) => item.title), ['B', 'A']);
});

test('recently closed leaves out just-saved, repeated, internal and since reopened pages', () => {
  const tab = (url, sessionId) => ({ url, sessionId, title: url });
  const session = (url, sessionId) => ({ lastModified: 100, tab: tab(url, sessionId) });
  const sessions = [
    session('https://reopened.com/', '1'),
    session('https://kept.com/', '2'),
    session('https://saved-before.com/', '7'),
    session('chrome://settings/', '3'),
    session('https://copy.com/', '4'),
    { lastModified: 100, window: { tabs: [tab('https://copy.com/', '5'), tab('https://window.com/', '6')] } },
  ];
  const stored = { 'saved:https://kept.com/': { url: 'https://kept.com/', title: 'Kept', at: 99_500 },
    'saved:https://saved-before.com/': { url: 'https://saved-before.com/', title: 'Older', at: 1 } };
  const open = [
    { id: 1, windowId: 1, url: 'https://reopened.com/', lastAccessed: 101_000 },
    { id: 2, windowId: 1, url: 'https://copy.com/', lastAccessed: 100_900 },
  ];
  assert.deepEqual(dashboard(open, [], stored, sessions).closed.map((t) => t.sessionId), ['7', '4', '6']);
});

test('recently closed shows the newest 10', () => {
  const sessions = Array.from({ length: 12 }, (_, n) => ({ tab: { url: `https://gone.com/${n}`, sessionId: `${n}` } }));
  assert.deepEqual(dashboard([], [], {}, sessions).closed.map((t) => t.sessionId), ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);
});

test('address hints leave secrets out', () => {
  const tab = (id, url) => ({ id, windowId: 1, url, title: 'Same' });
  const { hints } = dashboard([tab(1, 'https://a.com/x?token=abc'), tab(2, 'https://a.com/y?sig=def')], [], {});
  assert.doesNotMatch([...hints.values()].join(' '), /abc|def/);
});

test('search needs every word, in any order and case', () => {
  const text = 'Pull requests https://github.com/pulls';
  assert.ok(matches(text, ''));
  assert.ok(matches(text, 'GitHub pull'));
  assert.ok(!matches(text, 'github issues'));
});

test('Chrome\'s new tab page shows when chosen, or when there are no web tabs to list', () => {
  const web = { url: 'https://a.com/', pinned: false };
  assert.equal(wantsChromePage(false, [web]), false);
  assert.equal(wantsChromePage(true, [web]), true);
  assert.equal(wantsChromePage(false, [{ url: 'chrome://settings/' }, { ...web, pinned: true }]), true);
});

test('copies of one page sit together, and look-alike titles show where the addresses differ', () => {
  const tab = (id, url, title = 'Board') => ({ id, url, title, windowId: 1, pinned: false });
  const tabs = [
    tab(1, 'https://a.com/boards/7?view=mine'),
    tab(2, 'https://a.com/other', 'Other'),
    tab(3, 'https://a.com/boards/7'),
    tab(4, 'https://a.com/boards/7?view=mine'),
  ];
  const { sites, hints } = dashboard(tabs, [], {});
  assert.deepEqual(sites[0][1].map((t) => t.id), [1, 4, 2, 3]);
  assert.deepEqual([...hints].sort(([a], [b]) => a - b), [[1, '7?view=mine'], [3, '7'], [4, '7?view=mine']]);
});

test('an address hint does not repeat the site name', () => {
  const tabs = [1, 2].map((id) => ({ id, url: `https://b.com/${id}`, title: 'Page' }));
  assert.deepEqual([...addressHints(tabs).values()], ['1', '2']);
});

test('a long shared address still shows where two hints differ, with or without www', () => {
  const slug = 'a-very-long-shared-page-name-that-goes-on-';
  const tabs = [`https://www.a.com/${slug}part-1`, `https://a.com/${slug}part-2`]
    .map((url, id) => ({ id, url, title: 'Page' }));
  const [one, two] = addressHints(tabs).values();
  assert.ok(one.startsWith('…') && one.endsWith('part-1') && one.length < 30, one);
  assert.ok(two.endsWith('part-2'), two);
});

test('the page is redrawn only when something it shows has changed', () => {
  const show = (extra, stored = {}) => dashboard([tab(1, 'https://a.com/', { title: 'A', ...extra })], [], stored).content;
  assert.equal(show({ status: 'loading' }, { unrelated: 1 }), show({ status: 'complete' }, { unrelated: 2 }));
  for (const change of [{ title: 'B' }, { favIconUrl: 'https://a.com/i.png' }, { url: 'https://a.com/x' }, { windowId: 2 }, { lastAccessed: 1 }]) {
    assert.notEqual(show(change), show({}), JSON.stringify(change));
  }
});

test('a damaged grouping record still draws the tabs', () => {
  const model = dashboard([tab(1, 'https://a.com/')], [{ id: 7, title: 'Work' }], { grouping: { made: null, snapshot: null } });
  assert.equal(model.sites.length, 1);
});
