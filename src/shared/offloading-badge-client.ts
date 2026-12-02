export async function acknowledgeOffloadingBadge(): Promise<void> {
  try {
    await chrome.runtime.sendMessage({ type: "CLEAR_OFFLOADING_BADGE" });
  } catch {
    // Viewing the extension must remain usable if the worker is restarting.
  }
}
