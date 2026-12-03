import type { ArchiveSnapshot } from "../background/offload-archive";
import type { WorkerMessage } from "../shared/messages";
import { SNAPSHOT_CAPTURE_KEY } from "../shared/archive-preview";
import { acknowledgeOffloadingBadge } from "../shared/offloading-badge-client";
import "./grid.css";

type RestoreMessage = Extract<
  WorkerMessage,
  { type: `RESTORE_ARCHIVE_${string}` }
>;
type GridEntry = {
  id: string;
  kind: "Tab" | "Window" | "Group" | "Session";
  name: string;
  createdAt: number;
  preview?: string;
  restore: RestoreMessage;
};

const grid = document.querySelector<HTMLUListElement>("#archive-grid")!;
const status = document.querySelector<HTMLParagraphElement>("#grid-status")!;
const capture = document.querySelector<HTMLInputElement>("#capture-snapshots")!;
let refreshGeneration = 0;

capture.addEventListener("change", async () => {
  capture.disabled = true;
  const enabled = capture.checked;
  try {
    await chrome.storage.local.set({ [SNAPSHOT_CAPTURE_KEY]: enabled });
  } catch {
    capture.checked = !enabled;
    status.textContent = "Could not update the snapshot setting.";
  } finally {
    capture.disabled = false;
  }
});

void chrome.storage.local
  .get(SNAPSHOT_CAPTURE_KEY)
  .then((stored) => {
    capture.checked = stored[SNAPSHOT_CAPTURE_KEY] === true;
    capture.disabled = false;
  })
  .catch(() => {
    status.textContent = "Could not load the snapshot setting.";
  });

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes[SNAPSHOT_CAPTURE_KEY]) {
    capture.checked = changes[SNAPSHOT_CAPTURE_KEY].newValue === true;
  }
  if (changes.hibernateArchiveStore) void refresh();
});

void acknowledgeOffloadingBadge();
void refresh();

function entriesFor(snapshot: ArchiveSnapshot): GridEntry[] {
  const entries: GridEntry[] = [];
  for (const tab of snapshot.tabs) {
    entries.push({
      id: `tab:${tab.bookmarkId}`,
      kind: "Tab",
      name: tab.title,
      createdAt: tab.createdAt,
      ...(tab.preview ? { preview: tab.preview } : {}),
      restore: { type: "RESTORE_ARCHIVE_TAB", bookmarkId: tab.bookmarkId },
    });
  }
  for (const window of snapshot.windows) {
    const group = window.entryType === "group";
    const preview = window.tabs[0]?.preview;
    entries.push({
      id: `window:${window.folderId}`,
      kind: group ? "Group" : "Window",
      name: window.name ?? window.tabs[0]?.title ?? window.title,
      createdAt: window.createdAt,
      ...(preview ? { preview } : {}),
      restore: { type: "RESTORE_ARCHIVE_WINDOW", folderId: window.folderId },
    });
  }
  for (const session of snapshot.sessions) {
    const firstTab = session.windows[0]?.tabs[0];
    entries.push({
      id: `session:${session.sessionId}`,
      kind: "Session",
      name: session.name ?? session.title,
      createdAt: session.createdAt,
      ...(firstTab?.preview ? { preview: firstTab.preview } : {}),
      restore: {
        type: "RESTORE_ARCHIVE_SESSION",
        sessionId: session.sessionId,
      },
    });
  }
  const order = new Map(snapshot.entryOrder?.map((id, index) => [id, index]));
  return entries.sort(
    (a, b) =>
      (order.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
        (order.get(b.id) ?? Number.MAX_SAFE_INTEGER) ||
      b.createdAt - a.createdAt,
  );
}

async function refresh(): Promise<void> {
  const generation = ++refreshGeneration;
  try {
    const snapshot = (await chrome.runtime.sendMessage({
      type: "GET_ARCHIVES",
      includePreviews: true,
    } satisfies WorkerMessage)) as ArchiveSnapshot | undefined;
    if (!snapshot || !Array.isArray(snapshot.tabs)) throw new Error();
    if (generation !== refreshGeneration) return;
    const entries = entriesFor(snapshot);
    grid.replaceChildren(...entries.map(createCard));
    status.textContent = entries.length
      ? `${entries.length} saved ${entries.length === 1 ? "entry" : "entries"}`
      : "Offload a tab, window, or session to see it here.";
  } catch {
    if (generation === refreshGeneration) {
      status.textContent = "Could not load the archive. Reload to try again.";
    }
  }
}

function createCard(entry: GridEntry): HTMLLIElement {
  const card = document.createElement("li");
  card.className = "grid-card";
  card.dataset.kind = entry.kind.toLowerCase();

  const preview = document.createElement("div");
  preview.className = "grid-preview";
  if (entry.preview) {
    const image = document.createElement("img");
    image.alt = "";
    image.loading = "lazy";
    image.src = `data:image/jpeg;base64,${entry.preview}`;
    image.addEventListener(
      "error",
      () => {
        preview.textContent = "No snapshot available";
      },
      { once: true },
    );
    preview.append(image);
  } else {
    preview.textContent = "No snapshot available";
  }

  const footer = document.createElement("div");
  footer.className = "grid-card-details";
  const text = document.createElement("div");
  const type = document.createElement("small");
  type.textContent = entry.kind;
  const title = document.createElement("h2");
  title.textContent = entry.name;
  title.title = entry.name;
  text.append(type, title);

  const restore = document.createElement("button");
  restore.type = "button";
  restore.textContent = "Restore";
  restore.setAttribute("aria-label", `Restore ${entry.name}`);
  restore.addEventListener("click", async () => {
    restore.disabled = true;
    try {
      const result = (await chrome.runtime.sendMessage(entry.restore)) as
        { restored?: number; error?: string } | undefined;
      if (!result?.restored) {
        throw new Error(result?.error ?? "The entry could not be restored.");
      }
      await refresh();
    } catch (error) {
      status.textContent =
        error instanceof Error
          ? error.message
          : "The entry could not be restored.";
    } finally {
      restore.disabled = false;
    }
  });
  footer.append(text, restore);
  card.append(preview, footer);
  return card;
}
