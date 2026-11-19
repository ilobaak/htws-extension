const BADGE_COUNT_KEY = "hibernatedTabsSinceLastView";
const BADGE_BACKGROUND_COLOR = "#2c6eaa";
const BADGE_OVERFLOW_COUNT = 100;

let badgeMutation = Promise.resolve();

export function badgeTextForCount(count: number): string {
  if (count <= 0) return "";
  if (count >= BADGE_OVERFLOW_COUNT) return "99+";
  return String(Math.floor(count));
}

export function initializeHibernationBadge(): Promise<void> {
  return enqueueBadgeMutation(async () => {
    const [persistedCount, legacySessionCount] = await Promise.all([
      loadBadgeCount(chrome.storage.local),
      loadBadgeCount(chrome.storage.session),
    ]);
    const count = persistedCount || legacySessionCount;
    if (persistedCount === 0 && legacySessionCount > 0) {
      await chrome.storage.local.set({ [BADGE_COUNT_KEY]: legacySessionCount });
    }
    await chrome.storage.session.remove(BADGE_COUNT_KEY);
    await renderBadge(count);
  });
}

export function incrementHibernationBadge(archived: number): Promise<void> {
  if (!Number.isFinite(archived) || archived <= 0) return Promise.resolve();
  return enqueueBadgeMutation(async () => {
    const current = await loadBadgeCount(chrome.storage.local);
    const next = Math.min(BADGE_OVERFLOW_COUNT, current + Math.floor(archived));
    await chrome.storage.local.set({ [BADGE_COUNT_KEY]: next });
    await renderBadge(next);
  });
}

export function clearHibernationBadge(): Promise<void> {
  return enqueueBadgeMutation(async () => {
    await Promise.all([
      chrome.storage.local.remove(BADGE_COUNT_KEY),
      chrome.storage.session.remove(BADGE_COUNT_KEY),
    ]);
    await renderBadge(0);
  });
}

function enqueueBadgeMutation(operation: () => Promise<void>): Promise<void> {
  const next = badgeMutation.then(operation, operation);
  badgeMutation = next.catch(() => undefined);
  return next;
}

async function loadBadgeCount(
  storageArea: chrome.storage.StorageArea,
): Promise<number> {
  const stored = await storageArea.get(BADGE_COUNT_KEY);
  const candidate = stored[BADGE_COUNT_KEY];
  if (
    typeof candidate !== "number" ||
    !Number.isFinite(candidate) ||
    candidate <= 0
  )
    return 0;
  return Math.min(BADGE_OVERFLOW_COUNT, Math.floor(candidate));
}

async function renderBadge(count: number): Promise<void> {
  await Promise.all([
    chrome.action.setBadgeBackgroundColor({ color: BADGE_BACKGROUND_COLOR }),
    chrome.action.setBadgeText({ text: badgeTextForCount(count) }),
  ]);
}
