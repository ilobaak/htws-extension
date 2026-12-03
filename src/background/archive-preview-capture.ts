import { isArchivePreview } from "../shared/archive-preview";

const MAX_PREVIEW_EDGE = 512;
const CAPTURE_TIMEOUT_MS = 3_000;

interface LayoutMetrics {
  cssVisualViewport?: {
    pageX: number;
    pageY: number;
    clientWidth: number;
    clientHeight: number;
  };
}

export async function captureArchivePreview(
  tab: chrome.tabs.Tab,
): Promise<string | undefined> {
  if (tab.id === undefined || !tab.url || !/^https?:\/\//i.test(tab.url)) {
    return undefined;
  }
  const target = { tabId: tab.id };
  let attached = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const before = await chrome.tabs.get(tab.id);
    if (
      before.discarded ||
      before.pendingUrl !== undefined ||
      before.url !== tab.url
    ) {
      return undefined;
    }
    await chrome.debugger.attach(target, "1.3");
    attached = true;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error("Snapshot capture timed out.")),
        CAPTURE_TIMEOUT_MS,
      );
    });
    const metrics = (await Promise.race([
      timeout,
      chrome.debugger.sendCommand(target, "Page.getLayoutMetrics"),
    ])) as LayoutMetrics;
    const viewport = metrics.cssVisualViewport;
    if (!viewport || viewport.clientWidth <= 0 || viewport.clientHeight <= 0) {
      return undefined;
    }
    const {
      clientWidth: width,
      clientHeight: height,
      pageX: x,
      pageY: y,
    } = viewport;
    const result = (await Promise.race([
      timeout,
      chrome.debugger.sendCommand(target, "Page.captureScreenshot", {
        format: "jpeg",
        quality: 60,
        fromSurface: true,
        captureBeyondViewport: true,
        clip: {
          x,
          y,
          width,
          height,
          scale: Math.min(1, MAX_PREVIEW_EDGE / Math.max(width, height)),
        },
      }),
    ])) as { data?: string };
    const after = await chrome.tabs.get(tab.id);
    return after.url === tab.url &&
      after.pendingUrl === undefined &&
      isArchivePreview(result.data)
      ? result.data
      : undefined;
  } catch {
    // Restricted or unavailable pages still get their normal restore records.
    return undefined;
  } finally {
    clearTimeout(timer);
    if (attached) await chrome.debugger.detach(target).catch(() => undefined);
  }
}
