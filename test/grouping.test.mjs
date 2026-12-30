import test from 'node:test';
import assert from 'node:assert/strict';
import { colorOf, isOurs, loneTabs, looseTabs, originalOrder, plan, NO_GROUP } from '../extension/shared/grouping.js';
import { domainOf, duplicates } from '../extension/shared/tabs.js';

const tab = (id, url, extra) => ({ id, url, groupId: NO_GROUP, pinned: false, active: false, ...extra });

test('domainOf keeps only web pages and drops www', () => {
  assert.equal(domainOf('https://www.github.com/a'), 'github.com');
  assert.equal(domainOf('http://localhost:3000'), 'localhost');
  assert.equal(domainOf('chrome://extensions'), null);
  assert.equal(domainOf(''), null);
});

test('a site always gets the same colour', () => {
  assert.equal(colorOf('github.com'), colorOf('github.com'));
  assert.ok(colorOf(''));
});

test('groups domains with 2+ tabs, A-Z, and leaves singles and pinned tabs', () => {
  const result = plan([
    tab(1, 'https://z.com/1'), tab(2, 'https://z.com/2'),
    tab(3, 'https://a.com/1'), tab(4, 'https://a.com/2'),
    tab(5, 'https://single.com'),
    tab(6, 'https://a.com/pinned', { pinned: true }),
  ], []);
  assert.deepEqual(result.groups.map((g) => [g.domain, g.add]), [['a.com', [3, 4]], ['z.com', [1, 2]]]);
  assert.deepEqual(result.ungroup, []);
});

test('leaves hand-made groups alone', () => {
  const tabs = [tab(1, 'https://a.com', { groupId: 7 }), tab(2, 'https://a.com')];
  assert.deepEqual(plan(tabs, [{ id: 7, title: 'Work' }]), { ungroup: [], groups: [] });
});

test('owns only the groups it made, even after a restart changed their ids', () => {
  const made = { 9: 'gone.com', 3: '' };
  assert.equal(isOurs({ id: 7, title: 'a.com', color: colorOf('a.com') }), false);
  assert.equal(isOurs({ id: 9, title: 'gone.com' }, made), true);
  assert.equal(isOurs({ id: 9, title: 'My stuff' }, made), false);
  assert.equal(isOurs({ id: 40, title: 'gone.com', color: colorOf('gone.com') }, made), true);
  assert.equal(isOurs({ id: 41, title: 'gone.com', color: 'grey' }, made), false);
  assert.equal(isOurs({ id: 42, title: '', color: colorOf('') }, made), false);
});

test('reuses its own group and releases a tab that navigated elsewhere', () => {
  const result = plan(
    [
      tab(1, 'https://a.com', { groupId: 7 }), tab(2, 'https://a.com', { groupId: 7 }),
      tab(3, 'https://a.com'), tab(4, 'https://other.com', { groupId: 7 }),
    ],
    [{ id: 7, title: 'a.com' }],
    { 7: 'a.com' },
  );
  assert.deepEqual(result.groups, [{ domain: 'a.com', groupId: 7, add: [3] }]);
  assert.deepEqual(result.ungroup, [4]);
});

test('originalOrder restores the snapshot order and puts newer tabs last', () => {
  const snapshot = [{ id: 1, url: 'https://z.com' }, { id: 2, url: 'https://a.com' }, { id: 3, url: 'https://m.com' }];
  const now = [tab(2, 'https://a.com'), tab(9, 'https://new.com'), tab(1, 'https://z.com/moved-on')];
  assert.deepEqual(originalOrder(now, snapshot).map((t) => t.id), [1, 2, 9]);
});

test('originalOrder matches by address when a restart changed tab ids', () => {
  const snapshot = [{ id: 1, url: 'https://z.com' }, { id: 2, url: 'https://a.com' }];
  const now = [tab(2, 'https://z.com'), tab(1, 'https://a.com')];
  assert.deepEqual(originalOrder(now, snapshot).map((t) => t.id), [2, 1]);
});

test('duplicates need the exact same address and keep the pinned or active copy', () => {
  const result = duplicates([
    tab(1, 'https://a.com/x'), tab(2, 'https://a.com/x', { active: true }), tab(3, 'https://a.com/x?page=2'),
    tab(4, 'https://a.com/x#part'), tab(5, 'https://b.com/'), tab(6, 'https://b.com/', { pinned: true }),
    tab(7, 'chrome://newtab/'), tab(8, 'chrome://newtab/'),
  ]);
  assert.deepEqual([...result.all].sort(), [1, 2, 5, 6]);
  assert.deepEqual(result.extra, [1, 5]);
});

test('duplicates keep the copy used most recently', () => {
  const result = duplicates([tab(1, 'https://a.com/x', { lastAccessed: 1 }), tab(2, 'https://a.com/x', { lastAccessed: 5 })]);
  assert.deepEqual(result.extra, [1]);
});

test('duplicates never pick a tab out of a hand-made group', () => {
  const tabs = [tab(1, 'https://a.com/x', { groupId: 5 }), tab(2, 'https://a.com/x', { active: true }), tab(3, 'https://a.com/x', { groupId: 6 })];
  assert.deepEqual(duplicates(tabs, new Set([5, 6])).extra, [2]);
});

test('looseTabs counts, per window, the tabs that could still join a group', () => {
  const tabs = [
    tab(1, 'https://a.com', { windowId: 1, groupId: 7 }), tab(2, 'https://a.com', { windowId: 1, groupId: 7 }),
    tab(3, 'https://a.com', { windowId: 1 }), tab(4, 'https://solo.com', { windowId: 1 }),
    tab(5, 'https://a.com', { windowId: 2 }),
  ];
  assert.deepEqual(looseTabs(tabs, [{ id: 7, windowId: 1, title: 'a.com' }], { 7: 'a.com' }), [3]);
});

test('loneTabs finds only its own groups that are down to one tab', () => {
  const tabs = [tab(1, 'https://a.com', { groupId: 7 }), tab(2, 'https://b.com', { groupId: 8 })];
  assert.deepEqual(loneTabs(tabs, [{ id: 7, title: 'a.com' }, { id: 8, title: 'b.com' }], { 7: 'a.com' }), [1]);
});

test('a missing group title is not evidence of ownership', () => {
  const tabs = [tab(1, 'https://a.com', { groupId: 7 }), tab(2, 'https://a.com')];
  const groups = [{ id: 7 }];
  assert.equal(isOurs(groups[0]), false);
  assert.deepEqual(loneTabs(tabs, groups), []);
  assert.deepEqual(plan(tabs, groups), { ungroup: [], groups: [] });
});
