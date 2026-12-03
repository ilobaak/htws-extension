import type {
  ArchiveSessionView,
  ArchiveTabView,
  ArchiveWindowView,
} from "../background/offload-archive";

export function sessionChildren(
  session: ArchiveSessionView,
): (
  | { tab: ArchiveTabView; window?: never }
  | { tab?: never; window: ArchiveWindowView }
)[] {
  const children: (
    | { tab: ArchiveTabView; window?: never }
    | { tab?: never; window: ArchiveWindowView }
  )[] = [
    ...(session.tabs ?? []).map((tab) => ({ tab })),
    ...session.windows.map((window) => ({ window })),
  ];
  const order = new Map(session.entryOrder?.map((id, index) => [id, index]));
  return children.sort(
    (left, right) =>
      (order.get(left.tab?.folderId ?? left.window?.folderId ?? "") ??
        Number.MAX_SAFE_INTEGER) -
      (order.get(right.tab?.folderId ?? right.window?.folderId ?? "") ??
        Number.MAX_SAFE_INTEGER),
  );
}

export function sessionTabs(session: ArchiveSessionView): ArchiveTabView[] {
  return sessionChildren(session).flatMap((entry) =>
    entry.tab ? [entry.tab] : entry.window.tabs,
  );
}
