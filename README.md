# Tabs by Site

A small Chrome extension that groups tabs by website on your new tab page. Find a tab, close duplicates or save a page for later.

Your tab bar stays as it is until you click **Group tab bar**.

![Demo: group the tab bar, close a duplicate, save a page, undo a close and clear every tab](docs/demo.gif)

## Install in Chrome

Needs desktop Chrome 125 or newer.

1. [Download the ZIP](https://github.com/haolpan/tabs-by-site/archive/refs/heads/main.zip) and unzip it somewhere you'll keep it.
2. Go to `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the **`extension`** folder inside `tabs-by-site-main`.

<details>
<summary>Prefer to ask an AI assistant?</summary>

Send this prompt to an assistant that can save files on your computer.

```text
Install this Chrome extension for me: https://github.com/haolpan/tabs-by-site
Guide me through any steps you can't do yourself.
```

You may still need to do steps 2 and 3 yourself.

</details>

**Try it.** Open two pages from one website, then open a new tab.

With only pinned tabs or Chrome pages open, you get Chrome's usual new tab page. To see your saved pages, right-click the extension icon and choose **Open Tabs by Site**.

## Everyday use

- **Find a tab.** Search by title or address, then press **Enter**.
- **Close duplicates.** Check tabs marked **Duplicate** for unsaved work, then use the button above the list.
- **Save for later.** Click a tab's bookmark icon. The tab closes; click its saved title to reopen it.
- **Save the page you're on.** Click the toolbar icon, press **Alt+Shift+S** (**Option+Shift+S** on Mac) or right-click the page and choose **Save for later and close**. Pinned tabs and Chrome pages can't be saved.
- **Handle a whole site.** Sites with two or more tabs have **Save all** and **Close all**.
- **Undo.** Click **Undo** right away, press **Ctrl+Z** (**⌘Z** on Mac) or pick from **Recently closed**.

## More help

<details>
<summary>Group tabs in Chrome's tab bar</summary>

**Group tab bar** groups sites with two or more tabs, alphabetically, in each window. If one of these groups drops to one tab, it's ungrouped. **Ungroup tab bar** restores the previous order where possible. Pinned tabs and your own groups are left alone.

</details>

<details>
<summary>Find saved and recently closed pages</summary>

**Saved for later** shows the newest 5 pages; **Show all** lists the rest. **Recently closed** shows up to 10 pages.

**←** reopens a page in the background and removes it from **Saved for later**.

</details>

<details>
<summary>Keep Chrome's usual new tab page</summary>

Right-click the extension icon and uncheck **Show Tabs by Site on new tabs**. **Open Tabs by Site** in the same menu still opens it.

</details>

<details>
<summary>Update without losing saved pages</summary>

Copy the contents of the new `extension` folder into your existing one, click **Reload** on the Tabs by Site card at `chrome://extensions`, then open a new tab.

Removing the extension clears your saved pages. Loading a different folder can start a separate installation.

</details>

<details>
<summary>Privacy and permissions</summary>

No account needed. Saved titles, full addresses, save times, settings and tab order stay in your Chrome profile. Tabs by Site doesn't send them to a server or run in Incognito.

| Permission | Why it's needed |
| --- | --- |
| `tabs` | Find, compare and close tabs by title and address |
| `tabGroups` | Read and organize tab groups |
| `storage` | Remember saved pages, settings and tab order |
| `favicon` | Show each site's icon |
| `sessions` | List and reopen recently closed tabs |
| `contextMenus` | Add shortcuts to Chrome's right-click menus |

</details>

[Running and editing the code](CONTRIBUTING.md)

## License

[MIT](LICENSE). Use it, change it or share your own version.
