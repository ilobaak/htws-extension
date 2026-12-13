# Privacy policy

Last updated: November 28, 2026

Tab Offloader - RAM Saving Tab Manager performs all offloading decisions inside
the browser. It does not operate a server, sell data, transmit browsing data to
the developer, or include analytics.

## Chrome Web Store Limited Use

The use of information received from Google APIs adheres to the Chrome Web Store
User Data Policy, including the Limited Use requirements. Offload Tabs, Windows,
and Sessions uses browsing data only to provide its user-facing tab offloading,
protection, preview, activity-history, bookmark, and restore features. The
developer does not receive this data, allow humans to read it, use it for
advertising or credit decisions, or sell or transfer it to third parties.

Archive, activity, and Never-Offload site-rule exports are generated locally as
JSON files only when the user selects **Export**. Imports read user-selected
JSON files locally, validate their contents, and merge accepted records into
extension storage. Neither operation transmits the file or its contents.

## Data used

The extension reads tab URLs, titles, window membership, last-active time,
pin/group state, audio state, and limited browser-visible safety state. With
optional website access it records only boolean signals for playing media,
Picture-in-Picture, active streams, and modified forms. It never reads form
values or page text.

Offloading stores restoration metadata locally. When snapshot capture is enabled
in Grid View, Tab Offloader uses the browser debugger to capture thumbnails of
eligible web tabs, including background tabs, before closing them. Captures can
include content visible on the page. Thumbnails stay with the local archive and
are excluded from JSON exports and browser bookmarks. When the user selects
**Bookmark** or **Bookmark Selected**, the extension copies that tab, window, or
session into the separate **Tab Offloader Saved Bookmarks** folder. Bookmarking
a session explicitly creates a real `Session / Window / Tab` hierarchy in that
folder. When the user selects **Remove bookmark**, the matching bookmark or
folder tree is removed. Local extension storage keeps archive reconstruction
metadata and a bounded activity log containing operation time, outcome, tab
title, and URL. Browser profile sync may sync protection settings; archive
metadata and activity history remain local.

Temporary extension session storage holds last-active timestamps for automatic
offloading. Pauses use only a tab, group, or window ID and an expiration time or
an indication to wait for manual resume. The browser clears this data when the
session ends.

## Permissions

- `alarms`: wakes the service worker periodically to check for inactive tabs
  that have reached the selected automatic offloading delay.
- `bookmarks`: creates, reads, renames, and removes real-URL bookmark copies
  when the user selects **Bookmark** or **Remove bookmark**.
- `contextMenus` adds manual offloading commands to the tab strip. Page and
  tab-strip menus let you exclude sites and pause or resume automatic offloading
  for tabs, groups, and windows.
- `debugger`: captures page thumbnails only with snapshot capture enabled.
- `tabs`: reads tab state and closes explicitly or automatically offloaded tabs,
  then recreates restored tabs.
- `tabGroups`: reads group names, colors, collapsed state, and membership so
  groups can be offloaded together, managed locally, and reconstructed during
  restore.
- `storage`: stores settings, archive metadata, safety signals, and activity
  history.
- `unlimitedStorage`: prevents large local archives from failing at Chromium's
  default extension-storage quota. The data remains on the device; activity and
  undo/redo histories remain bounded.
- `scripting` plus optional website access: observes boolean media/form safety
  signals when enabled.

The optional **Ignore protection** control for window and session offloading
bypasses the extension's protection rules only for that user-initiated action.
It does not make prohibited URL types eligible and does not change the data the
extension reads or stores. Supported internal browser pages follow the user's
Internal Browser Pages setting.

Private/incognito access is optional and must be enabled by the user in the
browser's extension details. Private tabs stay open by default. If the user
chooses local private archiving or Activity-only logging, tab titles and URLs
are stored in extension storage that Chromium shares with the regular profile.
Private archive records restore into private windows and cannot be copied into
browser bookmarks by this extension.

Users may clear the activity log from its page, permanently erase individual
tabs, complete windows, or sessions from the Offloaded page or popup, remove
saved bookmarks through the browser, revoke website access, or remove the
extension. Real-URL bookmarks remain normal browser bookmarks after removal.
