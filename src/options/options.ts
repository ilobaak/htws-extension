import "./options.css";

import {
  DEFAULT_SETTINGS,
  isAutoOffloadMinutes,
  isActivityRetentionDays,
  loadSettings,
  saveSettings,
  type Settings,
} from "../shared/settings";
import {
  createRule,
  EMPTY_SITE_RULES,
  loadSiteRules,
  saveSiteRules,
  type SiteRule,
  type SiteRuleMatchType,
} from "../shared/site-rules";
import {
  createSiteRuleExport,
  mergeSiteRuleExport,
} from "../shared/site-rule-transfer";
import { downloadJson, readJsonFile } from "../shared/json-file";

const protectAudible = getElement<HTMLInputElement>("protect-audible");
const protectFields = getElement<HTMLInputElement>("protect-fields");
const protectMedia = getElement<HTMLInputElement>("protect-media");
const protectPinned = getElement<HTMLInputElement>("protect-pinned");
const autoOffloadedelay = getElement<HTMLSelectElement>("auto-offload-delay");
const autoOffloadCustomControl = getElement<HTMLElement>(
  "auto-offload-custom-control",
);
const autoOffloadCustom = getElement<HTMLInputElement>("auto-offload-custom");
const autoOffloadUnit = getElement<HTMLSelectElement>("auto-offload-unit");
const autoOffloadInternal = getElement<HTMLInputElement>(
  "auto-offload-internal",
);
const autoOffloadIncognito = getElement<HTMLInputElement>(
  "auto-offload-incognito",
);
const autoOffloadGroupedTabs = getElement<HTMLSelectElement>(
  "auto-offload-grouped-tabs",
);
const autoOffloadGroupedTabsHelp = getElement<HTMLElement>(
  "auto-offload-grouped-tabs-help",
);
const internalPageBehavior = getElement<HTMLSelectElement>(
  "internal-page-behavior",
);
const internalPageBehaviorHelp = getElement<HTMLElement>(
  "internal-page-behavior-help",
);
const incognitoBehavior = getElement<HTMLSelectElement>("incognito-behavior");
const incognitoBehaviorHelp = getElement<HTMLElement>(
  "incognito-behavior-help",
);
const confirmSelectedDeletion = getElement<HTMLInputElement>(
  "confirm-selected-deletion",
);
const activityRetention = getElement<HTMLSelectElement>("activity-retention");
const customRetentionControl = getElement<HTMLElement>(
  "custom-retention-control",
);
const customRetention = getElement<HTMLInputElement>(
  "activity-retention-custom",
);
const saveStatus = getElement<HTMLParagraphElement>("save-status");
const accessStatus = getElement<HTMLElement>("access-status");
const grantAccess = getElement<HTMLButtonElement>("grant-access");
const revokeAccess = getElement<HTMLButtonElement>("revoke-access");
const ruleForm = getElement<HTMLFormElement>("rule-form");
const rulePattern = getElement<HTMLInputElement>("rule-pattern");
const ruleType = getElement<HTMLSelectElement>("rule-type");
const ruleList = getElement<HTMLUListElement>("rule-list");
const ruleStatus = getElement<HTMLParagraphElement>("rule-status");
const exportSiteRules = getElement<HTMLButtonElement>("export-site-rules");
const importSiteRules = getElement<HTMLButtonElement>("import-site-rules");
const siteRuleImportFile = getElement<HTMLInputElement>(
  "site-rule-import-file",
);
const reset = getElement<HTMLButtonElement>("reset-settings");

let rules: SiteRule[] = [];
let settingsSaveTimer: number | undefined;
const retentionPresets = new Set([0, 1, 7, 30, 90, 365]);
const autoOffloadPresets = new Set([15, 30, 60, 120, 1440]);
const autoOffloadUnitMinutes = { days: 1440, hours: 60, minutes: 1 } as const;

ruleForm.addEventListener("submit", (event) => {
  event.preventDefault();
  void addRule();
});
exportSiteRules.addEventListener("click", exportRules);
importSiteRules.addEventListener("click", () => siteRuleImportFile.click());
siteRuleImportFile.addEventListener("change", () => void importRules());

