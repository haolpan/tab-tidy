import { CHROME_PAGE, CHROME_PAGE_KEY, wantsChromePage } from '../shared/newtab.js';
import { dashboard } from './model.js';
import { $, applySearch, greet, notify, openFirstMatch, plural, render, showError } from './view.js';

let grouped = false;
let revision = 0;

async function refresh() {
  const request = ++revision;
  const [tabs, groups, stored, sessions] = await Promise.all([
    chrome.tabs.query({ windowType: 'normal' }),
    chrome.tabGroups.query({}),
    chrome.storage.local.get(null),
    chrome.sessions?.getRecentlyClosed(),
  ]);

  if (request !== revision) return;
  const model = dashboard(tabs, groups, stored, sessions);
  grouped = model.grouped;
  $('keep').checked = !stored[CHROME_PAGE_KEY];
  render(model);
}

let timer;

function scheduleRender() {
  clearTimeout(timer);
  if (document.hidden) return;
  timer = setTimeout(() => refresh().catch(showError), 50);
}

function describe(on, { ok, error, groups, tabs }) {
  if (!ok) return `Chrome stopped part of that: ${error}. Try the button again.`;
  if (!on) return 'Tabs are back where they were.';
  if (!groups) return 'Nothing to group yet. A site needs 2 or more tabs in the same window.';
  return `Grouped ${plural(tabs, 'tab')} into ${plural(groups, 'group')}. Tabs you open from now on stay where they are.`;
}

const RELOAD = 'Tab Tidy needs a reload. Open chrome://extensions, press the reload icon on Tab Tidy, then open a new tab.';

async function checkVersion() {
  const { version } = await (await fetch(chrome.runtime.getURL('manifest.json'))).json();
  if (version !== chrome.runtime.getManifest().version) notify(RELOAD, undefined, true);
}

async function arrange(groupTabs) {
  const buttons = [$('group'), $('regroup')];
  const held = document.activeElement;
  for (const node of buttons) node.disabled = true;
  try {
    const response = await chrome.runtime.sendMessage({ groupTabs });
    notify(describe(groupTabs, response), undefined, !response.ok);
  } catch {
    notify(RELOAD, undefined, true);
  } finally {
    for (const node of buttons) node.disabled = false;
    await refresh().catch(showError);
    if (buttons.includes(held)) $('group').focus();
  }
}

async function handOver() {
  if (!chrome.contextMenus || new URLSearchParams(location.search).has('open')) return false;
  const [tabs, stored, self] = await Promise.all([
    chrome.tabs.query({ windowType: 'normal' }),
    chrome.storage.local.get(CHROME_PAGE_KEY),
    chrome.tabs.getCurrent(),
  ]);
  if (!self || !wantsChromePage(stored[CHROME_PAGE_KEY], tabs)) return false;
  await chrome.tabs.update(self.id, { url: CHROME_PAGE });
  return true;
}

async function choosePage() {
  const show = $('keep').checked;
  await chrome.storage.local.set({ [CHROME_PAGE_KEY]: !show });
  notify(show
    ? 'New tabs show Tab Tidy.'
    : 'New tabs now show Chrome’s page. To switch back, right-click the Tab Tidy icon in the toolbar.', undefined, !show);
}

$('keep').onchange = () => choosePage().catch(showError);
$('group').onclick = () => arrange(!grouped);
$('regroup').onclick = () => arrange(true);
$('search').oninput = applySearch;
$('search').onkeydown = (event) => {
  if (event.key === 'Enter' && !event.isComposing) openFirstMatch();
};

document.addEventListener('visibilitychange', scheduleRender);
chrome.tabs.onActivated.addListener(scheduleRender);
chrome.tabs.onCreated.addListener(scheduleRender);
chrome.tabs.onRemoved.addListener(scheduleRender);
chrome.tabs.onReplaced.addListener(scheduleRender);
chrome.tabs.onAttached.addListener(scheduleRender);
chrome.tabs.onUpdated.addListener((id, change) => {
  if (change.url || change.title || change.pinned !== undefined || change.groupId !== undefined) scheduleRender();
});
chrome.tabGroups.onUpdated.addListener(scheduleRender);
chrome.tabGroups.onRemoved.addListener(scheduleRender);
chrome.storage.local.onChanged.addListener(scheduleRender);
chrome.sessions?.onChanged.addListener(scheduleRender);

$('version').textContent = `Tab Tidy ${chrome.runtime.getManifest().version}`;
greet();
$('keep-label').hidden = !chrome.contextMenus;
handOver()
  .catch(() => false)
  .then((gone) => {
    if (gone) return;
    refresh().catch(showError);
    checkVersion().catch(showError);
  });
