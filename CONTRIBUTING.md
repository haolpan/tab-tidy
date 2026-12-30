# Working on Tabs by Site locally

If you just want to use the extension, follow the [Chrome setup steps](README.md#install-in-chrome). You only need Node.js to run the checks.

## Try a change

1. Clone the repository and open a separate Chrome profile with a few sample tabs.
2. Go to `chrome://extensions`, turn on **Developer mode** and click **Load unpacked**. Select the `extension/` folder in your clone.
3. After an edit, reload the extension on that page and open a new tab.

## Check a change

With Node.js 22 or newer and Chrome installed, run `npm run check` from the repository root. There's nothing else to install.

- `npm test` checks the logic and documentation.
- `npm run verify` tries the extension in a temporary Chrome profile. Set `CHROME` to the browser executable if needed.

For layout changes, `npm run look` saves light, dark and narrow screenshots to review. Try toolbar buttons, right-click menus and worker restarts by hand if you change them.

To run the checks before each push, use `git config core.hooksPath .githooks` once per clone.

## Mistakes become checks

When fixing a bug, add a test that fails before the fix and passes afterward. Use `test/` for logic or `browser/checks.mjs` for steps that need Chrome.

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