grantAccess.addEventListener("click", () => void requestAllSiteAccess());
revokeAccess.addEventListener("click", () => void revokeAllSiteAccess());
reset.addEventListener("click", () => void resetAll());
for (const input of [
  autoOffloadIncognito,
  autoOffloadInternal,
  confirmSelectedDeletion,
  protectAudible,
  protectFields,
  protectMedia,
  protectPinned,
]) {
  input.addEventListener("change", () => scheduleSettingsSave());
}
autoOffloadGroupedTabs.addEventListener("change", () => {
  renderAutoOffloadGroupedTabsHelp();
  scheduleSettingsSave();
});
autoOffloadedelay.addEventListener("change", () => {
  renderCustomAutoOffload();
  if (autoOffloadedelay.value === "custom") autoOffloadCustom.focus();
  else scheduleSettingsSave();
});
autoOffloadCustom.addEventListener("input", () => scheduleSettingsSave(400));
autoOffloadCustom.addEventListener("change", () => {
  if (Number(autoOffloadCustom.value) < 1) {
    autoOffloadCustom.value = "1";
  }
  scheduleSettingsSave();
});
autoOffloadUnit.addEventListener("change", () => {
  renderCustomAutoOffload();
  scheduleSettingsSave();
});
activityRetention.addEventListener("change", () => {
  renderCustomRetention();
  if (activityRetention.value === "custom") customRetention.focus();
  else scheduleSettingsSave();
});
internalPageBehavior.addEventListener("change", () => {
  renderInternalPageBehaviorHelp();
  scheduleSettingsSave();
});
incognitoBehavior.addEventListener("change", () => {
  renderIncognitoBehaviorHelp();
  scheduleSettingsSave();
});
customRetention.addEventListener("input", () => scheduleSettingsSave(400));
customRetention.addEventListener("change", () => scheduleSettingsSave());

void initialize();

async function initialize(): Promise<void> {
  const [settings, store] = await Promise.all([
    loadSettings(),
    loadSiteRules(),
  ]);
  protectAudible.checked = settings.protectAudible;
  protectFields.checked = settings.protectModifiedFields;
  protectMedia.checked = settings.protectPlayingMedia;
  protectPinned.checked = settings.protectPinned;
  autoOffloadIncognito.checked = settings.autoOffloadIncludeIncognito;
  autoOffloadInternal.checked = settings.autoOffloadIncludeInternalPages;
  autoOffloadGroupedTabs.value = settings.autoOffloadGroupedTabs;
  confirmSelectedDeletion.checked = settings.confirmSelectedDeletion;
  renderAutoOffloadGroupedTabsHelp();
  if (settings.autoOffloadMinutes === null) {
    autoOffloadedelay.value = "never";
  } else if (autoOffloadPresets.has(settings.autoOffloadMinutes)) {
    autoOffloadedelay.value = String(settings.autoOffloadMinutes);
  } else {
    autoOffloadedelay.value = "custom";
    const unit = compatibleAutoOffloadUnit(
      settings.autoOffloadMinutes,
      settings.autoOffloadUnit,
    );
    autoOffloadUnit.value = unit;
    autoOffloadCustom.value = String(
      settings.autoOffloadMinutes / autoOffloadUnitMinutes[unit],
    );
  }
  renderCustomAutoOffload();
  internalPageBehavior.value = settings.internalPageBehavior;
  incognitoBehavior.value = settings.incognitoBehavior;
  renderInternalPageBehaviorHelp();
  renderIncognitoBehaviorHelp();
  if (retentionPresets.has(settings.activityRetentionDays)) {
    activityRetention.value = String(settings.activityRetentionDays);
  } else {
    activityRetention.value = "custom";
    customRetention.value = String(settings.activityRetentionDays);
  }
  renderCustomRetention();
  rules = store.rules;
  renderRules();
  await renderAccess();
}

async function persistSettings(): Promise<void> {
  const autoOffloadMinutes = getAutoOffloadMinutes();
  if (!isAutoOffloadMinutes(autoOffloadMinutes)) {
    showStatus(
      saveStatus,
      "Enter a whole automatic-offloading time from 1 minute to 365 days.",
      true,
    );
    autoOffloadCustom.focus();
    return;
  }
  const activityRetentionDays =
    activityRetention.value === "custom"
      ? Number(customRetention.value)
      : Number(activityRetention.value);
  if (!isActivityRetentionDays(activityRetentionDays)) {
    showStatus(
      saveStatus,
      "Enter a whole number of days from 1 to 36,500.",
      true,
    );
    customRetention.focus();
    return;
  }
  const settings: Settings = {
    activityRetentionDays,
    autoOffloadGroupedTabs:
      autoOffloadGroupedTabs.value as Settings["autoOffloadGroupedTabs"],
    autoOffloadIncludeIncognito: autoOffloadIncognito.checked,
    autoOffloadIncludeInternalPages: autoOffloadInternal.checked,
    autoOffloadMinutes,
    autoOffloadUnit: autoOffloadUnit.value as Settings["autoOffloadUnit"],
    confirmSelectedDeletion: confirmSelectedDeletion.checked,
    incognitoBehavior: incognitoBehavior.value as Settings["incognitoBehavior"],
    internalPageBehavior:
      internalPageBehavior.value as Settings["internalPageBehavior"],
    protectAudible: protectAudible.checked,
    protectModifiedFields: protectFields.checked,
    protectPinned: protectPinned.checked,
    protectPlayingMedia: protectMedia.checked,
    schemaVersion: 9,
  };
  await saveSettings(settings);
  await chrome.runtime.sendMessage({ type: "PRUNE_ACTIVITY_LOG" });
  showStatus(saveStatus, "Settings saved.");
}

