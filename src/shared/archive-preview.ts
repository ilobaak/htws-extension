export const SNAPSHOT_CAPTURE_KEY = "archiveSnapshotCapture";
export const MAX_PREVIEW_LENGTH = 120_000;

export function isArchivePreview(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= MAX_PREVIEW_LENGTH &&
    value.startsWith("/9j/") &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(value)
  );
}
