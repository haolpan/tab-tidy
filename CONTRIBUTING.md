# Contributing to Tabs by Site

[Report a bug](https://github.com/haolpan/tabs-by-site/issues/new) with your Chrome version, the steps to reproduce it, what you expected and what happened. Please hide private tab titles and addresses in screenshots.

Have a feature in mind? Open an issue first so we can discuss how it helps people find, close or save tabs.

## Try a change

1. Fork the repository, clone your fork and create a branch.
2. In a separate Chrome profile, go to `chrome://extensions`, enable **Developer mode** and click **Load unpacked**. Select your clone's `extension/` folder.
3. Open a few sample tabs. After each change, reload the extension at `chrome://extensions` and open a new tab.

## Check your work

Run **`npm run check`** from the repository root with Node.js 22 or newer and Chrome installed. It runs both test suites without an install step.

- `npm test` checks the logic and documentation.
- `npm run verify` clicks through the extension in a temporary Chrome profile. Set `CHROME` to the browser executable if needed.

For visual changes, run `npm run look` and review the light, dark and narrow screenshots it produces. If you change the toolbar, right-click menus or background worker, try those changes by hand too.

To run `npm run check` automatically before each push, use `git config core.hooksPath .githooks` once per clone.

## Mistakes become checks

For a bug fix, reproduce the problem with a test that fails before the fix and passes afterward. Use `test/` for logic and `browser/checks.mjs` for interactions that need Chrome.

## Submit a pull request

Open a pull request against `main`. Explain what changes for users and how you tested it. Include a screenshot for visible changes. Contributor pull requests need one approval and a passing `check` on GitHub.

<details>
<summary>Where to change the code</summary>

Only `extension/` ships to Chrome. All paths below are relative to it.

| Files | What they handle |
| --- | --- |
| `manifest.json` | Permissions, Chrome version and entry points |
| `background.js`, `background/menu.js` | Browser events, toolbar and menus |
| `background/organize.js`, `background/save.js` | Grouping, restoring tab order and saving pages |
| `shared/grouping.js`, `shared/tabs.js` | Group plans, duplicate detection and search |
| `shared/saved.js`, `shared/newtab.js` | Saved entries and new tab preferences |
| `newtab.html`, `newtab/styles.css` | Layout, themes and motion |
| `newtab/index.js`, `newtab/model.js` | Refreshing the page and deciding what to show |
| `newtab/view.js`, `newtab/actions.js` | Rendering, keyboard controls, tab actions and Undo |

Keep shared logic and the page model independent of Chrome and the DOM. Register background listeners at module scope so they work when Chrome restarts the worker.

</details>

<details>
<summary>Protect tabs and saved pages</summary>

- Keep grouping decisions in `shared/grouping.js`. Only reorganize groups the extension created, and only reorder tabs when asked.
- Check tab IDs, addresses and pinned state before closing. Save a page before closing it. During Undo, reopen it before deleting its saved copy.
- Keep data local. Render titles as text, validate URL schemes and explain permission changes in the README.
- Keep older entries readable in `chrome.storage.local`. Each `saved:` key ends with the full URL and stores the title, URL and save time (`at`). The `grouping` record holds the original order (`snapshot`), groups the extension created (`made`) and an optional `restoring` flag. When `chromeEveryTab` is true, new tabs show Chrome's own page.

</details>
