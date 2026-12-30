# Tabs by Site

Tabs by Site replaces Chrome’s new tab page with a list of open web tabs across normal windows. Browse by site, close duplicates or save pages for later. Tabs by Site runs locally, with no account, build step or external dependencies.

## Install

1. In Chrome 125 or later, open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and select the `extension/` folder.
3. Open a new tab. After updating the code, reload the extension on its card and open a fresh tab.

Keep the unpacked folder in place. Removing the extension clears its local storage, including saved pages.

## Choose your new tab page

- **Chrome New Tab page**, at the top right, shows the Chrome New Tab page in that tab only. Open a new tab, or press Back, to return.
- To get the Chrome New Tab page on every new tab, right-click the Tabs by Site icon and untick **Show Tabs by Site on new tabs**. Tick it there to come back.
- On the Chrome New Tab page, clicking the icon (or **Alt+Shift+S**) opens Tabs by Site. **Open Tabs by Site** in the right-click menu does the same from anywhere.
- When no web tabs are open (pinned tabs don't count), a new tab shows the Chrome New Tab page even with the setting on.

## Organize your tab bar

The dashboard always lists tabs by site. **Group tab bar** arranges Chrome’s tab bar only when you click it.

- Each window gets its own A–Z groups for sites with at least two tabs. Subdomains stay separate except for a leading `www.`.
- New tabs stay where you opened them. **Group new tabs** appears when loose tabs can join or form groups.
- **Ungroup tab bar** restores the previous order, with new tabs at the end. Restoration is best effort if tabs changed after grouping.
- Groups you made yourself are left as they are. Each shows as its own card under its own name, and grouping or ungrouping never renames them or moves tabs into or out of them. They may slide along the tab bar to make room.
- Pinned tabs stay put.
- When only one tab remains in a group created by Tabs by Site, the extension ungroups it without moving it.

## Close and save

- **Right-click a page** and choose **Save for later and close**. Pinned tabs are left open.
- The toolbar button, or **Alt+Shift+S** (**Option+Shift+S** on a Mac), saves the page you're on and closes it. A tick on the icon confirms it. Pinned and internal pages are left open. To get it back, use **Move back to tabs**.
- A tab you haven't opened for 3 days or more shows the number of days, such as **3d**, under its icon.
- **Search** filters open tabs, saved pages and recently closed pages by title or address. **Enter** opens the first match.
- **Saved for later** shows the newest 5 pages. **Show all** opens the rest, and search looks through all of them.
- Click a saved page that is already open and Tabs by Site switches to it. While you search, the outlined row is the one **Enter** opens.
- **Recently closed** lists up to 10 pages from Chrome's own history of closed tabs, leaving out pages you have opened again since. Saving a page does not list it there as well. Click one to reopen it and go to it, or use the arrow to put it back and stay on Tabs by Site.
- Copies of a page sit next to each other. Tabs on one site that share a title but not an address show the differing part underneath.
- **Close duplicates** compares full addresses, including query strings and fragments. Pinned tabs and tabs in your own groups are kept. Otherwise, an active copy takes priority, followed by the most recently used copy.
- **Save** and **Save all** store one entry per address before closing the selected tabs.
- Click a saved title to open it and keep the entry. **Move back to tabs** opens it in the background and removes the entry.
- A page you save, close or bring back flies to its new place and glows: coral for saved, grey for closed and green for open again. With **Reduce motion** turned on, nothing moves.
- **Undo** is available for the latest close, save, move back or removal for about ten seconds. Closed tabs go back into their tab group, which is rebuilt with its name and colour if it has gone. Reopening a URL cannot recover form drafts or page history.

## Permissions and privacy

| Permission | What Tabs by Site uses it for |
| --- | --- |
| `tabs` | Read titles and addresses to display, group and compare tabs |
| `tabGroups` | Inspect, name, color and move groups |
| `storage` | Keep saved pages, the new tab page choice and the information needed to restore tab order |
| `favicon` | Display site icons through Chrome’s local favicon endpoint |
| `sessions` | List and reopen recently closed tabs |
| `contextMenus` | Add Save for later to the page's right-click menu, and the new tab choice to the icon's |

Tabs by Site requests no host permissions and does not run in Incognito. It stores saved titles, full URLs and timestamps in Chrome’s local extension storage. Grouping also records tab IDs and URLs so it can restore order across restarts. Successful ungrouping clears that snapshot. Secret-looking values such as `token=` are left out of the snapshot and the address hints. Saved pages keep their full address so they can reopen. Tabs by Site does not send this data to a server.

## Development

Run `npm run check` from the repository root. It needs Node.js 22 and Google Chrome, and nothing to install. See [Contributing](CONTRIBUTING.md) for the module map, design rules and checks.
