import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
  .split('\0').filter(Boolean);
const shipped = tracked.filter((path) => path.startsWith('extension/'));

test('the package, README, page title and toolbar use the extension name', () => {
  const { name, action } = JSON.parse(read('extension/manifest.json'));
  assert.equal(JSON.parse(read('package.json')).name, name.toLowerCase().replaceAll(' ', '-'));
  assert.equal(read('README.md').split('\n')[0], `# ${name}`);
  assert.ok(read('extension/newtab.html').includes(`<title>${name}</title>`));
  assert.ok(action.default_title.includes(name));
});

test('every module is listed in CONTRIBUTING.md', () => {
  const guide = read('CONTRIBUTING.md');
  const missing = shipped.filter((path) => path.endsWith('.js'))
    .map((path) => path.slice('extension/'.length)).filter((path) => !guide.includes(`\`${path}\``));
  assert.deepEqual(missing, [], 'Add each file to the table in CONTRIBUTING.md.');
});

test('every permission is explained in README.md', () => {
  const readme = read('README.md');
  const missing = JSON.parse(read('extension/manifest.json')).permissions
    .filter((permission) => !readme.includes(`| \`${permission}\` |`));
  assert.deepEqual(missing, [], 'Add each permission to the table in README.md.');
});

test('every storage key is described in CONTRIBUTING.md', () => {
  const guide = read('CONTRIBUTING.md');
  const keys = shipped.filter((path) => path.startsWith('extension/shared/')).flatMap((path) =>
    [...read(path).matchAll(/^export const \w+(?:_KEY|_PREFIX) = '([^']+)'/gm)].map((match) => match[1]));
  assert.ok(keys.length >= 3, 'No storage keys found. Name them *_KEY or *_PREFIX.');
  assert.deepEqual(keys.filter((key) => !guide.includes(`\`${key}`)), [], 'Describe each key in CONTRIBUTING.md.');
});

test('README.md gives the same list lengths as the code', () => {
  const readme = read('README.md');
  const length = (path, name) => read(path).match(new RegExp(`const ${name} = (\\d+);`))[1];
  assert.ok(readme.includes(`up to ${length('extension/newtab/model.js', 'CLOSED_SHOWN')} pages`), 'Recently closed length');
  assert.ok(readme.includes(`newest ${length('extension/newtab/view.js', 'SAVED_SHOWN')} pages`), 'Saved for later length');
});

test('the README downloads the ZIP the release publishes', () => {
  assert.ok(read('.github/workflows/check.yml').includes('gh release create "$tag" tabs-by-site.zip'));
  assert.ok(read('README.md').includes('/releases/latest/download/tabs-by-site.zip'));
});
