# Working on Tabs by Site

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
- Only change groups created by Tabs by Site. Every other group belongs to the user.
- Keep group planning in one place. The dashboard and worker must agree on which tabs can join a group. Only an explicit user action may reorder tabs.
- Verify tab IDs, URLs and pinned state before closing. Store a page before closing it, and reopen it before removing its saved copy during Undo.
- Keep data local. Treat titles and URLs as untrusted. Use text nodes, check URL schemes and keep executable code inside the extension. Explain any permission changes in the README.
- Register worker listeners at module scope. Chrome may stop the worker between events. Keep durable state in `chrome.storage.local` and handle failures when replying to the page.
- Preserve existing storage keys. Each `saved:<full URL>` holds a title, URL and timestamp (`at`). The `grouping` key holds the original order (`snapshot`), tracked group titles by ID (`made`) and an optional `restoring` flag. `chromeEveryTab` is true when every new tab should show the Chrome New Tab page. Test older entries before changing the format.

## Verify a change

Use Node.js 22 or later and Google Chrome. There is nothing to install.

```sh
git config core.hooksPath .githooks
npm run check
```

The first line turns on the git hooks, once per clone. `npm run check` is the same command the hooks and GitHub run:

| Command | What it proves |
| --- | --- |
| `npm test` | Logic, with simulated Chrome APIs, and the rules of this repository |
| `npm run verify` | The real extension in a throwaway headless Chrome, clicked like a user would |

`browser/checks.mjs` never touches your own Chrome profile or tabs. Set `CHROME` if Chrome is installed somewhere unusual. It does not cover the right-click menus, the toolbar button or restarting the worker, so check those by hand in a disposable profile when you change them.

Checks only catch what they were written for. After a change to how the page looks or behaves, also look at it:

- `npm run look` fills a throwaway Chrome with sample tabs and saves light, dark and narrow screenshots. It prints their paths. Open them.
- To try something the checks do not, write a temporary script outside the repository that imports `launch` from `browser/chrome.mjs`, then click, read the page and take screenshots with it.

## Mistakes become checks

When something goes wrong, or the owner corrects you, fix it and make it unable to happen again. Use the strongest level that works:

1. Change the code so the mistake cannot be written.
2. Add a rule check in `test/repo.test.mjs` or a hook, with a message that says what to do instead.
3. Add a test in `test/` or a journey in `browser/checks.mjs`.
4. Write it down here, only for judgment calls.

Put the mistake back and watch the new check fail before you keep it.

| Mistake that happened | What stops it now |
| --- | --- |
| Logic tests passed while the page was broken in Chrome | `npm run verify` |
| A closed tab did not show in Recently closed | A journey in `browser/checks.mjs` |
| A long saved list pushed Recently closed off screen | A journey in `browser/checks.mjs` |
| A double click threw away Undo | A journey in `browser/checks.mjs` |
| The page crashed before a new permission was granted | `test/page.test.mjs` |
| A group created by the user was treated as a site group | A journey in `browser/checks.mjs` |
| Undo brought tabs back without their group | A journey in `browser/checks.mjs` |
| The docs fell behind the code | `test/repo.test.mjs` |
| A change was published although a check had failed | `.githooks/pre-push` |

Review the staged diff before committing. Keep browser profiles, screenshots, temporary scripts and personal settings out of the package and commits. Report what you actually tested and any remaining limitations.
