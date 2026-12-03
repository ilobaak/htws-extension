import { sessionChildren } from "../shared/archive-session";
import type { ArchiveSnapshot } from "../background/offload-archive";
import type { WorkerMessage } from "../shared/messages";
import { SNAPSHOT_CAPTURE_KEY } from "../shared/archive-preview";
import { acknowledgeOffloadingBadge } from "../shared/offloading-badge-client";
import "./grid.css";

type RestoreMessage = Extract<
  WorkerMessage,
  { type: `RESTORE_ARCHIVE_${string}` }
>;
const entryKinds = ["Tab", "Group", "Window", "Session"] as const;
type EntryKind = (typeof entryKinds)[number];
type GridEntry = {
  kind: EntryKind;
  domain: string;
  name: string;
  createdAt: number;
  preview?: string;
  restore: RestoreMessage;
};

const grid = document.querySelector<HTMLDivElement>("#archive-grid")!;
const sort = document.querySelector<HTMLSelectElement>("#grid-sort")!;
const groupByType =
  document.querySelector<HTMLInputElement>("#grid-group-type")!;
const alphabetic = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});
const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});
let cards: { entry: GridEntry; element: HTMLLIElement }[] = [];
const status = document.querySelector<HTMLParagraphElement>("#grid-status")!;
const capture = document.querySelector<HTMLInputElement>("#capture-snapshots")!;
let refreshGeneration = 0;

sort.addEventListener("change", renderCards);
groupByType.addEventListener("change", renderCards);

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
      domain: domainOf(tab.url),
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
      domain: domainOf(window.tabs[0]?.url),
      kind: group ? "Group" : "Window",
      name: window.name ?? window.tabs[0]?.title ?? window.title,
      createdAt: window.createdAt,
      ...(preview ? { preview } : {}),
      restore: { type: "RESTORE_ARCHIVE_WINDOW", folderId: window.folderId },
    });
  }
  for (const session of snapshot.sessions) {
    const first = sessionChildren(session)[0];
    const firstTab = first?.tab ?? first?.window?.tabs[0];
    entries.push({
      domain: domainOf(firstTab?.url),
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
  return entries;
}

function domainOf(url: string | undefined): string {
  try {
    return url === undefined ? "" : new URL(url).hostname;
  } catch {
    return "";
  }
}

function renderCards(): void {
  const [key, order] = sort.value.split("-");
  const direction = order === "asc" ? 1 : -1;
  const ordered = cards.toSorted(({ entry: left }, { entry: right }) => {
    let comparison: number;
    switch (key) {
      case "name":
        comparison = alphabetic.compare(left.name, right.name);
        break;
      case "domain":
        if (Boolean(left.domain) !== Boolean(right.domain)) {
          return left.domain ? -1 : 1;
        }
        comparison = alphabetic.compare(left.domain, right.domain);
        break;
      case "type":
        comparison = alphabetic.compare(left.kind, right.kind);
        break;
      default:
        comparison = left.createdAt - right.createdAt;
    }
    return (
      direction * comparison ||
      right.createdAt - left.createdAt ||
      alphabetic.compare(left.name, right.name)
    );
  });
  const fragment = document.createDocumentFragment();
  if (ordered.length > 0 && !groupByType.checked) {
    fragment.append(
      cardList(
        ordered.map(({ element }) => element),
        "Offloaded entries",
      ),
    );
  } else if (groupByType.checked) {
    const kinds =
      key === "type"
        ? entryKinds.toSorted(
            (left, right) => direction * alphabetic.compare(left, right),
          )
        : entryKinds;
    for (const kind of kinds) {
      const elements = ordered
        .filter(({ entry }) => entry.kind === kind)
        .map(({ element }) => element);
      if (elements.length === 0) continue;
      const section = document.createElement("section");
      section.className = "grid-group";
      const heading = document.createElement("h2");
      heading.textContent = `${kind}s`;
      section.append(heading, cardList(elements, heading.textContent));
      fragment.append(section);
    }
  }
  grid.replaceChildren(fragment);
}

function cardList(elements: HTMLLIElement[], label: string): HTMLUListElement {
  const list = document.createElement("ul");
  list.className = "archive-grid";
  list.setAttribute("aria-label", label);
  list.append(...elements);
  return list;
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
    cards = entries.map((entry) => ({ entry, element: createCard(entry) }));
    renderCards();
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
  const title = document.createElement("p");
  title.className = "grid-card-name";
  title.textContent = entry.name;
  title.title = entry.name;
  text.append(type, title);
  const details = document.createElement("p");
  details.className = "grid-card-meta";
  const date = new Date(entry.createdAt);
  if (entry.domain) details.append(`${entry.domain} ? `);
  if (Number.isFinite(date.getTime())) {
    const timestamp = document.createElement("time");
    timestamp.dateTime = date.toISOString();
    timestamp.textContent = dateFormat.format(date);
    details.append(timestamp);
  }
  text.append(details);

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
