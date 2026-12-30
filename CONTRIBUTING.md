# Working on Tab Tidy

Keep the extension focused on organizing, closing and saving tabs. These guidelines apply to human contributors and coding agents.

## Where to make a change

Only `extension/` ships to Chrome. Keep tests, documentation and local tooling outside it.

| Location under `extension/` | Responsibility |
| --- | --- |
| `manifest.json` | Chrome version, permissions, security policy and entry points |
| `background.js` | Register worker listeners, serialize requests and retry failed operations |
| `background/organize.js` | Apply grouping plans through Chrome and persist the restore snapshot |
| `background/save.js` | Save and close the current page from the toolbar button or page menu |
| `background/menu.js` | Add the right-click menu items for pages and the toolbar icon |
| `shared/tabs.js` | Interpret tab URLs, idle time, search matches, address hints and duplicate keepers |
| `shared/saved.js` | Define how a saved page is stored |
| `shared/newtab.js` | Decide when a new tab shows Chrome's own page |
| `shared/grouping.js` | Plan groups, determine ownership and reconstruct tab order |
| `newtab.html`, `newtab/styles.css` | Page structure, themes, layout and motion |
| `newtab/index.js` | Subscribe to browser events, refresh the page and send grouping requests |
| `newtab/model.js` | Derive the dashboard and button state from tabs, groups and stored data |
| `newtab/actions.js` | Perform tab and saved-page actions and return their Undo functions |
| `newtab/view.js` | Render controls, messages, keyboard focus and transitions |

## Design rules

- Use plain JavaScript modules. Keep `shared/` and `newtab/model.js` independent of the DOM and Chrome so their logic can run in Node.
- Keep group planning in one place. The dashboard and worker must agree on which tabs can join a group. Only an explicit user action may reorder tabs.
- Verify tab IDs, URLs and pinned state before closing. Store a page before closing it, and reopen it before removing its saved copy during Undo.
- Keep data local. Treat titles and URLs as untrusted. Use text nodes, check URL schemes and keep executable code inside the extension. Explain any permission changes in the README.
- Register worker listeners at module scope. Chrome may stop the worker between events. Keep durable state in `chrome.storage.local` and handle failures when replying to the page.
- Preserve existing storage keys. Each `saved:<full URL>` holds a title, URL and timestamp (`at`). The `grouping` key holds the original order (`snapshot`), tracked group titles by ID (`made`) and an optional `restoring` flag. `chromeEveryTab` is true when every new tab should show the Chrome New Tab page. Test older entries before changing the format.

## Verify a change

Use a current Node.js LTS release. Run `node --test` and `git diff --check`. Add a regression test for each bug. The Node tests use simulated Chrome APIs for failure cases, so also check affected behavior in a disposable Chrome profile.

1. Load the unpacked extension. Check the extension card and the new tab console for errors.
2. Open two tabs each from two sites, a pinned tab and a personal group. Group, open another matching tab, group again and ungroup. Check the order, pinned tab and personal group.
3. Try Save all, Move back, Remove and Close duplicates. Check Undo after each, including when an address was already saved.
4. For page changes, check keyboard focus, tooltips, light and dark modes, and windows above and below 1200 pixels wide.
5. For worker changes, stop and restart the worker between grouping and ungrouping. Confirm that the restore order survives.

Review the staged diff before committing. Keep browser profiles, screenshots, temporary scripts and personal settings out of the package and commits. Report what you actually tested and any remaining limitations.
