import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';

const root = new URL('../extension/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));

test('Chrome can resolve the packaged entry points, icons and new tab assets', async () => {
  const page = new URL(manifest.chrome_url_overrides.newtab, root);
  const html = await readFile(page, 'utf8');
  const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(([, file]) => new URL(file, page));
  const files = [manifest.background.service_worker, ...Object.values(manifest.icons)];
  for (const url of [...assets, ...files.map((file) => new URL(file, root))]) {
    assert.ok(url.href.startsWith(root.href), url.href);
    assert.ok((await stat(url)).isFile(), url.href);
  }
});

test('the extension uses a Manifest V3 module worker and only its required permissions', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.background.type, 'module');
  assert.equal(manifest.incognito, 'not_allowed');
  assert.deepEqual([...manifest.permissions].sort(), ['contextMenus', 'favicon', 'sessions', 'storage', 'tabGroups', 'tabs']);
  assert.deepEqual(manifest.host_permissions ?? [], []);
});
