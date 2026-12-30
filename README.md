# Tabs by Site

A small Chrome extension that groups tabs by website on your new tab page. Find a tab across windows, close duplicates or save a page for later.

Your tab bar stays as it is until you click **Group tab bar**.

## Install in Chrome

1. [Download the ZIP](https://github.com/haolpan/tabs-by-site/archive/refs/heads/main.zip), unzip it and put the folder somewhere you'll keep it.
2. In desktop Chrome 125 or newer, go to `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the **`extension`** folder inside `tabs-by-site-main`.

<details>
<summary>Prefer to ask an AI assistant?</summary>

If your assistant can save files on your computer, send it this prompt.

```text
Help me install https://github.com/haolpan/tabs-by-site in Chrome.
Download the ZIP, extract it somewhere I can keep it and show me
the path to the extension folder. Guide me through any remaining steps.
```

You may need to turn on **Developer mode** and click **Load unpacked** yourself.

</details>

**Try it.** Open two pages from the same website in separate tabs, then open a new tab. You'll see both pages under the site's name.

If you only have pinned tabs or Chrome pages open, you'll see Chrome's usual new tab page. Right-click the extension icon and choose **Open Tabs by Site** to see your saved pages.

## Everyday use

- **Find a tab.** Search by title or address, then press **Enter** to open the highlighted result.
- **Close duplicates.** Check tabs marked **Extra copy** for unsaved work. The button above the list shows how many duplicates it will close.
- **Save for later.** Click the bookmark icon beside a tab to save the link and close the tab. Click the saved title to reopen it.
- **Reopen a tab.** Click **Undo** right away or pick a page from **Recently closed**.

## More help

<details>
<summary>Group tabs in Chrome's tab bar</summary>

**Group tab bar** creates alphabetical groups for sites with two or more tabs in the same window. **Ungroup tab bar** restores the previous order where possible. Pinned tabs stay put and your own groups stay intact.

</details>

<details>
<summary>Find saved and recently closed pages</summary>

**Saved for later** shows the newest 5 pages. Click **Show all** for the rest. **Recently closed** shows up to 10 pages.

In either list, click **←** to reopen a page in the background. In **Saved for later**, this also removes the saved entry.

</details>

<details>
<summary>Keep Chrome's usual new tab page</summary>

Right-click the extension icon and uncheck **Show Tabs by Site on new tabs**. Choose **Open Tabs by Site** from the same menu whenever you need it.

</details>

<details>
<summary>Update without losing saved pages</summary>

Keep the original folder in place. Copy the contents of the new `extension` folder into the existing one, then click **Reload** on the Tabs by Site card at `chrome://extensions`. Open a fresh tab.

Removing the extension clears its saved pages. Loading a different folder can start a separate installation.

</details>

<details>
<summary>Privacy and permissions</summary>

No account needed. Saved titles, full addresses, save times, settings and tab order stay in your Chrome profile. Tabs by Site doesn't send this data to a server or run in Incognito.

| Permission | Why it's needed |
| --- | --- |
| `tabs` | Find, compare and close tabs by title and address |
| `tabGroups` | Read and organize tab groups |
| `storage` | Remember saved pages, settings and tab order |
| `favicon` | Show each site's icon |
| `sessions` | List and reopen recently closed tabs |
| `contextMenus` | Add shortcuts to Chrome's right-click menus |

</details>

[Notes for running and editing the code](CONTRIBUTING.md)

## License

[MIT](LICENSE). Use it, change it or share your own version. Just keep the copyright and license notice.
