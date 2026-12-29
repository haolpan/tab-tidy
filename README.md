# Tab Tidy

A small Chrome extension, inspired by [Tab Out](https://github.com/zarazhangrui/tab-out).

- Tabs from the same domain are grouped automatically, and the groups are ordered A-Z.
- The new tab page lists open tabs by domain so you can close them, or save them for later.

## Install

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension/` folder.

After changing the code, press the reload icon on the extension's card.

## How grouping behaves

- A domain gets a group once it has 2 or more tabs in a window.
- Subdomains are separate (`mail.google.com` and `docs.google.com`); `www.` is ignored.
- Pinned tabs and groups you named yourself are left alone.

## Principles

1. Do one job: keep tabs organised and easy to close.
2. Never lose a tab: nothing closes unless you click, and "Save" stores the page before closing it.
3. Stay small: plain JavaScript, no dependencies, no build step, all data on your machine.

## Test

    node --test
