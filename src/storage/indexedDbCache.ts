import type { ShareItem } from '../types';

const DB_NAME = 'peyvand_cache_v1';
const DB_VERSION = 1;
const STORE_ITEMS = 'items';
const STORE_BLOBS = 'blobs';
const STORE_META = 'meta';

const META_PAGE_TOKEN_KEY = 'drive_page_token';
const META_LAST_SYNC_KEY = 'last_sync_at';

interface CachedBlobRecord {
  id: string;
  blob: Blob;
  mimeType: string;
  updatedAt: number;
}

interface MetaRecord {
  key: string;
  value: string;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ITEMS)) {
        const store = db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Failed to open IndexedDB'));
    };
  });
  return dbPromise;
}

function runTx<T>(
  storeNames: string | string[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => IDBRequest<T> | Promise<T> | void
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeNames, mode);
        let result: T | undefined;
        let settled = false;

        tx.oncomplete = () => {
          if (!settled) {
            settled = true;
            resolve(result as T);
          }
        };
        tx.onerror = () => {
          if (!settled) {
            settled = true;
            reject(tx.error ?? new Error('IndexedDB transaction failed'));
          }
        };
        tx.onabort = () => {
          if (!settled) {
            settled = true;
            reject(tx.error ?? new Error('IndexedDB transaction aborted'));
          }
        };

        try {
          const maybe = fn(tx);
          if (maybe && typeof (maybe as IDBRequest<T>).onsuccess !== 'undefined') {
            const req = maybe as IDBRequest<T>;
            req.onsuccess = () => {
              result = req.result;
            };
          } else if (maybe && typeof (maybe as Promise<T>).then === 'function') {
            (maybe as Promise<T>).then(
              (val) => {
                result = val;
              },
              (err) => {
                if (!settled) {
                  settled = true;
                  reject(err);
                }
              }
            );
          }
        } catch (err) {
          if (!settled) {
            settled = true;
            reject(err);
          }
        }
      })
  );
}

export async function getCachedItems(): Promise<ShareItem[]> {
  try {
    const items = await runTx<ShareItem[]>(STORE_ITEMS, 'readonly', (tx) =>
      tx.objectStore(STORE_ITEMS).getAll()
    );
    return (items ?? []).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  } catch {
    return [];
  }
}

export async function replaceAllCachedItems(items: ShareItem[]): Promise<void> {
  try {
    const existing = await getCachedItems();
    const keepIds = new Set(items.map((item) => item.id));
    const existingMap = new Map(existing.map((item) => [item.id, item]));

    await runTx([STORE_ITEMS, STORE_BLOBS], 'readwrite', (tx) => {
      const itemStore = tx.objectStore(STORE_ITEMS);
      const blobStore = tx.objectStore(STORE_BLOBS);

      // Delete stale items and blobs no longer on Drive
      for (const old of existing) {
        if (!keepIds.has(old.id)) {
          itemStore.delete(old.id);
          blobStore.delete(old.id);
        }
      }

      for (const item of items) {
        const prev = existingMap.get(item.id);
        const merged: ShareItem = {
          ...item,
          textContent: item.textContent ?? prev?.textContent,
          hasCachedBlob: item.hasCachedBlob ?? prev?.hasCachedBlob,
        };
        itemStore.put(merged);
      }
    });
  } catch {
    // Ignore quota or unavailable IndexedDB errors gracefully
  }
}

export async function upsertCachedItems(items: ShareItem[]): Promise<void> {
  if (items.length === 0) return;
  try {
    const existing = await getCachedItems();
    const existingMap = new Map(existing.map((item) => [item.id, item]));

    await runTx(STORE_ITEMS, 'readwrite', (tx) => {
      const store = tx.objectStore(STORE_ITEMS);
      for (const item of items) {
        const prev = existingMap.get(item.id);
        const unchangedContent = prev && prev.modifiedAt === item.modifiedAt;
        store.put({
          ...item,
          textContent: item.textContent ?? (unchangedContent ? prev?.textContent : undefined),
          hasCachedBlob: item.hasCachedBlob ?? (unchangedContent ? prev?.hasCachedBlob : false),
        });
      }
    });
  } catch {
    // Ignore gracefully
  }
}

