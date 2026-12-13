import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OffloadPauses } from "../src/background/offload-pauses";
import { planAutoOffloadBatches } from "../src/core/auto-offload";
import { DEFAULT_SETTINGS } from "../src/shared/settings";

const NOW = 1_800_000_000_000;
const tab = { id: 9, groupId: 8, windowId: 7 };
const other = { id: 10, groupId: -1, windowId: 7 };

describe("pauses for automatic offloading", () => {
  let pauses: OffloadPauses;
  let highlighted: (typeof tab)[];

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    highlighted = [tab];
    let stored: Record<string, unknown> = {};
    vi.stubGlobal("chrome", {
      storage: {
        session: {
          get: async () => structuredClone(stored),
          set: async (items: Record<string, unknown>) => {
            stored = structuredClone(items);
          },
        },
      },
      tabs: { query: async () => highlighted, get: async () => highlighted[0] },
    });
    pauses = new OffloadPauses();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("expires at the deadline across worker restarts", async () => {
    await pauses.apply({ scope: "tab", duration: 15 }, tab);
    pauses = new OffloadPauses();
    vi.advanceTimersByTime(15 * 60_000 - 1);
    expect(await pauses.covers([tab])).toBe(true);
    vi.advanceTimersByTime(1);
    expect(await pauses.covers([tab])).toBe(false);
  });

  it("reports each applicable pause and replaces only the chosen deadline", async () => {
    await pauses.apply({ scope: "group", duration: 30 }, tab);
    await pauses.apply({ scope: "tab", duration: "until-resumed" }, tab);
    await pauses.apply({ scope: "window", duration: 240 }, tab);
    await pauses.apply({ scope: "group", duration: 60 }, tab);
    expect(await pauses.forTab(tab)).toEqual([
      { scope: "tab", until: null },
      { scope: "group", until: NOW + 3_600_000 },
      { scope: "window", until: NOW + 14_400_000 },
    ]);
    vi.advanceTimersByTime(14_400_000);
    expect(await pauses.forTab(tab)).toEqual([{ scope: "tab", until: null }]);
    expect(await pauses.forTab(other)).toEqual([]);
  });

  it("recovers after a failed write without reporting an unsaved pause", async () => {
    vi.spyOn(chrome.storage.session, "set").mockRejectedValueOnce(
      new Error("write failed"),
    );
    await expect(
      pauses.apply({ scope: "window", duration: 60 }, tab),
    ).rejects.toThrow();
    await pauses.apply({ scope: "tab", duration: 15 }, tab);
    expect(await pauses.covers([tab])).toBe(true);
    expect(await pauses.covers([other])).toBe(false);
  });

  it("keeps the paused group and window independent through moves and resumes", async () => {
    await Promise.all([
      pauses.apply({ scope: "group", duration: "until-resumed" }, tab),
      pauses.apply({ scope: "window", duration: 60 }, tab),
    ]);
    expect(await pauses.covers([other])).toBe(true);
    expect(await pauses.covers([{ ...other, windowId: 8 }])).toBe(false);
    await pauses.apply({ scope: "window", duration: "resume" }, tab);
    expect(await pauses.covers([other])).toBe(false);
    vi.advanceTimersByTime(10 * 24 * 60 * 60_000);
    const joined = { ...other, groupId: tab.groupId };
    expect(await pauses.covers([joined])).toBe(true);
    await pauses.apply({ scope: "group", duration: "resume" }, joined);
    expect(await pauses.covers([tab])).toBe(false);
  });

  it("honors a highlighted selection only when it includes the clicked tab", async () => {
    highlighted = [tab, other];
    const background = { ...other, id: 11 };
    await pauses.apply({ scope: "tab", duration: 30 }, background);
    expect(await pauses.covers([tab, other])).toBe(false);
    expect(await pauses.covers([background])).toBe(true);
    await pauses.apply({ scope: "tab", duration: 15 }, other);
    expect(await pauses.covers([tab])).toBe(true);
    expect(await pauses.covers([other])).toBe(true);
    highlighted = [other];
    await pauses.apply({ scope: "tab", duration: "resume" }, other);
    expect(await pauses.covers([other])).toBe(false);
    expect(await pauses.covers([tab])).toBe(true);
  });

  it("ignores an ungrouped click and removes stale targets on close or replacement", async () => {
    await pauses.apply({ scope: "group", duration: "until-resumed" }, other);
    expect(await pauses.covers([other])).toBe(false);
    await pauses.apply({ scope: "tab", duration: "until-resumed" }, tab);
    await pauses.remove("tab", tab.id, other.id);
    expect(await pauses.covers([tab])).toBe(false);
    expect(await pauses.covers([other])).toBe(true);
    for (const scope of ["tab", "group", "window"] as const) {
      await pauses.apply({ scope, duration: "until-resumed" }, tab);
      await pauses.remove(
        scope,
        { tab: tab.id, group: tab.groupId, window: tab.windowId }[scope],
      );
    }
    await pauses.remove("tab", other.id);
    expect(await new OffloadPauses().covers([tab, other])).toBe(false);
  });

  it("checks live membership for tabs moving into a paused window or group during a scan", async () => {
    await pauses.apply({ scope: "group", duration: 15 }, tab);
    highlighted = [other];
    expect(await pauses.skipPendingBatch([other], false)).toBe(false);
    highlighted = [{ ...other, groupId: tab.groupId }];
    expect(await pauses.skipPendingBatch([other], false)).toBe(true);
    await pauses.apply({ scope: "window", duration: 30 }, tab);
    highlighted = [other];
    expect(
      await pauses.skipPendingBatch([{ ...other, windowId: 100 }], false),
    ).toBe(true);
    highlighted = [tab, other];
    expect(await pauses.skipPendingBatch([tab], true)).toBe(true);
  });

  it("blocks pending batches as a unit and leaves unrelated individual tabs eligible", async () => {
    const members = [tab, { ...other, groupId: tab.groupId }].map(
      (item, index): chrome.tabs.Tab => ({
        ...item,
        active: false,
        autoDiscardable: true,
        discarded: false,
        frozen: false,
        highlighted: false,
        incognito: false,
        index,
        lastAccessed: NOW - 60 * 60_000,
        pinned: false,
        selected: false,
        splitViewId: -1,
        url: "https://example.com/",
      }),
    );
    const together = planAutoOffloadBatches(members, DEFAULT_SETTINGS, NOW);
    const individual = planAutoOffloadBatches(
      members,
      { ...DEFAULT_SETTINGS, autoOffloadGroupedTabs: "individually" },
      NOW,
    );
    await pauses.apply({ scope: "tab", duration: 60 }, tab);
    expect(
      await Promise.all(together.map((batch) => pauses.covers(batch))),
    ).toEqual([true]);
    expect(
      await Promise.all(individual.map((batch) => pauses.covers(batch))),
    ).toEqual([true, false]);
  });
});