function renderInternalPageBehaviorHelp(): void {
  internalPageBehaviorHelp.textContent =
    internalPageBehavior.value === "archive"
      ? "Saved locally with restore controls. Bookmark controls are hidden."
      : internalPageBehavior.value === "keep-open"
        ? "Left open and identified in the Activity log."
        : "Closed and recorded in Activity without a restorable archive entry.";
}

function renderAutoOffloadGroupedTabsHelp(): void {
  autoOffloadGroupedTabsHelp.textContent =
    autoOffloadGroupedTabs.value === "individually"
      ? "Individually applies the inactivity and protection checks to each grouped tab separately. The group name, color, collapsed state, order, and membership of grouped tabs are preserved."
      : "Waits until every tab in the group is inactive and unprotected to offload. The group name, color, collapsed state, order, and membership of grouped tabs are preserved.";
}

function renderIncognitoBehaviorHelp(): void {
  incognitoBehaviorHelp.textContent =
    incognitoBehavior.value === "archive"
      ? "URLs and titles persist in local extension storage shared with the regular profile. Restores open private windows."
      : incognitoBehavior.value === "keep-open"
        ? "Left open. Enable Allow in Incognito on the extension details page before private tabs can be detected."
        : "Closed and recorded in Activity without a restorable archive entry. Activity is stored locally outside the private session.";
}

function scheduleSettingsSave(delay = 120): void {
  if (settingsSaveTimer !== undefined) window.clearTimeout(settingsSaveTimer);
  settingsSaveTimer = window.setTimeout(() => {
    settingsSaveTimer = undefined;
    void persistSettings();
  }, delay);
}

function renderCustomRetention(): void {
  const custom = activityRetention.value === "custom";
  customRetentionControl.hidden = !custom;
  customRetention.disabled = !custom;
  customRetention.required = custom;
  if (custom && customRetention.value === "") customRetention.value = "90";
}

function renderCustomAutoOffload(): void {
  const custom = autoOffloadedelay.value === "custom";
  autoOffloadCustomControl.hidden = !custom;
  autoOffloadCustom.disabled = !custom;
  autoOffloadCustom.required = custom;
  autoOffloadUnit.disabled = !custom;
  if (custom && autoOffloadCustom.value === "") {
    autoOffloadCustom.value = "60";
    autoOffloadUnit.value = "minutes";
  }
  const unit = autoOffloadUnit.value as Settings["autoOffloadUnit"];
  autoOffloadCustom.max = String(525_600 / autoOffloadUnitMinutes[unit]);
}

function getAutoOffloadMinutes(): number | null {
  if (autoOffloadedelay.value === "never") return null;
  if (autoOffloadedelay.value !== "custom") {
    return Number(autoOffloadedelay.value);
  }
  const value = Number(autoOffloadCustom.value);
  const unit = autoOffloadUnit.value as Settings["autoOffloadUnit"];
  if (!Number.isInteger(value)) return Number.NaN;
  return value * autoOffloadUnitMinutes[unit];
}

function compatibleAutoOffloadUnit(
  minutes: number,
  preferred: Settings["autoOffloadUnit"],
): Settings["autoOffloadUnit"] {
  return minutes % autoOffloadUnitMinutes[preferred] === 0
    ? preferred
    : "minutes";
}

async function addRule(): Promise<void> {
  try {
    const rule = createRule(
      rulePattern.value,
      ruleType.value as SiteRuleMatchType,
    );
    rules = [...rules, rule];
    await saveSiteRules({ rules, schemaVersion: 1 });
    rulePattern.value = "";
    renderRules();
    showStatus(ruleStatus, "Site rule added.");
  } catch (error) {
    showStatus(
      ruleStatus,
      error instanceof Error ? error.message : "The site rule is invalid.",
      true,
    );
  }
}

