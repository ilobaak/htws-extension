import type { PauseCommand } from "./offload-pauses";

export const OFFLOAD_TAB_MENU_ID = "htws-offload-tab";
export const OFFLOAD_SELECTED_TABS_MENU_ID = "htws-offload-selected-tabs";
export const OFFLOAD_GROUP_MENU_ID = "htws-offload-group";
export const OFFLOAD_WINDOW_MENU_ID = "htws-offload-window";
export const OFFLOAD_SESSION_MENU_ID = "htws-offload-session";
export const NEVER_OFFLOAD_SITE_MENU_ID = "htws-never-offload-site";

const MENUS: chrome.contextMenus.CreateProperties[] = [
  {
    contexts: ["tab"],
    id: OFFLOAD_TAB_MENU_ID,
    title: "Offload this tab",
  },
  {
    contexts: ["tab"],
    id: OFFLOAD_SELECTED_TABS_MENU_ID,
    title: "Offload selected tabs",
    visible: false,
  },
  {
    contexts: ["tab"],
    id: OFFLOAD_GROUP_MENU_ID,
    title: "Offload this group",
    visible: false,
  },
  {
    contexts: ["tab"],
    id: OFFLOAD_WINDOW_MENU_ID,
    title: "Offload this window",
  },
  {
    contexts: ["tab"],
    id: OFFLOAD_SESSION_MENU_ID,
    title: "Offload this session",
  },
  {
    contexts: ["page", "tab"],
    documentUrlPatterns: ["http://*/*", "https://*/*"],
    id: NEVER_OFFLOAD_SITE_MENU_ID,
    title: "Never offload this site",
  },
];

const PAUSE_ACTIONS = [
  [15, "15 minutes"],
  [30, "30 minutes"],
  [60, "1 hour"],
  [240, "4 hours"],
  [1440, "24 hours"],
  ["until-resumed", "Until I resume"],
  ["resume", "Resume now"],
] as const;
const pauseCommands = new Map<string, PauseCommand>();
const pauseItems: chrome.contextMenus.CreateProperties[] = [];
for (const scope of ["tab", "group", "window"] as const) {
  const parentId = `htws-pause-${scope}`;
  const contexts: chrome.contextMenus.CreateProperties["contexts"] = [
    "page",
    "tab",
  ];
  MENUS.push({
    id: parentId,
    contexts,
    title: `Pause auto-offloading for this ${scope}`,
    visible: scope !== "group",
  });
  for (const [duration, title] of PAUSE_ACTIONS) {
    const id = `${parentId}-${duration}`;
    pauseItems.push({ id, parentId, title, contexts });
    pauseCommands.set(id, { scope, duration });
  }
}

export function getPauseCommand(id: string | number): PauseCommand | undefined {
  return pauseCommands.get(String(id));
}

function createMenu(
  properties: chrome.contextMenus.CreateProperties,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    chrome.contextMenus.create(properties, () => {
      const error = chrome.runtime.lastError;
      if (error === undefined) resolve();
      else reject(new Error(error.message));
    });
  });
}

export async function ensureTabContextMenu(): Promise<void> {
  await chrome.contextMenus.removeAll();
  await Promise.all(MENUS.map(createMenu));
  await Promise.all(pauseItems.map(createMenu));
}

export async function updateSelectedTabsContextMenu(
  selectedCount: number,
  activeTabIsGrouped = false,
  hasGroups = activeTabIsGrouped,
): Promise<void> {
  const multiple = selectedCount > 1;
  await Promise.all([
    updateContextMenu(OFFLOAD_TAB_MENU_ID, { visible: !multiple }),
    updateContextMenu(OFFLOAD_SELECTED_TABS_MENU_ID, { visible: multiple }),
    updateContextMenu(OFFLOAD_GROUP_MENU_ID, {
      visible: activeTabIsGrouped,
    }),
    updateContextMenu("htws-pause-tab", {
      title: multiple
        ? "Pause auto-offloading for selected tabs"
        : "Pause auto-offloading for this tab",
    }),
    updateContextMenu("htws-pause-group", {
      contexts: activeTabIsGrouped ? ["page", "tab"] : ["tab"],
      visible: hasGroups,
    }),
    updateContextMenu(NEVER_OFFLOAD_SITE_MENU_ID, {
      title: multiple ? "Never offload these sites" : "Never offload this site",
    }),
  ]);
}

function updateContextMenu(
  id: string,
  properties: Parameters<typeof chrome.contextMenus.update>[1],
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    chrome.contextMenus.update(id, properties, () => {
      const error = chrome.runtime.lastError;
      if (error === undefined) resolve();
      else reject(new Error(error.message));
    });
  });
}
