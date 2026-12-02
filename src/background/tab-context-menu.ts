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

export async function ensureTabContextMenu(): Promise<void> {
  await chrome.contextMenus.removeAll();
  await Promise.all(
    MENUS.map(
      (properties) =>
        new Promise<void>((resolve, reject) => {
          chrome.contextMenus.create(properties, () => {
            const error = chrome.runtime.lastError;
            if (error === undefined) resolve();
            else reject(new Error(error.message));
          });
        }),
    ),
  );
}

export async function updateSelectedTabsContextMenu(
  selectedCount: number,
  activeTabIsGrouped = false,
): Promise<void> {
  const multiple = selectedCount > 1;
  await Promise.all([
    updateContextMenu(OFFLOAD_TAB_MENU_ID, { visible: !multiple }),
    updateContextMenu(OFFLOAD_SELECTED_TABS_MENU_ID, { visible: multiple }),
    updateContextMenu(OFFLOAD_GROUP_MENU_ID, {
      visible: activeTabIsGrouped,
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
