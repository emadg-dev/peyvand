import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearAllCache,
  getCachedBlob,
  getCachedItems,
  getLastSyncAt,
  getSavedPageToken,
  removeCachedItems,
  replaceAllCachedItems,
  saveLastSyncAt,
  savePageToken,
  setCachedBlob,
  updateCachedItemText,
  upsertCachedItems,
} from '../storage/indexedDbCache';
import type { StorageProvider } from '../storage/StorageProvider';
import {
  AuthExpiredError,
  FileTooLargeError,
  MAX_FILE_SIZE_BYTES,
  POLL_INTERVAL_MS,
  type CreateItemInput,
  type ShareItem,
} from '../types';
import { buildTextFileName, detectDeviceLabel, mimeExtension, sanitizeFileName } from '../utils/format';

interface UseSyncStoreOptions {
  provider: StorageProvider;
  isAuthenticated: boolean;
  isOnline: boolean;
  onAuthExpired: () => void;
}

export interface UseSyncStoreResult {
  items: ShareItem[];
  isLoadingCache: boolean;
  isSyncing: boolean;
  isUploading: boolean;
  lastSyncAt: string | null;
  syncError: string | null;
  syncNow: (forceFull?: boolean) => Promise<void>;
  uploadText: (text: string) => Promise<boolean>;
  uploadFile: (file: File | Blob, fallbackName?: string) => Promise<boolean>;
  loadItemBlob: (item: ShareItem) => Promise<Blob | null>;
  deleteItem: (id: string) => Promise<boolean>;
  clearLocalCache: () => Promise<void>;
}

