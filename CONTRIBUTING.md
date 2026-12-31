# Working on Tabs by Site locally

To just use the extension, see the [setup steps](README.md#install-in-chrome).

## Try a change

In a separate Chrome profile, load the `extension/` folder of your clone with **Load unpacked**. After an edit, reload the extension and open a new tab.

## Check a change

Run `npm run check`. It needs Node.js 22 or newer and Chrome, with nothing to install.

- `npm test`: logic and documentation.
- `npm run verify`: the extension in a temporary Chrome. Set `CHROME` to use another browser executable.
- `npm run look`: light, dark and narrow screenshots, for layout changes.

To script your own steps, use `launch` from `browser/chrome.mjs`, as `browser/look.mjs` does. Try changes to toolbar buttons, right-click menus or worker restarts by hand. To check before every push, run `git config core.hooksPath .githooks` once.

## Send a change

Open a pull request; `check` must pass. Leave `version` in `extension/manifest.json` as it is.

## Release

The maintainer raises that `version` and pushes to `main`: the last number for fixes, the middle one for features. Once the checks pass, GitHub tags it and publishes a release with the ZIP. Other pushes release nothing.

## Mistakes become checks

Fix a bug with a test that fails without the fix: `test/` for logic, `browser/checks.mjs` for anything needing Chrome.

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

- Keep grouping decisions in `shared/grouping.js`. Reorganize only groups the extension created, and reorder tabs only when asked.
- Check tab IDs, addresses and pinned state before closing. Save a page before closing it. During Undo, reopen it before deleting its saved copy.
- Keep data local, render titles as text, validate URL schemes and explain permission changes in the README.
- Keep older entries in `chrome.storage.local` readable:
  - `saved:<full URL>`: title, URL and save time (`at`).
  - `grouping`: original order (`snapshot`), groups the extension created (`made`) and an optional `restoring` flag.
  - `chromeEveryTab`: when `true`, new tabs show Chrome's own page.

</details>
