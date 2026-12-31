# Tabs by Site

Manifest V3 Chrome extension in plain JavaScript modules. `extension/` ships exactly as written: zero build, zero dependencies.

Read [CONTRIBUTING.md](CONTRIBUTING.md) before editing `extension/`: module map, tab and saved-page safety rules, storage format.
Read [README.md](README.md) before changing behaviour or wording: it is the promise to users.

Changes reach `main` through a pull request.

## Conventions

- Solve the task within the existing features, settings and permissions. Propose a new one to the user before building it.
- UI words: a **tab** is open, a **page** is saved or closed, a repeated tab is a **Duplicate**. Plain words, sentence case.

## Gotchas

- The page redraws only when `content` in `extension/newtab/model.js` changes. Add every newly displayed value to it, or the page goes stale.
- Elements in a running view transition ignore clicks, so `extension/newtab/view.js` skips the transition on press. After touching animation or clicks, test a click and Undo mid-animation.
- Tab group IDs change when Chrome restarts, so `extension/shared/grouping.js` also recognises the extension's groups by title and colour. The user's own groups must survive Ungroup.
- A loading tab keeps its new address in `pendingUrl`. Read addresses with `urlOf`.

## Done when

- Every fix or behaviour change has a check that fails without it.
- `npm run check` passes.
- For visible changes: you viewed the `npm run look` screenshots and tried the change in the throwaway Chrome from `browser/chrome.mjs`, which keeps real tabs safe.
- For `extension/` changes: `version` in `extension/manifest.json` is raised, because open new tabs compare it to prompt for a reload.
- README.md and CONTRIBUTING.md match the code.
- Your report names anything unverified.
