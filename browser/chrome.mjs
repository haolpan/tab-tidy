import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const EXTENSION = fileURLToPath(new URL('../extension', import.meta.url));
const CHROME = process.env.CHROME || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : 'google-chrome');

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function until(check, what, timeout = 10_000) {
  const end = Date.now() + timeout;
  for (;;) {
    let last;
    try {
      last = await check();
      if (last) return last;
    } catch (error) {
      last = error.message;
    }
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}. Last seen: ${JSON.stringify(last)}`);
    await sleep(100);
  }
}

export async function launch() {
  const server = createServer((request, response) => {
    if (request.url === '/hang') return;
    if (request.url === '/moved') return response.writeHead(302, { location: '/landed' }).end();
    response.writeHead(200, { 'content-type': 'text/html' });
    response.end(`<title>${request.headers.host}${request.url}</title>ok`);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const profile = await mkdtemp(join(tmpdir(), 'tabs-by-site-'));
  const child = spawn(CHROME, [
    '--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging',
    '--no-first-run', '--disable-features=HttpsUpgrades', `--user-data-dir=${profile}`,
    `--host-resolver-rules=MAP *.test 127.0.0.1:${server.address().port}, MAP * ~NOTFOUND`,
    ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

  const errors = [];
  const pending = new Map();
  const fail = (error) => pending.forEach(({ reject }) => reject(error));
  const exited = new Promise((resolve) => child.on('exit', resolve));
  child.on('error', fail);
  child.on('exit', () => fail(new Error('Chrome exited')));

  let buffer = '';
  let next = 0;
  child.stdio[4].setEncoding('utf8').on('data', (chunk) => {
    const parts = (buffer + chunk).split('\0');
    buffer = parts.pop();
    for (const { id, result, error, method, params } of parts.map((part) => JSON.parse(part))) {
      if (method === 'Runtime.exceptionThrown') {
        errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      }
      if (!pending.has(id)) continue;
      const { resolve, reject } = pending.get(id);
      pending.delete(id);
      if (error) reject(new Error(error.message));
      else resolve(result);
    }
  });

  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    next += 1;
    pending.set(next, { resolve, reject });
    child.stdio[3].write(`${JSON.stringify({ id: next, method, params, sessionId })}\0`);
  });

  const { id } = await send('Extensions.loadUnpacked', { path: EXTENSION });

  const tab = (url) => send('Target.createTarget', { url });

  async function page(url) {
    const { targetId } = await tab(url);
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    await call('Runtime.enable');
    await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 780, deviceScaleFactor: 1, mobile: false });

    async function run(fn, ...args) {
      const { result, exceptionDetails } = await call('Runtime.evaluate', {
        expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true,
      });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    }

    async function locate(selector) {
      await call('Page.bringToFront');
      return until(() => run((wanted) => {
        const node = document.querySelector(wanted);
        if (!node?.checkVisibility()) return null;
        node.scrollIntoView({ block: 'center' });
        const box = node.getBoundingClientRect();
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        return node.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
      }, selector), `something clickable at ${selector}`);
    }

    async function tap(point, clickCount = 1) {
      for (const type of ['mousePressed', 'mouseReleased']) {
        await call('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount });
      }
    }

    async function click(selector, times = 1) {
      const point = await locate(selector);
      for (let clickCount = 1; clickCount <= times; clickCount += 1) await tap(point, clickCount);
    }

    async function press(key, keyCode, { repeats = 0, modifiers = 0 } = {}) {
      const event = { key, code: key, windowsVirtualKeyCode: keyCode, modifiers, ...(key === 'Enter' && { text: '\r' }) };
      await call('Input.dispatchKeyEvent', { type: 'keyDown', ...event });
      for (let repeat = 0; repeat < repeats; repeat += 1) {
        await sleep(100);
        await call('Input.dispatchKeyEvent', { type: 'keyDown', ...event, autoRepeat: true });
      }
      await call('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
    }

    async function shot(path, { width = 1440, scheme = 'light' } = {}) {
      await call('Page.bringToFront');
      const size = (height) => call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
      await size(780);
      await size(await run(() => Math.max(780, document.documentElement.scrollHeight)));
      await run(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {}))));
      const { data } = await call('Page.captureScreenshot');
      await writeFile(path, Buffer.from(data, 'base64'));
    }

    await until(() => run(() => location.protocol !== 'about:' && document.readyState === 'complete'), url);
    return { run, locate, tap, click, press, shot };
  }

  async function close() {
    await send('Browser.close').catch(() => child.kill());
    await exited;
    server.closeAllConnections();
    server.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 5 });
  }

  return { id, tab, page, errors, close };
}