function renderRules(): void {
  ruleList.replaceChildren();
  if (rules.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty-rule";
    empty.textContent =
      "No exclusions yet. Add sites that should always stay loaded.";
    ruleList.append(empty);
    return;
  }

  for (const rule of rules) {
    const item = document.createElement("li");
    const copy = document.createElement("span");
    const pattern = document.createElement("strong");
    const type = document.createElement("small");
    const remove = document.createElement("button");
    pattern.textContent = rule.pattern;
    type.textContent = rule.matchType.replace("-", " ");
    copy.append(pattern, type);
    remove.type = "button";
    remove.textContent = "Remove";
    remove.title = `Remove ${rule.pattern} from the never-offload list`;
    remove.addEventListener("click", () => void removeRule(rule.id));
    item.append(copy, remove);
    ruleList.append(item);
  }
}

async function removeRule(id: string): Promise<void> {
  rules = rules.filter((rule) => rule.id !== id);
  await saveSiteRules({ rules, schemaVersion: 1 });
  renderRules();
  showStatus(ruleStatus, "Site rule removed.");
}

function exportRules(): void {
  downloadJson(
    createSiteRuleExport({ rules, schemaVersion: 1 }),
    "tab-offloader-site-rules",
  );
  showStatus(
    ruleStatus,
    `Exported ${rules.length} site rule${rules.length === 1 ? "" : "s"}.`,
  );
}

async function importRules(): Promise<void> {
  const file = siteRuleImportFile.files?.[0];
  if (file === undefined) return;
  importSiteRules.disabled = true;
  try {
    const result = mergeSiteRuleExport(
      { rules, schemaVersion: 1 },
      await readJsonFile(file),
    );
    await saveSiteRules(result.store);
    rules = result.store.rules;
    renderRules();
    showStatus(
      ruleStatus,
      `Imported ${result.importedRules} site rule${result.importedRules === 1 ? "" : "s"}. ${result.skippedDuplicates} duplicate${result.skippedDuplicates === 1 ? " was" : "s were"} skipped.`,
    );
  } catch (error) {
    showStatus(
      ruleStatus,
      error instanceof Error
        ? error.message
        : "The site rules could not be imported.",
      true,
    );
  } finally {
    siteRuleImportFile.value = "";
    importSiteRules.disabled = false;
  }
}

async function requestAllSiteAccess(): Promise<void> {
  const granted = await chrome.permissions.request({
    origins: ["http://*/*", "https://*/*"],
  });
  showStatus(
    saveStatus,
    granted
      ? "Full page protection enabled."
      : "Website access was not granted.",
    !granted,
  );
  await renderAccess();
}

async function revokeAllSiteAccess(): Promise<void> {
  const permissions = await chrome.permissions.getAll();
  const origins = permissions.origins ?? [];
  if (origins.length > 0) {
    await chrome.permissions.remove({ origins });
  }
  showStatus(saveStatus, "Website access removed.");
  await renderAccess();
}

async function renderAccess(): Promise<void> {
  const permissions = await chrome.permissions.getAll();
  const origins = permissions.origins ?? [];
  const allSites =
    origins.includes("<all_urls>") ||
    (origins.includes("http://*/*") && origins.includes("https://*/*"));
  accessStatus.textContent = allSites
    ? "Full protection: page media and modified fields are observable."
    : origins.length > 0
      ? "Partial protection: only selected sites are observable."
      : "Basic protection: browser-visible signals only.";
  grantAccess.hidden = allSites;
  revokeAccess.hidden = !allSites;
}

async function resetAll(): Promise<void> {
  if (settingsSaveTimer !== undefined) window.clearTimeout(settingsSaveTimer);
  settingsSaveTimer = undefined;
  await Promise.all([
    saveSettings(DEFAULT_SETTINGS),
    saveSiteRules(EMPTY_SITE_RULES),
  ]);
  await chrome.runtime.sendMessage({ type: "PRUNE_ACTIVITY_LOG" });
  rules = [];
  await initialize();
  showStatus(saveStatus, "Defaults restored.");
}

function showStatus(
  element: HTMLElement,
  message: string,
  error = false,
): void {
  element.textContent = message;
  element.classList.toggle("error", error);
  window.setTimeout(() => {
    if (element.textContent === message) element.textContent = "";
  }, 3000);
}

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) throw new Error(`Missing #${id}`);
  return element as T;
}
