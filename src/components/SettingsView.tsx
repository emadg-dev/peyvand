import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { ClientIdSource } from '../hooks/useGoogleAuth';
import { DRIVE_APPDATA_SCOPE } from '../types';
import { copyTextToClipboard } from '../utils/clipboard';
import { formatClockTimeFa, toPersianDigits } from '../utils/format';

interface SettingsViewProps {
  clientId: string;
  clientIdSource: ClientIdSource;
  envClientId: string;
  isScriptReady: boolean;
  isAuthenticated: boolean;
  isExpired: boolean;
  isAuthorizing: boolean;
  expiresAt: number | null;
  authError: string | null;
  cachedItemCount: number;
  onBack: () => void;
  onSaveClientId: (value: string) => void;
  onClearClientId: () => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onClearCache: () => Promise<void>;
  onDismissError: () => void;
  onNotify: (message: string, tone?: 'info' | 'error' | 'success') => void;
}

export function SettingsView({
  clientId,
  clientIdSource,
  envClientId,
  isScriptReady,
  isAuthenticated,
  isExpired,
  isAuthorizing,
  expiresAt,
  authError,
  cachedItemCount,
  onBack,
  onSaveClientId,
  onClearClientId,
  onConnect,
  onDisconnect,
  onClearCache,
  onDismissError,
  onNotify,
}: SettingsViewProps) {
  const [draftId, setDraftId] = useState(clientId);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedOrigin, setCopiedOrigin] = useState(false);
  const [copiedScope, setCopiedScope] = useState(false);
  const [confirmClearCache, setConfirmClearCache] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);

  useEffect(() => {
    setDraftId(clientId);
  }, [clientId]);

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const trimmedDraft = draftId.trim();
  const hasUnsavedChanges = trimmedDraft !== clientId;
  const looksInvalidFormat =
    trimmedDraft.length > 0 && !trimmedDraft.endsWith('.apps.googleusercontent.com');

  const handleSave = () => {
    onSaveClientId(trimmedDraft);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2000);
    if (trimmedDraft) {
      onNotify('شناسه کلاینت گوگل در مرورگر ذخیره شد.', 'success');
    } else {
      onNotify('شناسه کلاینت سفارشی پاک شد.', 'info');
    }
  };

  const handleCopyOrigin = async () => {
    const ok = await copyTextToClipboard(currentOrigin);
    if (ok) {
      setCopiedOrigin(true);
      window.setTimeout(() => setCopiedOrigin(false), 1800);
      onNotify('آدرس مبدأ (Origin) کپی شد.', 'success');
    }
  };

  const handleCopyScope = async () => {
    const ok = await copyTextToClipboard(DRIVE_APPDATA_SCOPE);
    if (ok) {
      setCopiedScope(true);
      window.setTimeout(() => setCopiedScope(false), 1800);
      onNotify('نام مجوز کپی شد.', 'success');
    }
  };

  const handleClearCacheConfirm = async () => {
    setIsClearingCache(true);
    await onClearCache();
    setIsClearingCache(false);
    setConfirmClearCache(false);
    onNotify('حافظه محلی مرورگر پاک شد.', 'info');
  };

  const statusMeta = isAuthenticated
    ? {
        label: 'متصل به گوگل درایو',
        detail: expiresAt
          ? `نشست فعلی تا ساعت ${formatClockTimeFa(new Date(expiresAt).toISOString())} معتبر است.`
          : 'اتصال برقرار است و همگام‌سازی خودکار انجام می‌شود.',
        icon: <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />,
        boxClass:
          'border-emerald-200 bg-emerald-50/70 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-100',
      }
    : isExpired
      ? {
          label: 'نشست منقضی شده',
          detail: 'برای ادامه همگام‌سازی با گوگل درایو دوباره متصل شوید.',
          icon: <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />,
          boxClass:
            'border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100',
        }
      : clientId
        ? {
            label: 'متصل نیست',
            detail: 'شناسه کلاینت ذخیره شده است. برای اتصال، دکمه زیر را بزنید.',
            icon: <KeyRound className="h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400" />,
            boxClass:
              'border-slate-200 bg-slate-50 text-slate-900 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-100',
          }
        : {
            label: 'شناسه کلاینت تنظیم نشده',
            detail: 'ابتدا Google OAuth Client ID خود را در بخش پایین وارد و ذخیره کنید.',
            icon: <AlertCircle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />,
            boxClass:
              'border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100',
          };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="بازگشت به تاریخچه"
          >
            <ArrowRight className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-lg font-bold text-slate-900 sm:text-xl dark:text-slate-100">
              تنظیمات اتصال گوگل
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              اتصال مستقیم مرورگر به Google Drive · بدون سرور
            </p>
          </div>
        </div>
      </div>

      {/* Connection status & Connect / Disconnect actions */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">وضعیت اتصال</h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span dir="ltr" className="font-mono">drive.appdata</span>
          </span>
        </div>

        <div className={`flex items-start gap-3 rounded-xl border p-4 ${statusMeta.boxClass}`}>
          <div className="mt-0.5">{statusMeta.icon}</div>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-semibold">{statusMeta.label}</p>
            <p className="text-xs leading-5 opacity-85">{statusMeta.detail}</p>
          </div>
        </div>

        {authError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs leading-5 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
              <span>{authError}</span>
            </div>
            <button
              type="button"
              onClick={onDismissError}
              className="font-medium underline shrink-0 cursor-pointer"
            >
              بستن
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onConnect}
            disabled={!clientId || hasUnsavedChanges || isAuthorizing}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-medium text-white transition-colors hover:bg-blue-700 active:scale-[0.98] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isAuthorizing ? (
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            ) : (
              <LogIn className="h-4 w-4 shrink-0" />
            )}
            <span>{isAuthenticated ? 'تمدید اتصال به گوگل' : 'اتصال به گوگل'}</span>
          </button>

          {(isAuthenticated || isExpired) && (
            <button
              type="button"
              onClick={onDisconnect}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-red-50 hover:border-red-200 hover:text-red-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-red-950/40 dark:hover:border-red-900/60 dark:hover:text-red-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>قطع اتصال</span>
            </button>
          )}
        </div>

        {!isScriptReady && clientId && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            در حال آماده‌سازی سرویس ورود گوگل...
          </p>
        )}
        {hasUnsavedChanges && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            پیش از اتصال، تغییرات شناسه کلاینت را ذخیره کنید.
          </p>
        )}
      </section>

      {/* OAuth Client ID form (saved in localStorage) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="google-client-id-input"
            className="text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            شناسه کلاینت گوگل (OAuth Client ID)
          </label>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {clientIdSource === 'local'
              ? 'منبع: حافظه مرورگر (localStorage)'
              : clientIdSource === 'env'
                ? 'منبع: پیش‌فرض ساخت (VITE_GOOGLE_CLIENT_ID)'
                : 'ذخیره فقط روی همین دستگاه'}
          </span>
        </div>

        <input
          id="google-client-id-input"
          type="text"
          dir="ltr"
          spellCheck={false}
          autoComplete="off"
          value={draftId}
          onChange={(e) => setDraftId(e.target.value)}
          placeholder="1234567890-xxxxxxxx.apps.googleusercontent.com"
          className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-left font-mono text-xs text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none sm:text-sm dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500"
        />

        {looksInvalidFormat && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            شناسه کلاینت وب گوگل معمولاً به <code dir="ltr" className="font-mono">.apps.googleusercontent.com</code> ختم می‌شود.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={!hasUnsavedChanges && !savedNotice}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-45 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            {savedNotice ? <Check className="h-4 w-4" /> : null}
            <span>{savedNotice ? 'ذخیره شد' : 'ذخیره شناسه'}</span>
          </button>

          {clientIdSource === 'local' && (
            <button
              type="button"
              onClick={() => {
                onClearClientId();
                setDraftId(envClientId);
                onNotify('شناسه ذخیره‌شده در مرورگر پاک شد.', 'info');
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{envClientId ? 'بازگشت به پیش‌فرض' : 'پاک کردن شناسه'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Setup guide */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            راهنمای کوتاه ساخت Client ID
          </h2>
          <a
            href="https://console.cloud.google.com/apis/credentials"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
          >
            <span>Google Cloud Console</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        <ol className="space-y-3.5 text-sm leading-6 text-slate-600 dark:text-slate-300">
          <li className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200 tabular-nums">
              ۱
            </span>
            <span>
              در <strong>Google Cloud Console</strong> یک پروژه بسازید و از بخش{' '}
              <em>APIs &amp; Services → Library</em> سرویس <strong>Google Drive API</strong> را فعال کنید.
            </span>
          </li>

          <li className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200 tabular-nums">
              ۲
            </span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <span>
                در <em>OAuth consent screen</em> نوع را External بگذارید، ایمیل خود را به <em>Test users</em> اضافه کنید و تنها مجوز زیر را ثبت کنید:
              </span>
              <div className="flex items-center gap-2">
                <code
                  dir="ltr"
                  className="min-w-0 flex-1 truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left font-mono text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
                >
                  {DRIVE_APPDATA_SCOPE}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyScope()}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                >
                  {copiedScope ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>کپی</span>
                </button>
              </div>
            </div>
          </li>

          <li className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200 tabular-nums">
              ۳
            </span>
            <div className="min-w-0 flex-1 space-y-1.5">
              <span>
                در <em>Credentials → Create Credentials → OAuth client ID</em> گزینه{' '}
                <strong>Web application</strong> را انتخاب کنید و آدرس زیر را در{' '}
                <strong>Authorized JavaScript origins</strong> بگذارید (بدون اسلش انتهایی):
              </span>
              <div className="flex items-center gap-2">
                <code
                  dir="ltr"
                  className="min-w-0 flex-1 truncate rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left font-mono text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
                >
                  {currentOrigin}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyOrigin()}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                >
                  {copiedOrigin ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>کپی</span>
                </button>
              </div>
            </div>
          </li>

          <li className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200 tabular-nums">
              ۴
            </span>
            <span>
              <strong>Client ID</strong> ساخته‌شده را در کادر بالا بچسبانید، ذخیره کنید و دکمه{' '}
              <strong>«اتصال به گوگل»</strong> را بزنید.
            </span>
          </li>
        </ol>
      </section>

      {/* Local IndexedDB Cache Management */}
      <section className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            حافظه محلی مرورگر (IndexedDB)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {toPersianDigits(cachedItemCount)} مورد ذخیره شده روی این دستگاه (پاک کردن فقط کش محلی را حذف می‌کند، نه فایل‌های گوگل درایو).
          </p>
        </div>

        {confirmClearCache ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleClearCacheConfirm()}
              disabled={isClearingCache}
              className="inline-flex min-h-[40px] items-center rounded-xl bg-red-600 px-3.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
            >
              {isClearingCache ? 'در حال پاک‌سازی...' : 'بله، پاک شود'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearCache(false)}
              disabled={isClearingCache}
              className="inline-flex min-h-[40px] items-center rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              لغو
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClearCache(true)}
            disabled={cachedItemCount === 0}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-medium text-slate-700 transition-colors hover:bg-red-50 hover:border-red-200 hover:text-red-700 disabled:opacity-45 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-red-950/40 dark:hover:text-red-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="h-4 w-4 shrink-0" />
            <span>پاک کردن کش محلی</span>
          </button>
        )}
      </section>
    </div>
  );
}
