# Tab Tidy

A small Chrome extension.

- A switch on the new tab page groups tabs from the same site and orders the groups A-Z. Switching it off puts your tabs back.
- The new tab page lists open tabs by site so you can close them, or save them for later.
- Tabs with exactly the same address are highlighted, and one button closes the extra copies.
- "Save all" puts every tab from a site in the saved list.
- A saved page can be moved back to your tabs, or removed.
- Closing, saving and removing can all be undone.
- Wide windows get two columns, and the page follows Chrome's light or dark mode.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension/` folder.

After changing the code, press the reload icon on the extension's card.

## How grouping behaves

- Tabs only move at the moment you flip the switch. Opening or changing tabs never moves anything; flip it off and on to sort new ones in.
- Switching it off restores the earlier order; tabs opened since then go to the end.
- A domain gets a group once it has 2 or more tabs in a window.
- If one of its groups is down to a single tab, that tab is ungrouped where it is.
- Subdomains are separate (`mail.google.com` and `docs.google.com`); `www.` is ignored.
- Pinned tabs are left alone, and groups you named yourself stay as they are. A group named after a site in it counts as one of Tab Tidy's.

## Principles

1. Do one job: keep tabs organised and easy to close.
2. Never lose a tab: nothing closes unless you click, and "Save" stores the page before closing it.
3. Stay small: plain JavaScript, no dependencies, no build step, all data on your machine.

## Test

    node --test
