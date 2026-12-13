import type { OffloadPause } from "../shared/messages";

const PAUSE_KEY = "autoOffloadPauses";
type PauseScope = OffloadPause["scope"];
type PauseStore = Map<string, number | null>;
type PauseTarget = Pick<chrome.tabs.Tab, "id" | "groupId" | "windowId">;
export interface PauseCommand {
  scope: PauseScope;
  duration: number | "until-resumed" | "resume";
}

function activePauses(store: PauseStore, tab: PauseTarget): OffloadPause[] {
  const now = Date.now();
  const active: OffloadPause[] = [];
  function check(scope: PauseScope, id: number) {
    const until = store.get(`${scope}:${id}`);
    if (until === null || (until !== undefined && until > now))
      active.push({ scope, until });
  }
  if (tab.id !== undefined) check("tab", tab.id);
  if (tab.groupId !== -1) check("group", tab.groupId);
  check("window", tab.windowId);
  return active;
}

async function loadPauses(): Promise<PauseStore> {
  const stored: unknown = (await chrome.storage.session.get(PAUSE_KEY))[
    PAUSE_KEY
  ];
  const pauses: PauseStore = new Map();
  if (typeof stored !== "object" || stored === null) return pauses;
  const now = Date.now();
  for (const [key, value] of Object.entries(stored)) {
    if (
      /^(tab|group|window):-?\d+$/.test(key) &&
      (value === null || (Number.isFinite(value) && value > now))
    ) {
      pauses.set(key, value);
    }
  }
  return pauses;
}

async function targetIds(scope: PauseScope, tab: PauseTarget) {
  if (scope === "window") return [tab.windowId];
  if (scope === "group") return tab.groupId === -1 ? [] : [tab.groupId];
  if (tab.id === undefined) return [];
  const selected = await chrome.tabs.query({
    highlighted: true,
    windowId: tab.windowId,
  });
  const ids = selected.flatMap((item) => item.id ?? []);
  return ids.includes(tab.id) ? ids : [tab.id];
}

export class OffloadPauses {
  private pending = Promise.resolve();
  private store: Promise<PauseStore> | undefined;

  apply({ scope, duration }: PauseCommand, tab: PauseTarget): Promise<void> {
    const until =
      typeof duration === "number" ? Date.now() + duration * 60_000 : null;
    return this.mutate(async (store) => {
      const ids = await targetIds(scope, tab);
      for (const id of ids) {
        const key = `${scope}:${id}`;
        if (duration === "resume") store.delete(key);
        else store.set(key, until);
      }
      return ids.length > 0;
    });
  }

  remove(
    scope: PauseScope,
    id: number,
    replacementTabId?: number,
  ): Promise<void> {
    return this.mutate((store) => {
      const key = `${scope}:${id}`;
      const until = store.get(key);
      if (until === undefined) return false;
      if (replacementTabId !== undefined)
        store.set(`tab:${replacementTabId}`, until);
      store.delete(key);
      return true;
    });
  }

  async forTab(tab: PauseTarget): Promise<OffloadPause[]> {
    await this.pending;
    return activePauses(await this.read(), tab);
  }

  async covers(batch: PauseTarget[]): Promise<boolean> {
    await this.pending;
    const store = await this.read();
    return batch.some((tab) => activePauses(store, tab).length > 0);
  }

  async skipPendingBatch(
    batch: PauseTarget[],
    together: boolean,
  ): Promise<boolean> {
    await this.pending;
    if ((await this.read()).size === 0) return false;

    const first = batch[0];
    if (first?.id === undefined) return true;
    const live = together
      ? await chrome.tabs.query({ groupId: first.groupId })
      : [await chrome.tabs.get(first.id)];
    const planned = new Set(batch.map((tab) => tab.id));
    if (
      live.length !== batch.length ||
      live.some(
        (tab) =>
          !planned.has(tab.id) ||
          tab.groupId !== first.groupId ||
          tab.windowId !== first.windowId,
      )
    )
      return true;
    return this.covers(live);
  }

  private read() {
    return (this.store ??= loadPauses().catch((error: unknown) => {
      this.store = undefined;
      throw error;
    }));
  }

  private mutate(
    update: (store: PauseStore) => boolean | Promise<boolean>,
  ): Promise<void> {
    const result = this.pending.then(async () => {
      const store = new Map(await this.read());
      if (!(await update(store))) return;
      const now = Date.now();
      for (const [key, until] of store) {
        if (until !== null && until <= now) store.delete(key);
      }
      await chrome.storage.session.set({
        [PAUSE_KEY]: Object.fromEntries(store),
      });
      this.store = Promise.resolve(store);
    });
    this.pending = result.catch(() => undefined);
    return result;
  }
}