export async function updateCachedItemText(id: string, textContent: string): Promise<void> {
  try {
    await runTx(STORE_ITEMS, 'readwrite', (tx) => {
      const store = tx.objectStore(STORE_ITEMS);
      const req = store.get(id);
      req.onsuccess = () => {
        const current = req.result as ShareItem | undefined;
        if (current) {
          store.put({ ...current, textContent, hasCachedBlob: true });
        }
      };
    });
  } catch {
    // Ignore gracefully
  }
}

export async function removeCachedItems(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    await runTx([STORE_ITEMS, STORE_BLOBS], 'readwrite', (tx) => {
      const itemStore = tx.objectStore(STORE_ITEMS);
      const blobStore = tx.objectStore(STORE_BLOBS);
      for (const id of ids) {
        itemStore.delete(id);
        blobStore.delete(id);
      }
    });
  } catch {
    // Ignore gracefully
  }
}

export async function getCachedBlob(id: string): Promise<Blob | null> {
  try {
    const record = await runTx<CachedBlobRecord | undefined>(STORE_BLOBS, 'readonly', (tx) =>
      tx.objectStore(STORE_BLOBS).get(id)
    );
    return record?.blob ?? null;
  } catch {
    return null;
  }
}

export async function setCachedBlob(id: string, blob: Blob, mimeType?: string): Promise<void> {
  try {
    await runTx([STORE_BLOBS, STORE_ITEMS], 'readwrite', (tx) => {
      tx.objectStore(STORE_BLOBS).put({
        id,
        blob,
        mimeType: mimeType || blob.type || 'application/octet-stream',
        updatedAt: Date.now(),
      } satisfies CachedBlobRecord);

      const itemStore = tx.objectStore(STORE_ITEMS);
      const req = itemStore.get(id);
      req.onsuccess = () => {
        const current = req.result as ShareItem | undefined;
        if (current) {
          itemStore.put({ ...current, hasCachedBlob: true });
        }
      };
    });
  } catch {
    // Ignore quota errors (e.g. Safari private mode)
  }
}

export async function getSavedPageToken(): Promise<string | null> {
  try {
    const rec = await runTx<MetaRecord | undefined>(STORE_META, 'readonly', (tx) =>
      tx.objectStore(STORE_META).get(META_PAGE_TOKEN_KEY)
    );
    return rec?.value ?? null;
  } catch {
    return null;
  }
}

export async function savePageToken(token: string): Promise<void> {
  try {
    await runTx(STORE_META, 'readwrite', (tx) => {
      tx.objectStore(STORE_META).put({ key: META_PAGE_TOKEN_KEY, value: token } satisfies MetaRecord);
    });
  } catch {
    // Ignore
  }
}

export async function getLastSyncAt(): Promise<string | null> {
  try {
    const rec = await runTx<MetaRecord | undefined>(STORE_META, 'readonly', (tx) =>
      tx.objectStore(STORE_META).get(META_LAST_SYNC_KEY)
    );
    return rec?.value ?? null;
  } catch {
    return null;
  }
}

export async function saveLastSyncAt(iso: string): Promise<void> {
  try {
    await runTx(STORE_META, 'readwrite', (tx) => {
      tx.objectStore(STORE_META).put({ key: META_LAST_SYNC_KEY, value: iso } satisfies MetaRecord);
    });
  } catch {
    // Ignore
  }
}

export async function clearAllCache(): Promise<void> {
  try {
    await runTx([STORE_ITEMS, STORE_BLOBS, STORE_META], 'readwrite', (tx) => {
      tx.objectStore(STORE_ITEMS).clear();
      tx.objectStore(STORE_BLOBS).clear();
      tx.objectStore(STORE_META).clear();
    });
  } catch {
    // Ignore
  }
}
