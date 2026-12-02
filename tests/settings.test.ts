import { describe, expect, it } from "vitest";

import { DEFAULT_SETTINGS, sanitizeSettings } from "../src/shared/settings";

describe("settings migration", () => {
  it("migrates older partial settings and retains protection choices", () => {
    expect(
      sanitizeSettings({ inactivityMinutes: -1, protectPinned: false }),
    ).toEqual({
      ...DEFAULT_SETTINGS,
      protectPinned: false,
    });
  });

  it("retains legacy automatic offload settings, including Never", () => {
    expect(
      sanitizeSettings({
        autoHibernateMinutes: null,
        autoHibernateUnit: "hours",
        autoHibernateGroupedTabs: "individually",
        autoHibernateIncludeIncognito: true,
        autoHibernateIncludeInternalPages: true,
      }),
    ).toMatchObject({
      autoOffloadMinutes: null,
      autoOffloadUnit: "hours",
      autoOffloadGroupedTabs: "individually",
      autoOffloadIncludeIncognito: true,
      autoOffloadIncludeInternalPages: true,
    });
  });

  it("falls back when stored values are malformed", () => {
    expect(
      sanitizeSettings({
        activityRetentionDays: -14,
        inactivityMinutes: "soon",
      }),
    ).toEqual(DEFAULT_SETTINGS);
  });

  it.each([0, 1, 7, 30, 45, 90, 365, 36_500] as const)(
    "retains the valid %i-day activity setting",
    (activityRetentionDays) => {
      expect(sanitizeSettings({ activityRetentionDays })).toMatchObject({
        activityRetentionDays,
        schemaVersion: 9,
      });
    },
  );

  it.each(["archive", "keep-open", "close-and-log"] as const)(
    "retains the %s internal-page behavior",
    (internalPageBehavior) => {
      expect(sanitizeSettings({ internalPageBehavior })).toMatchObject({
        internalPageBehavior,
        schemaVersion: 9,
      });
    },
  );

  it.each(["archive", "keep-open", "close-and-log"] as const)(
    "retains the %s incognito behavior",
    (incognitoBehavior) => {
      expect(sanitizeSettings({ incognitoBehavior })).toMatchObject({
        incognitoBehavior,
        schemaVersion: 9,
      });
    },
  );

  it.each([-1, 1.5, 36_501, "90", Number.NaN])(
    "rejects the invalid activity retention value %s",
    (activityRetentionDays) => {
      expect(sanitizeSettings({ activityRetentionDays })).toEqual(
        DEFAULT_SETTINGS,
      );
    },
  );

  it.each([null, 1, 15, 60, 120, 1440, 525_600] as const)(
    "retains the valid automatic offloading value %s",
    (autoOffloadMinutes) => {
      expect(sanitizeSettings({ autoOffloadMinutes })).toMatchObject({
        autoOffloadMinutes,
        schemaVersion: 9,
      });
    },
  );

  it.each(["minutes", "hours", "days"] as const)(
    "retains the %s automatic offloading display unit",
    (autoOffloadUnit) => {
      expect(sanitizeSettings({ autoOffloadUnit })).toMatchObject({
        autoOffloadUnit,
        schemaVersion: 9,
      });
    },
  );

  it("retains automatic offloading page-type scope", () => {
    expect(
      sanitizeSettings({
        autoOffloadIncludeIncognito: true,
        autoOffloadIncludeInternalPages: true,
      }),
    ).toMatchObject({
      autoOffloadIncludeIncognito: true,
      autoOffloadIncludeInternalPages: true,
    });
  });

  it.each(["together", "individually"] as const)(
    "retains the %s grouped-tab automatic behavior",
    (autoOffloadGroupedTabs) => {
      expect(sanitizeSettings({ autoOffloadGroupedTabs })).toMatchObject({
        autoOffloadGroupedTabs,
        schemaVersion: 9,
      });
    },
  );

  it("defaults invalid grouped-tab behavior to together", () => {
    expect(
      sanitizeSettings({ autoOffloadGroupedTabs: "sometimes" }),
    ).toMatchObject({ autoOffloadGroupedTabs: "together" });
  });

  it.each([true, false])(
    "retains the %s selected-deletion warning preference",
    (confirmSelectedDeletion) => {
      expect(sanitizeSettings({ confirmSelectedDeletion })).toMatchObject({
        confirmSelectedDeletion,
        schemaVersion: 9,
      });
    },
  );

  it.each([0, -1, 1.5, 525_601, "60", Number.NaN])(
    "rejects the invalid automatic offloading value %s",
    (autoOffloadMinutes) => {
      expect(sanitizeSettings({ autoOffloadMinutes })).toEqual(
        DEFAULT_SETTINGS,
      );
    },
  );
});
