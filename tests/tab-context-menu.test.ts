import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ensureTabContextMenu,
  OFFLOAD_GROUP_MENU_ID,
  OFFLOAD_SELECTED_TABS_MENU_ID,
  OFFLOAD_SESSION_MENU_ID,
  OFFLOAD_TAB_MENU_ID,
  OFFLOAD_WINDOW_MENU_ID,
  NEVER_OFFLOAD_SITE_MENU_ID,
  getPauseCommand,
  updateSelectedTabsContextMenu,
} from "../src/background/tab-context-menu";

describe("tab context menus", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("registers tab, window, and session offloading actions", async () => {
    const create = vi.fn((_: unknown, callback: () => void) => callback());
    const removeAll = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("chrome", {
      contextMenus: {
        create,
        removeAll,
      },
      runtime: {},
    });

    await ensureTabContextMenu();

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Offload this tab" }),
      expect.any(Function),
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Offload selected tabs",
        visible: false,
      }),
      expect.any(Function),
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Offload this group",
        visible: false,
      }),
      expect.any(Function),
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Offload this window" }),
      expect.any(Function),
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Offload this session" }),
      expect.any(Function),
    );
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        contexts: ["page", "tab"],
        title: "Never offload this site",
      }),
      expect.any(Function),
    );
    expect(removeAll).toHaveBeenCalledOnce();
    const createdIds = create.mock.calls.map(
      ([item]) => (item as chrome.contextMenus.CreateProperties).id,
    );
    expect(createdIds).toEqual(
      expect.arrayContaining([
        OFFLOAD_TAB_MENU_ID,
        OFFLOAD_SELECTED_TABS_MENU_ID,
        OFFLOAD_GROUP_MENU_ID,
        OFFLOAD_WINDOW_MENU_ID,
        OFFLOAD_SESSION_MENU_ID,
        NEVER_OFFLOAD_SITE_MENU_ID,
      ]),
    );
    expect(new Set(createdIds).size).toBe(createdIds.length);
  });

  it("offers timed pauses, indefinite pauses and explicit resume on the tab strip and page", async () => {
    const menus = new Map<string, chrome.contextMenus.CreateProperties>();
    vi.stubGlobal("chrome", {
      contextMenus: {
        removeAll: async () => undefined,
        create(item: chrome.contextMenus.CreateProperties, done: () => void) {
          if (item.parentId !== undefined) {
            expect(menus.has(String(item.parentId))).toBe(true);
          }
          menus.set(String(item.id), item);
          done();
        },
      },
      runtime: {},
    });
    await ensureTabContextMenu();
    for (const scope of ["tab", "group", "window"]) {
      const parent = `htws-pause-${scope}`;
      expect(menus.get(parent)?.contexts).toEqual(["page", "tab"]);
      expect(menus.get(parent)?.title).toBe(
        `Pause auto-offloading for this ${scope}`,
      );
      const items = Array.from(menus.values()).filter(
        (item) => item.parentId === parent,
      );
      expect(items.map((item) => item.title)).toEqual([
        "15 minutes",
        "30 minutes",
        "1 hour",
        "4 hours",
        "24 hours",
        "Until I resume",
        "Resume now",
      ]);
      expect(items.map((item) => getPauseCommand(String(item.id)))).toEqual(
        [15, 30, 60, 240, 1440, "until-resumed", "resume"].map((duration) => ({
          scope,
          duration,
        })),
      );
      expect(
        items.every(
          (item) =>
            item.contexts?.includes("page") && item.contexts.includes("tab"),
        ),
      ).toBe(true);
    }
    expect(getPauseCommand(OFFLOAD_TAB_MENU_ID)).toBeUndefined();
    expect(getPauseCommand("htws-pause-tab-0")).toBeUndefined();
  });

  it("shows the selected-tabs action only for a highlighted multi-selection", async () => {
    const update = vi.fn((_: unknown, __: unknown, callback: () => void) =>
      callback(),
    );
    vi.stubGlobal("chrome", {
      contextMenus: { update },
      runtime: {},
    });

    await updateSelectedTabsContextMenu(2);

    expect(update).toHaveBeenCalledWith(
      "htws-pause-tab",
      { title: "Pause auto-offloading for selected tabs" },
      expect.any(Function),
    );
    expect(update).toHaveBeenCalledWith(
      OFFLOAD_TAB_MENU_ID,
      { visible: false },
      expect.any(Function),
    );
    expect(update).toHaveBeenCalledWith(
      OFFLOAD_SELECTED_TABS_MENU_ID,
      { visible: true },
      expect.any(Function),
    );
    expect(update).toHaveBeenCalledWith(
      NEVER_OFFLOAD_SITE_MENU_ID,
      { title: "Never offload these sites" },
      expect.any(Function),
    );
  });

  it("shows the group action only for a grouped active tab", async () => {
    const update = vi.fn((_: unknown, __: unknown, callback: () => void) =>
      callback(),
    );
    vi.stubGlobal("chrome", {
      contextMenus: { update },
      runtime: {},
    });

    await updateSelectedTabsContextMenu(1, true);

    expect(update).toHaveBeenCalledWith(
      "htws-pause-group",
      { contexts: ["page", "tab"], visible: true },
      expect.any(Function),
    );
    expect(update).toHaveBeenCalledWith(
      OFFLOAD_GROUP_MENU_ID,
      { visible: true },
      expect.any(Function),
    );
  });

  it("keeps a background group's pause on the tab strip when the active page is ungrouped", async () => {
    const update = vi.fn((_: unknown, __: unknown, callback: () => void) =>
      callback(),
    );
    vi.stubGlobal("chrome", { contextMenus: { update }, runtime: {} });
    await updateSelectedTabsContextMenu(1, false, true);
    expect(update).toHaveBeenCalledWith(
      "htws-pause-group",
      { contexts: ["tab"], visible: true },
      expect.any(Function),
    );
    await updateSelectedTabsContextMenu(1, false, false);
    expect(update).toHaveBeenCalledWith(
      "htws-pause-group",
      expect.objectContaining({ visible: false }),
      expect.any(Function),
    );
  });

  it("restores singular commands for a one-tab selection", async () => {
    const update = vi.fn((_: unknown, __: unknown, callback: () => void) =>
      callback(),
    );
    vi.stubGlobal("chrome", {
      contextMenus: { update },
      runtime: {},
    });

    await updateSelectedTabsContextMenu(1);

    expect(update).toHaveBeenCalledWith(
      OFFLOAD_TAB_MENU_ID,
      { visible: true },
      expect.any(Function),
    );
    expect(update).toHaveBeenCalledWith(
      OFFLOAD_SELECTED_TABS_MENU_ID,
      { visible: false },
      expect.any(Function),
    );
    expect(update).toHaveBeenCalledWith(
      NEVER_OFFLOAD_SITE_MENU_ID,
      { title: "Never offload this site" },
      expect.any(Function),
    );
  });
});
