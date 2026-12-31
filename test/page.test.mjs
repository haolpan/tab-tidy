import test from 'node:test';
import assert from 'node:assert/strict';

test('the page starts without a newly added permission, then follows tab changes and the clock', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: new Date(2026, 0, 1, 11, 59) });
  const never = () => new Promise(() => {});
  const listeners = {};
  const event = (name) => ({ addListener(fn) { listeners[name] = fn; } });
  const nodes = {};
  let reads = 0;
  const root = { dataset: {} };
  globalThis.document = { documentElement: root, getElementById: (id) => (nodes[id] ??= {}), addEventListener() {} };
  globalThis.fetch = never;
  globalThis.chrome = {
    runtime: { getManifest: () => ({ name: 'Tabs by Site', version: '1' }), getURL: () => '' },
    tabs: {
      query: () => { reads += 1; return never(); }, onActivated: event('activated'), onCreated: event('created'),
      onRemoved: event('removed'), onMoved: event('moved'), onReplaced: event('replaced'),
      onAttached: event('attached'), onUpdated: event('updated'),
    },
    tabGroups: { query: never, onUpdated: event('groupUpdated'), onRemoved: event('groupRemoved') },
    storage: { local: { get: never, onChanged: event('stored') } },
  };
  await import('../extension/newtab/index.js');
  assert.equal(nodes.version.textContent, 'Tabs by Site 1');
  await new Promise((resolve) => setImmediate(resolve));

  for (const [name, ...args] of [['moved'], ['updated', 1, { favIconUrl: 'https://a.com/i.png' }]]) {
    const before = reads;
    listeners[name](...args);
    t.mock.timers.tick(50);
    assert.equal(reads, before + 1, `${name} did not refresh`);
  }

  assert.match(nodes.greeting.textContent, /morning/);
  assert.equal(root.dataset.daypart, 'morning');
  t.mock.timers.tick(60_000);
  assert.match(nodes.greeting.textContent, /afternoon/);
  assert.equal(root.dataset.daypart, 'afternoon');
});
