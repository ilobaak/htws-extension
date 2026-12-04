const DATABASE = "offloaded-previews";
const STORE = "thumbnails";
let database: Promise<IDBDatabase> | undefined;

export interface ArchivePreviewStore {
  read(keys: readonly string[]): Promise<Map<string, string>>;
  write(previews: ReadonlyMap<string, string>): Promise<void>;
  prune(keep: ReadonlySet<string>): Promise<void>;
}

export const archivePreviewStore: ArchivePreviewStore = {
  async read(keys) {
    const db = await openDatabase();
    const transaction = db.transaction(STORE, "readonly");
    const store = transaction.objectStore(STORE);
    const results = new Map<string, string>();
    for (const key of keys) {
      const request = store.get(key);
      request.onsuccess = () => {
        if (typeof request.result === "string")
          results.set(key, request.result);
      };
    }
    await complete(transaction);
    return results;
  },

  async write(previews) {
    const db = await openDatabase();
    const transaction = db.transaction(STORE, "readwrite");
    const store = transaction.objectStore(STORE);
    for (const [key, preview] of previews) store.put(preview, key);
    await complete(transaction);
  },

  async prune(keep) {
    const db = await openDatabase();
    const transaction = db.transaction(STORE, "readwrite");
    const store = transaction.objectStore(STORE);
    const keys = store.getAllKeys();
    keys.onsuccess = () => {
      for (const key of keys.result) {
        if (typeof key === "string" && !keep.has(key)) store.delete(key);
      }
    };
    await complete(transaction);
  },
};

function openDatabase(): Promise<IDBDatabase> {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        database = undefined;
      };
      resolve(db);
    };
    request.onerror = () => {
      database = undefined;
      reject(request.error);
    };
  }));
}

function complete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(
        transaction.error ??
          new Error("Thumbnail storage transaction aborted."),
      );
    transaction.onerror = () =>
      reject(
        transaction.error ?? new Error("Thumbnail storage transaction failed."),
      );
  });
}
