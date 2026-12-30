import test from 'node:test';
import assert from 'node:assert/strict';

test('the page still starts before Chrome has granted a newly added permission', async () => {
  const never = () => new Promise(() => {});
  const event = { addListener() {} };
  const nodes = {};
  globalThis.document = { getElementById: (id) => (nodes[id] ??= {}), addEventListener() {} };
  globalThis.fetch = never;
  globalThis.chrome = {
    runtime: { getManifest: () => ({ name: 'Tabs by Site', version: '1' }), getURL: () => '' },
    tabs: {
      query: never, onActivated: event, onCreated: event, onRemoved: event,
      onReplaced: event, onAttached: event, onUpdated: event,
    },
    tabGroups: { query: never, onUpdated: event, onRemoved: event },
    storage: { local: { get: never, onChanged: event } },
  };
  await import('../extension/newtab/index.js');
  assert.equal(nodes.version.textContent, 'Tabs by Site 1');
});
