import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  badgeTextForCount,
  clearOffloadingBadge,
  incrementOffloadingBadge,
  initializeOffloadingBadge,
} from "../src/background/offloading-badge";

describe("offloading toolbar badge", () => {
  let badgeText = "";
  let legacySessionCount: number | undefined;
  let storedCount: number | undefined;

  beforeEach(() => {
    badgeText = "";
    legacySessionCount = undefined;
    storedCount = undefined;
    vi.stubGlobal("chrome", {
      action: {
        setBadgeBackgroundColor: vi.fn(async () => undefined),
        setBadgeText: vi.fn(async ({ text }: { text: string }) => {
          badgeText = text;
        }),
      },
      storage: {
        local: {
          get: vi.fn(async () => ({
            ...(storedCount === undefined
              ? {}
              : { hibernatedTabsSinceLastView: storedCount }),
          })),
          remove: vi.fn(async () => {
            storedCount = undefined;
          }),
          set: vi.fn(
            async (values: { hibernatedTabsSinceLastView: number }) => {
              storedCount = values.hibernatedTabsSinceLastView;
            },
          ),
        },
        session: {
          get: vi.fn(async () => ({
            ...(legacySessionCount === undefined
              ? {}
              : { hibernatedTabsSinceLastView: legacySessionCount }),
          })),
          remove: vi.fn(async () => {
            legacySessionCount = undefined;
          }),
        },
      },
    });
  });

  it.each([
    [0, ""],
    [1, "1"],
    [42, "42"],
    [99, "99"],
    [100, "99+"],
    [500, "99+"],
  ])("formats %i as %s", (count, expected) => {
    expect(badgeTextForCount(count)).toBe(expected);
  });

  it("accumulates successful archived tabs and caps overflow", async () => {
    await incrementOffloadingBadge(4);
    await incrementOffloadingBadge(95);
    expect(storedCount).toBe(99);
    expect(badgeText).toBe("99");

    await incrementOffloadingBadge(1);
    expect(storedCount).toBe(100);
    expect(badgeText).toBe("99+");

    await incrementOffloadingBadge(50);
    expect(storedCount).toBe(100);
    expect(badgeText).toBe("99+");
  });

  it("does not count failed or empty archive results", async () => {
    await incrementOffloadingBadge(0);
    await incrementOffloadingBadge(-1);
    await incrementOffloadingBadge(Number.NaN);
    expect(storedCount).toBeUndefined();
    expect(badgeText).toBe("");
  });

  it("restores the durable count after a browser restart", async () => {
    storedCount = 12;
    await initializeOffloadingBadge();
    expect(badgeText).toBe("12");
  });

  it("migrates the former session-only count to durable storage", async () => {
    legacySessionCount = 7;
    await initializeOffloadingBadge();
    expect(storedCount).toBe(7);
    expect(legacySessionCount).toBeUndefined();
    expect(badgeText).toBe("7");
  });

  it("clears the durable count, legacy count, and toolbar badge", async () => {
    await incrementOffloadingBadge(8);
    legacySessionCount = 3;
    await clearOffloadingBadge();
    expect(storedCount).toBeUndefined();
    expect(legacySessionCount).toBeUndefined();
    expect(badgeText).toBe("");
  });
});