function sortNewestFirst(list: ShareItem[]): ShareItem[] {
  return [...list].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function useSyncStore({
  provider,
  isAuthenticated,
  isOnline,
  onAuthExpired,
}: UseSyncStoreOptions): UseSyncStoreResult {
  const [items, setItems] = useState<ShareItem[]>([]);
  const [isLoadingCache, setIsLoadingCache] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const pageTokenRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);
  const textFetchInFlightRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Hydrate immediately from IndexedDB so cached history shows offline or before re-login
  useEffect(() => {
    let active = true;
    Promise.all([getCachedItems(), getSavedPageToken(), getLastSyncAt()])
      .then(([cached, token, lastSync]) => {
        if (!active) return;
        setItems(sortNewestFirst(cached));
        pageTokenRef.current = token;
        setLastSyncAt(lastSync);
      })
      .finally(() => {
        if (active) setIsLoadingCache(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Eagerly hydrate text content for text items not yet cached
  const hydrateMissingText = useCallback(
    async (list: ShareItem[]) => {
      if (!isAuthenticated || !isOnline) return;
      const missing = list.filter(
        (item) =>
          item.kind === 'text' &&
          item.textContent === undefined &&
          !textFetchInFlightRef.current.has(item.id)
      );
      if (missing.length === 0) return;

      for (const item of missing) {
        textFetchInFlightRef.current.add(item.id);
        try {
          let blob = await getCachedBlob(item.id);
          if (!blob) {
            blob = await provider.downloadBlob(item.id);
            await setCachedBlob(item.id, blob, item.mimeType);
          }
          const text = await blob.text();
          await updateCachedItemText(item.id, text);
          if (mountedRef.current) {
            setItems((prev) =>
              prev.map((p) => (p.id === item.id ? { ...p, textContent: text, hasCachedBlob: true } : p))
            );
          }
        } catch (err) {
          if (err instanceof AuthExpiredError) {
            onAuthExpired();
            break;
          }
        } finally {
          textFetchInFlightRef.current.delete(item.id);
        }
      }
    },
    [isAuthenticated, isOnline, onAuthExpired, provider]
  );

  const performFullSync = useCallback(async () => {
    const { items: remoteItems, pageToken } = await provider.listItems();
    await replaceAllCachedItems(remoteItems);
    await savePageToken(pageToken);
    pageTokenRef.current = pageToken;

    const merged = await getCachedItems();
    const sorted = sortNewestFirst(merged);
    if (mountedRef.current) {
      setItems(sorted);
    }
    const nowIso = new Date().toISOString();
    await saveLastSyncAt(nowIso);
    if (mountedRef.current) setLastSyncAt(nowIso);
    void hydrateMissingText(sorted);
  }, [hydrateMissingText, provider]);

  const syncNow = useCallback(
    async (forceFull = false) => {
      if (!isAuthenticated || !isOnline || inFlightRef.current) return;
      inFlightRef.current = true;
      if (mountedRef.current) {
        setIsSyncing(true);
        setSyncError(null);
      }

      try {
        if (forceFull || !pageTokenRef.current) {
          await performFullSync();
        } else {
          const result = await provider.getChanges(pageTokenRef.current);
          if (result.resetRequired) {
            await performFullSync();
          } else {
            if (result.removedIds.length > 0) {
              await removeCachedItems(result.removedIds);
            }
            if (result.upserted.length > 0) {
              await upsertCachedItems(result.upserted);
            }
            if (result.nextPageToken) {
              await savePageToken(result.nextPageToken);
              pageTokenRef.current = result.nextPageToken;
            }
            if (result.removedIds.length > 0 || result.upserted.length > 0) {
              const merged = await getCachedItems();
              const sorted = sortNewestFirst(merged);
              if (mountedRef.current) {
                setItems(sorted);
              }
              void hydrateMissingText(sorted);
            }
            const nowIso = new Date().toISOString();
            await saveLastSyncAt(nowIso);
            if (mountedRef.current) setLastSyncAt(nowIso);
          }
        }
      } catch (err) {
        if (err instanceof AuthExpiredError) {
          onAuthExpired();
          if (mountedRef.current) setSyncError('نشست گوگل منقضی شد. لطفاً دوباره وارد شوید.');
        } else if (mountedRef.current) {
          setSyncError(err instanceof Error ? err.message : 'همگام‌سازی ناموفق بود.');
        }
      } finally {
        inFlightRef.current = false;
        if (mountedRef.current) setIsSyncing(false);
      }
    },
    [hydrateMissingText, isAuthenticated, isOnline, onAuthExpired, performFullSync, provider]
  );

  // Initial sync once authenticated
  useEffect(() => {
    if (!isAuthenticated || !isOnline) return;
    void syncNow(false);
  }, [isAuthenticated, isOnline, syncNow]);

  // Poll changes.list every 5s while tab is visible, plus on focus and visibilitychange
  useEffect(() => {
    if (!isAuthenticated || !isOnline) return;

    const triggerIfVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncNow(false);
      }
    };

    const intervalId = window.setInterval(triggerIfVisible, POLL_INTERVAL_MS);
    window.addEventListener('focus', triggerIfVisible);
    document.addEventListener('visibilitychange', triggerIfVisible);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', triggerIfVisible);
      document.removeEventListener('visibilitychange', triggerIfVisible);
    };
  }, [isAuthenticated, isOnline, syncNow]);

  const uploadInput = useCallback(
    async (input: CreateItemInput): Promise<boolean> => {
      if (!isAuthenticated) {
        setSyncError('برای ارسال مورد جدید ابتدا وارد حساب گوگل شوید.');
        return false;
      }
      if (!isOnline) {
        setSyncError('اتصال اینترنت برقرار نیست.');
        return false;
      }
      if (input.blob.size > MAX_FILE_SIZE_BYTES) {
        setSyncError('حجم فایل بیش از سقف مجاز ۵ مگابایت است.');
        return false;
      }

      setIsUploading(true);
      setSyncError(null);
      try {
        const created = await provider.createItem(input);
        await upsertCachedItems([created]);
        await setCachedBlob(created.id, input.blob, created.mimeType);
        if (mountedRef.current) {
          setItems((prev) => {
            const filtered = prev.filter((p) => p.id !== created.id);
            return sortNewestFirst([created, ...filtered]);
          });
        }
        return true;
      } catch (err) {
        if (err instanceof AuthExpiredError) {
          onAuthExpired();
        }
        if (err instanceof FileTooLargeError) {
          setSyncError(err.message);
        } else {
          setSyncError(err instanceof Error ? err.message : 'ارسال ناموفق بود.');
        }
        return false;
      } finally {
        if (mountedRef.current) setIsUploading(false);
      }
    },
    [isAuthenticated, isOnline, onAuthExpired, provider]
  );

  const uploadText = useCallback(
    async (rawText: string): Promise<boolean> => {
      const text = rawText.trim();
      if (!text) return false;
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      return uploadInput({
        kind: 'text',
        name: buildTextFileName(text),
        mimeType: 'text/plain;charset=utf-8',
        blob,
        textContent: text,
        device: detectDeviceLabel(),
      });
    },
    [uploadInput]
  );

  const uploadFile = useCallback(
    async (file: File | Blob, fallbackName?: string): Promise<boolean> => {
      const mimeType = file.type || 'application/octet-stream';
      const isImage = mimeType.startsWith('image/');
      const existingName = file instanceof File && file.name ? file.name : fallbackName;
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const name = sanitizeFileName(
        existingName || (isImage ? `image-${stamp}.${mimeExtension(mimeType)}` : `file-${stamp}.${mimeExtension(mimeType)}`)
      );
      return uploadInput({
        kind: isImage ? 'image' : 'file',
        name,
        mimeType,
        blob: file,
        device: detectDeviceLabel(),
      });
    },
    [uploadInput]
  );

  const loadItemBlob = useCallback(
    async (item: ShareItem): Promise<Blob | null> => {
      const cached = await getCachedBlob(item.id);
      if (cached) return cached;

      if (!isAuthenticated || !isOnline) {
        return null;
      }
      try {
        const blob = await provider.downloadBlob(item.id);
        await setCachedBlob(item.id, blob, item.mimeType);
        if (mountedRef.current) {
          setItems((prev) =>
            prev.map((p) => (p.id === item.id ? { ...p, hasCachedBlob: true } : p))
          );
        }
        return blob;
      } catch (err) {
        if (err instanceof AuthExpiredError) {
          onAuthExpired();
        }
        return null;
      }
    },
    [isAuthenticated, isOnline, onAuthExpired, provider]
  );

  const deleteItem = useCallback(
    async (id: string): Promise<boolean> => {
      if (!isAuthenticated) {
        setSyncError('برای حذف مورد از گوگل درایو ابتدا دوباره وارد شوید.');
        return false;
      }
      if (!isOnline) {
        setSyncError('برای حذف همگام‌شده، اتصال اینترنت لازم است.');
        return false;
      }

      const previous = items;
      setItems((prev) => prev.filter((item) => item.id !== id));
      try {
        await provider.deleteItem(id);
        await removeCachedItems([id]);
        return true;
      } catch (err) {
        setItems(previous);
        if (err instanceof AuthExpiredError) {
          onAuthExpired();
        }
        setSyncError(err instanceof Error ? err.message : 'حذف ناموفق بود.');
        return false;
      }
    },
    [isAuthenticated, isOnline, items, onAuthExpired, provider]
  );

  const clearLocalCache = useCallback(async () => {
    await clearAllCache();
    pageTokenRef.current = null;
    setItems([]);
    setLastSyncAt(null);
  }, []);

  return {
    items,
    isLoadingCache,
    isSyncing,
    isUploading,
    lastSyncAt,
    syncError,
    syncNow,
    uploadText,
    uploadFile,
    loadItemBlob,
    deleteItem,
    clearLocalCache,
  };
}
