export type ActivityRetentionDays = number;
export type AutoOffloadMinutes = number | null;
export type AutoOffloadGroupedTabs = "individually" | "together";
export type AutoOffloadUnit = "minutes" | "hours" | "days";
export type TabBehavior = "archive" | "close-and-log" | "keep-open";
export type InternalPageBehavior = TabBehavior;
export type IncognitoBehavior = TabBehavior;

export interface Settings {
  activityRetentionDays: ActivityRetentionDays;
  autoOffloadGroupedTabs: AutoOffloadGroupedTabs;
  autoOffloadIncludeIncognito: boolean;
  autoOffloadIncludeInternalPages: boolean;
  autoOffloadMinutes: AutoOffloadMinutes;
  autoOffloadUnit: AutoOffloadUnit;
  confirmSelectedDeletion: boolean;
  incognitoBehavior: IncognitoBehavior;
  internalPageBehavior: InternalPageBehavior;
  protectAudible: boolean;
  protectModifiedFields: boolean;
  protectPinned: boolean;
  protectPlayingMedia: boolean;
  schemaVersion: 9;
}

export const DEFAULT_SETTINGS: Settings = {
  activityRetentionDays: 90,
  autoOffloadGroupedTabs: "together",
  autoOffloadIncludeIncognito: false,
  autoOffloadIncludeInternalPages: false,
  autoOffloadMinutes: 60,
  autoOffloadUnit: "minutes",
  confirmSelectedDeletion: true,
  incognitoBehavior: "keep-open",
  internalPageBehavior: "archive",
  protectAudible: true,
  protectModifiedFields: true,
  protectPinned: true,
  protectPlayingMedia: true,
  schemaVersion: 9,
};

const SETTINGS_KEY = "settings";

export async function loadSettings(): Promise<Settings> {
  const stored = await chrome.storage.sync.get(SETTINGS_KEY);
  const candidate = stored[SETTINGS_KEY] as Partial<Settings> | undefined;

  return sanitizeSettings(candidate);
}

export async function saveSettings(settings: Settings): Promise<void> {
  const {
    autoOffloadGroupedTabs,
    autoOffloadIncludeIncognito,
    autoOffloadIncludeInternalPages,
    autoOffloadMinutes,
    autoOffloadUnit,
    ...shared
  } = sanitizeSettings(settings);
  // Keep synchronized settings readable by older installations.
  await chrome.storage.sync.set({
    [SETTINGS_KEY]: {
      ...shared,
      autoHibernateGroupedTabs: autoOffloadGroupedTabs,
      autoHibernateIncludeIncognito: autoOffloadIncludeIncognito,
      autoHibernateIncludeInternalPages: autoOffloadIncludeInternalPages,
      autoHibernateMinutes: autoOffloadMinutes,
      autoHibernateUnit: autoOffloadUnit,
    },
  });
}

export function sanitizeSettings(value: unknown): Settings {
  const raw =
    typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : {};
  const candidate = {
    ...raw,
    autoOffloadGroupedTabs:
      raw.autoOffloadGroupedTabs ?? raw.autoHibernateGroupedTabs,
    autoOffloadIncludeIncognito:
      raw.autoOffloadIncludeIncognito ?? raw.autoHibernateIncludeIncognito,
    autoOffloadIncludeInternalPages:
      raw.autoOffloadIncludeInternalPages ??
      raw.autoHibernateIncludeInternalPages,
    autoOffloadMinutes: Object.hasOwn(raw, "autoOffloadMinutes")
      ? raw.autoOffloadMinutes
      : raw.autoHibernateMinutes,
    autoOffloadUnit: raw.autoOffloadUnit ?? raw.autoHibernateUnit,
  } as Partial<Settings>;
  return {
    activityRetentionDays: retentionOrDefault(
      candidate.activityRetentionDays,
      DEFAULT_SETTINGS.activityRetentionDays,
    ),
    autoOffloadGroupedTabs:
      candidate.autoOffloadGroupedTabs === "individually" ||
      candidate.autoOffloadGroupedTabs === "together"
        ? candidate.autoOffloadGroupedTabs
        : DEFAULT_SETTINGS.autoOffloadGroupedTabs,
    autoOffloadIncludeIncognito: booleanOrDefault(
      candidate.autoOffloadIncludeIncognito,
      DEFAULT_SETTINGS.autoOffloadIncludeIncognito,
    ),
    autoOffloadIncludeInternalPages: booleanOrDefault(
      candidate.autoOffloadIncludeInternalPages,
      DEFAULT_SETTINGS.autoOffloadIncludeInternalPages,
    ),
    autoOffloadMinutes: autoOffloadMinutesOrDefault(
      candidate.autoOffloadMinutes,
      DEFAULT_SETTINGS.autoOffloadMinutes,
    ),
    autoOffloadUnit: autoOffloadUnitOrDefault(
      candidate.autoOffloadUnit,
      DEFAULT_SETTINGS.autoOffloadUnit,
    ),
    confirmSelectedDeletion: booleanOrDefault(
      candidate.confirmSelectedDeletion,
      DEFAULT_SETTINGS.confirmSelectedDeletion,
    ),
    incognitoBehavior: behaviorOrDefault(
      candidate.incognitoBehavior,
      DEFAULT_SETTINGS.incognitoBehavior,
    ),
    internalPageBehavior: behaviorOrDefault(
      candidate.internalPageBehavior,
      DEFAULT_SETTINGS.internalPageBehavior,
    ),
    protectAudible: booleanOrDefault(
      candidate.protectAudible,
      DEFAULT_SETTINGS.protectAudible,
    ),
    protectModifiedFields: booleanOrDefault(
      candidate.protectModifiedFields,
      DEFAULT_SETTINGS.protectModifiedFields,
    ),
    protectPinned: booleanOrDefault(
      candidate.protectPinned,
      DEFAULT_SETTINGS.protectPinned,
    ),
    protectPlayingMedia: booleanOrDefault(
      candidate.protectPlayingMedia,
      DEFAULT_SETTINGS.protectPlayingMedia,
    ),
    schemaVersion: 9,
  };
}

function autoOffloadMinutesOrDefault(
  value: unknown,
  fallback: AutoOffloadMinutes,
): AutoOffloadMinutes {
  return isAutoOffloadMinutes(value) ? value : fallback;
}

function autoOffloadUnitOrDefault(
  value: unknown,
  fallback: AutoOffloadUnit,
): AutoOffloadUnit {
  return value === "minutes" || value === "hours" || value === "days"
    ? value
    : fallback;
}

export function isAutoOffloadMinutes(
  value: unknown,
): value is AutoOffloadMinutes {
  return (
    value === null ||
    (typeof value === "number" &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= 525_600)
  );
}

function behaviorOrDefault(value: unknown, fallback: TabBehavior): TabBehavior {
  return value === "archive" ||
    value === "close-and-log" ||
    value === "keep-open"
    ? value
    : fallback;
}

function retentionOrDefault(
  value: unknown,
  fallback: ActivityRetentionDays,
): ActivityRetentionDays {
  return isActivityRetentionDays(value) ? value : fallback;
}

export function isActivityRetentionDays(
  value: unknown,
): value is ActivityRetentionDays {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 36_500
  );
}

function booleanOrDefault(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}
