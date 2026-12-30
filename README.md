# Tab Tidy

Tab Tidy replaces Chrome’s new tab page with a list of open web tabs across normal windows. Browse by site, close duplicates or save pages for later. Tab Tidy runs locally, with no account, build step or external dependencies.

## Install

1. In Chrome 125 or later, open `chrome://extensions` and turn on **Developer mode**.
2. Choose **Load unpacked** and select the `extension/` folder.
3. Open a new tab. After updating the code, reload the extension on its card and open a fresh tab.

Keep the unpacked folder in place. Removing the extension clears its local storage, including saved pages.

## Choose your new tab page

- Turn off **Show Tab Tidy on new tabs**, at the top right, to go to Chrome's own new tab page. New tabs show it from then on.
- To come back, click the Tab Tidy icon (or press **Alt+Shift+S**) while on Chrome's page, then turn the switch on.
- Right-clicking the icon also offers **Show Tab Tidy on new tabs** and **Open Tab Tidy**.
- When no web tabs are open (pinned tabs don't count), a new tab shows Chrome's page even with the setting on.

## Organize your tab bar

The dashboard always lists tabs by site. **Group tab bar** arranges Chrome’s tab bar only when you click it.

- Each window gets its own A–Z groups for sites with at least two tabs. Subdomains stay separate except for a leading `www.`.
- New tabs stay where you opened them. **Group new tabs** appears when loose tabs can join or form groups.
- **Ungroup tab bar** restores the previous order, with new tabs at the end. Restoration is best effort if tabs changed after grouping.
- Pinned tabs stay put. A group named after a site it contains counts as a Tab Tidy group, even if you created it manually. Give personal groups a distinct name.
- When one tab remains in a group Tab Tidy recorded, Tab Tidy ungroups it without moving the tab.

## Close and save

- The toolbar button, or **Alt+Shift+S** (**Option+Shift+S** on a Mac), saves the page you're on and closes it. A tick on the icon confirms it. Pinned and internal pages are left open. To get it back, use **Move back to tabs**.
- A tab you haven't opened for 3 days or more shows the number of days, such as **3d**, under its icon.
- **Search** filters open tabs, saved pages and recently closed pages by title or address. **Enter** opens the first match.
- **Recently closed** lists up to 5 pages from Chrome's own history of closed tabs, leaving out pages that are open or saved. Click one to reopen it.
- **Close duplicates** compares full addresses, including query strings and fragments. Pinned tabs are kept. Otherwise, an active copy takes priority, followed by the most recently used copy.
- **Save** and **Save all** store one entry per address before closing the selected tabs.
- Click a saved title to open it and keep the entry. **Move back to tabs** opens it in the background and removes the entry.
- A page you save, close or bring back flies to its new place and glows: blue for saved, red for closed and green for open again. With **Reduce motion** turned on, nothing moves.
- **Undo** is available for the latest close, save, move back or removal for about ten seconds. Reopening a URL cannot recover form drafts, page history or group membership.

## Permissions and privacy

| Permission | What Tab Tidy uses it for |
| --- | --- |
| `tabs` | Read titles and addresses to display, group and compare tabs |
| `tabGroups` | Inspect, name, color and move groups |
| `storage` | Keep saved pages and the information needed to restore tab order |
| `favicon` | Display site icons through Chrome’s local favicon endpoint |
| `sessions` | List and reopen recently closed tabs |
| `contextMenus` | Add the new tab page choice to the toolbar icon's right-click menu |

Tab Tidy requests no host permissions and does not run in Incognito. It stores saved titles, full URLs and timestamps in Chrome’s local extension storage. Grouping also records tab IDs and URLs so it can restore order across restarts. Successful ungrouping clears that snapshot. Tab Tidy does not send this data to a server.

## Development

Run `node --test` from the repository root. No install is needed. See [Contributing](CONTRIBUTING.md) for the module map, design rules and Chrome checks.
