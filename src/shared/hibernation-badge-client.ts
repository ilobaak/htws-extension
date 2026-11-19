export async function acknowledgeHibernationBadge(): Promise<void> {
  try {
    await chrome.runtime.sendMessage({ type: "CLEAR_HIBERNATION_BADGE" });
  } catch {
    // Viewing the extension must remain usable if the worker is restarting.
  }
}
