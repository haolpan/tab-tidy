import test from 'node:test';
import assert from 'node:assert/strict';
import { domainOf, plan, NO_GROUP } from '../extension/grouping.js';

const tab = (id, url, extra) => ({ id, url, groupId: NO_GROUP, pinned: false, ...extra });

test('domainOf keeps only web pages and drops www', () => {
  assert.equal(domainOf('https://www.github.com/a'), 'github.com');
  assert.equal(domainOf('http://localhost:3000'), 'localhost');
  assert.equal(domainOf('chrome://extensions'), null);
  assert.equal(domainOf(''), null);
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
  const result = plan(
    [tab(1, 'https://a.com', { groupId: 7 }), tab(2, 'https://a.com')],
    [{ id: 7, title: 'Work' }],
  );
  assert.deepEqual(result, { ungroup: [], groups: [] });
});

test('reuses its own group and releases a tab that navigated elsewhere', () => {
  const result = plan(
    [
      tab(1, 'https://a.com', { groupId: 7 }), tab(2, 'https://a.com', { groupId: 7 }),
      tab(3, 'https://a.com'), tab(4, 'https://other.com', { groupId: 7 }),
    ],
    [{ id: 7, title: 'a.com' }],
  );
  assert.deepEqual(result.groups, [{ domain: 'a.com', groupId: 7, size: 3, add: [3] }]);
  assert.deepEqual(result.ungroup, [4]);
});
