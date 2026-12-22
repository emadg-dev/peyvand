import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Inbox,
  Info,
  Search,
  UploadCloud,
  WifiOff,
  X,
} from 'lucide-react';
import { AuthBanner } from './components/AuthBanner';
import { Composer } from './components/Composer';
import { Header } from './components/Header';
import { HistoryItemCard } from './components/HistoryItemCard';
import { ImageLightbox } from './components/ImageLightbox';
import { SettingsView } from './components/SettingsView';
import { useGoogleAuth } from './hooks/useGoogleAuth';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { useSyncStore } from './hooks/useSyncStore';
import { GoogleDriveProvider } from './storage/GoogleDriveProvider';
import { MAX_FILE_SIZE_BYTES, type ShareItem, type ShareItemKind } from './types';
import { formatBytes, formatClockTimeFa, toPersianDigits } from './utils/format';

type FilterTab = 'all' | ShareItemKind;
type ToastTone = 'info' | 'success' | 'error';

interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
}

const THEME_STORAGE_KEY = 'peyvand_theme';

function getInitialDark(): boolean {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
  } catch {
    // Ignore storage error
  }
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(getInitialDark);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [filter, setFilter] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [toast, setToast] = useState<ToastState | null>(null);
  const [lightbox, setLightbox] = useState<{ item: ShareItem; objectUrl: string; blob: Blob } | null>(null);
  const [isWindowDragging, setIsWindowDragging] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const dragDepthRef = useRef(0);

  const isOnline = useOnlineStatus();
  const auth = useGoogleAuth();

  // Keep a stable GoogleDriveProvider instance reading fresh token via ref callback
  const getAccessTokenRef = useRef(auth.getAccessToken);
  getAccessTokenRef.current = auth.getAccessToken;
  const storageProvider = useMemo(
    () => new GoogleDriveProvider(() => getAccessTokenRef.current()),
    []
  );

  const sync = useSyncStore({
    provider: storageProvider,
    isAuthenticated: auth.isAuthenticated,
    isOnline,
    onAuthExpired: auth.markExpired,
  });

  // Sync `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#020617' : '#f8fafc');
    }
  }, [isDark]);

  // Update relative timestamps smoothly every 30s
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const notify = useCallback((message: string, tone: ToastTone = 'info') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Global Ctrl+V / Cmd+V paste listener when focus is outside editable inputs
  useEffect(() => {
    const handleGlobalPaste = async (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'INPUT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!auth.isAuthenticated || !isOnline) return;
      const dt = e.clipboardData;
      if (!dt) return;

      const files = Array.from(dt.files ?? []);
      if (files.length > 0) {
        e.preventDefault();
        for (const file of files) {
          if (file.size > MAX_FILE_SIZE_BYTES) {
            notify(`«${file.name}» (${formatBytes(file.size)}) بیش از حد مجاز ۵ مگابایت است.`, 'error');
            continue;
          }
          const ok = await sync.uploadFile(file, file.name);
          if (ok) notify(`«${file.name}» ذخیره شد.`, 'success');
        }
        return;
      }

      const imageItem = Array.from(dt.items ?? []).find((it) => it.type.startsWith('image/'));
      if (imageItem) {
        const blob = imageItem.getAsFile();
        if (blob) {
          e.preventDefault();
          if (blob.size > MAX_FILE_SIZE_BYTES) {
            notify('حجم تصویر بیش از ۵ مگابایت است.', 'error');
            return;
          }
          const ok = await sync.uploadFile(blob);
          if (ok) notify('تصویر ذخیره شد.', 'success');
          return;
        }
      }

      const text = dt.getData('text/plain');
      if (text && text.trim().length > 0) {
        e.preventDefault();
        const ok = await sync.uploadText(text);
        if (ok) notify('متن ذخیره شد.', 'success');
      }
    };

    window.addEventListener('paste', handleGlobalPaste);
    return () => window.removeEventListener('paste', handleGlobalPaste);
  }, [auth.isAuthenticated, isOnline, notify, sync]);

  // Full-window drag-and-drop overlay
  useEffect(() => {
    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsWindowDragging(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setIsWindowDragging(false);
    };
    const onDrop = async (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsWindowDragging(false);

      if (!auth.isAuthenticated) {
        notify('برای ارسال فایل ابتدا وارد حساب گوگل شوید.', 'error');
        return;
      }
      const files = Array.from(e.dataTransfer?.files ?? []);
      for (const file of files) {
        if (file.size > MAX_FILE_SIZE_BYTES) {
          notify(`«${file.name}» (${formatBytes(file.size)}) بیش از حد مجاز ۵ مگابایت است.`, 'error');
          continue;
        }
        const ok = await sync.uploadFile(file, file.name);
        if (ok) notify(`«${file.name}» ذخیره شد.`, 'success');
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [auth.isAuthenticated, notify, sync]);

  const counts = useMemo(() => {
    let text = 0;
    let image = 0;
    let file = 0;
    for (const item of sync.items) {
      if (item.kind === 'text') text += 1;
      else if (item.kind === 'image') image += 1;
      else file += 1;
    }
    return { all: sync.items.length, text, image, file };
  }, [sync.items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sync.items.filter((item) => {
      if (filter !== 'all' && item.kind !== filter) return false;
      if (!q) return true;
      const hay = `${item.name} ${item.textContent ?? ''} ${item.mimeType} ${item.device ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [filter, searchQuery, sync.items]);

  const filterTabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: 'all', label: 'همه', count: counts.all },
    { id: 'text', label: 'متن', count: counts.text },
    { id: 'image', label: 'تصویر', count: counts.image },
    { id: 'file', label: 'فایل', count: counts.file },
  ];

  const handleSignOut = () => {
    auth.signOut();
    notify('از حساب گوگل خارج شدید.', 'info');
  };

  return (
    <div id="top" className="min-h-[100dvh] bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Header
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        isConfigured={auth.isConfigured}
        isAuthenticated={auth.isAuthenticated}
        isSyncing={sync.isSyncing}
        isOnline={isOnline}
        isSettingsOpen={isSettingsOpen}
        onToggleSettings={() => setIsSettingsOpen((open) => !open)}
        onGoHome={() => setIsSettingsOpen(false)}
        onSync={() => void sync.syncNow(true)}
        onSignIn={() => auth.signIn('')}
        onSignOut={handleSignOut}
      />

      <main className="mx-auto max-w-6xl px-4 py-5 pb-[max(5rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-7 space-y-5">
        {/* Offline status notice */}
        {!isOnline && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200"
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>حالت آفلاین — موارد ذخیره‌شده در حافظه مرورگر نمایش داده می‌شوند.</span>
          </div>
        )}

        {isSettingsOpen ? (
          <SettingsView
            clientId={auth.clientId}
            clientIdSource={auth.clientIdSource}
            envClientId={auth.envClientId}
            isScriptReady={auth.isScriptReady}
            isAuthenticated={auth.isAuthenticated}
            isExpired={auth.isExpired}
            isAuthorizing={auth.isAuthorizing}
            expiresAt={auth.expiresAt}
            authError={auth.authError}
            cachedItemCount={sync.items.length}
            onBack={() => setIsSettingsOpen(false)}
            onSaveClientId={auth.saveClientId}
            onClearClientId={auth.clearClientId}
            onConnect={() => auth.signIn('')}
            onDisconnect={handleSignOut}
            onClearCache={sync.clearLocalCache}
            onDismissError={auth.clearAuthError}
            onNotify={notify}
          />
        ) : (
          <>
            {/* Auth state / setup / re-login banner */}
            <AuthBanner
              isConfigured={auth.isConfigured}
              isAuthenticated={auth.isAuthenticated}
              isExpired={auth.isExpired}
              isAuthorizing={auth.isAuthorizing}
              isScriptReady={auth.isScriptReady}
              authError={auth.authError}
              onSignIn={() => auth.signIn('')}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onDismissError={auth.clearAuthError}
            />

        {/* Main responsive 2-column workspace (mobile stacked, desktop side-by-side) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Primary composer column (right side in RTL) */}
          <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
            <Composer
              disabled={!auth.isAuthenticated || !isOnline}
              isUploading={sync.isUploading}
              onSendText={sync.uploadText}
              onSendFile={sync.uploadFile}
              onNotify={notify}
            />

            {/* Quiet unboxed sync info */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {sync.lastSyncAt
                    ? `آخرین همگام‌سازی: ${formatClockTimeFa(sync.lastSyncAt)}`
                    : 'هنوز همگام‌سازی نشده'}
                </span>
              </div>
              {sync.items.length > 0 && (
                <span className="tabular-nums">
                  {toPersianDigits(sync.items.length)} مورد در حافظه
                </span>
              )}
            </div>

            {sync.syncError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-5 text-red-700 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-300"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{sync.syncError}</span>
              </div>
            )}
          </div>

          {/* History list column (left side in RTL) */}
          <section className="lg:col-span-7 space-y-4" aria-label="تاریخچه موارد">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-slate-200/60 p-1 dark:bg-slate-900">
                {filterTabs.map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-100'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {tab.count > 0 && (
                        <span className="text-[11px] opacity-65 tabular-nums">
                          {toPersianDigits(tab.count)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {sync.items.length > 0 && (
                <div className="relative sm:w-56">
                  <Search className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="جستجو در تاریخچه..."
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-9 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute top-1/2 left-2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      aria-label="پاک کردن جستجو"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* List states */}
            {sync.isLoadingCache ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                در حال خواندن حافظه محلی...
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900/50">
                <Inbox className="mx-auto mb-3 h-9 w-9 text-slate-300 dark:text-slate-600" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {searchQuery.trim()
                    ? 'موردی مطابق جستجوی شما پیدا نشد.'
                    : filter !== 'all'
                      ? 'موردی در این دسته وجود ندارد.'
                      : auth.isAuthenticated
                        ? 'هنوز چیزی ارسال نکرده‌اید.'
                        : 'پس از ورود، موارد همگام‌شده اینجا نمایش داده می‌شوند.'}
                </p>
                {!searchQuery.trim() && filter === 'all' && auth.isAuthenticated && (
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    متنی بنویسید، تصویر یا فایلی بکشید و رها کنید یا از دکمه «چسباندن» استفاده کنید.
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredItems.map((item) => (
                  <HistoryItemCard
                    key={item.id}
                    item={item}
                    nowMs={nowMs}
                    canMutate={auth.isAuthenticated && isOnline}
                    loadItemBlob={sync.loadItemBlob}
                    onDelete={sync.deleteItem}
                    onPreviewImage={(it, objectUrl, blob) =>
                      setLightbox({ item: it, objectUrl, blob })
                    }
                    onNotify={notify}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
          </>
        )}
      </main>

      {/* Full-viewport drag-and-drop overlay */}
      {isWindowDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-blue-600/15 backdrop-blur-xs">
          <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-blue-500 bg-white/95 px-10 py-8 text-blue-700 shadow-2xl dark:bg-slate-900/95 dark:text-blue-300">
            <UploadCloud className="h-12 w-12" />
            <p className="text-base font-semibold">فایل را اینجا رها کنید</p>
            <p className="text-xs opacity-80">حداکثر ۵ مگابایت برای هر فایل</p>
          </div>
        </div>
      )}

      {/* Image preview lightbox */}
      {lightbox && (
        <ImageLightbox
          item={lightbox.item}
          objectUrl={lightbox.objectUrl}
          blob={lightbox.blob}
          onClose={() => setLightbox(null)}
          onNotify={notify}
        />
      )}

      {/* Transient toast notification */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm shadow-lg backdrop-blur-md transition-opacity border-slate-200 bg-slate-900/95 text-white dark:border-slate-700 dark:bg-slate-100/95 dark:text-slate-900"
        >
          {toast.tone === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 dark:text-emerald-600" />}
          {toast.tone === 'error' && <AlertCircle className="h-4 w-4 shrink-0 text-red-400 dark:text-red-600" />}
          {toast.tone === 'info' && <Info className="h-4 w-4 shrink-0 text-blue-400 dark:text-blue-600" />}
          <span className="truncate">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
