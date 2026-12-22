import { AlertTriangle, KeyRound, Loader2, LogIn, Settings, ShieldCheck } from 'lucide-react';

interface AuthBannerProps {
  isConfigured: boolean;
  isAuthenticated: boolean;
  isExpired: boolean;
  isAuthorizing: boolean;
  isScriptReady: boolean;
  authError: string | null;
  onSignIn: () => void;
  onOpenSettings: () => void;
  onDismissError: () => void;
}

export function AuthBanner({
  isConfigured,
  isAuthenticated,
  isExpired,
  isAuthorizing,
  isScriptReady,
  authError,
  onSignIn,
  onOpenSettings,
  onDismissError,
}: AuthBannerProps) {
  if (!isConfigured) {
    return (
      <section className="flex flex-col gap-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-5 text-slate-900 sm:flex-row sm:items-center sm:justify-between dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-slate-100">
        <div className="flex items-start gap-3">
          <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
          <div className="space-y-1.5 text-sm leading-6">
            <h2 className="font-semibold text-amber-950 dark:text-amber-200">
              تنظیم شناسه کلاینت گوگل لازم است
            </h2>
            <p className="text-amber-900/90 dark:text-amber-200/80">
              برای اتصال مستقیم مرورگر به Google Drive، مقدار{' '}
              <code dir="ltr" className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs dark:bg-amber-900/50">
                OAuth Client ID
              </code>{' '}
              خود را در بخش تنظیمات بچسبانید و ذخیره کنید.
            </p>
            <p className="text-xs text-amber-900/75 dark:text-amber-200/70">
              دامنه دسترسی تنها <code dir="ltr" className="font-mono">drive.appdata</code> است و اطلاعات روی همین مرورگر ذخیره می‌شود.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 text-sm font-medium text-white transition-colors hover:bg-amber-700 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Settings className="h-4 w-4 shrink-0" />
          <span>باز کردن تنظیمات</span>
        </button>
      </section>
    );
  }

  if (isAuthenticated && !authError) return null;

  if (isExpired && !isAuthenticated) {
    return (
      <section
        role="alert"
        className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-900/60 dark:bg-amber-950/35"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
            <div className="text-sm leading-6">
              <p className="font-semibold text-amber-950 dark:text-amber-200">
                نشست گوگل منقضی شد
              </p>
              <p className="text-xs text-amber-900/85 dark:text-amber-200/75">
                موارد ذخیره‌شده در حافظه مرورگر همچنان قابل مشاهده و کپی هستند. برای همگام‌سازی و ارسال جدید دوباره متصل شوید.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white/70 px-3 text-xs font-medium text-amber-950 transition-colors hover:bg-white dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200 cursor-pointer"
            >
              <Settings className="h-4 w-4" />
              <span>تنظیمات</span>
            </button>
            <button
              type="button"
              onClick={onSignIn}
              disabled={isAuthorizing || !isScriptReady}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 text-sm font-medium text-white transition-colors hover:bg-amber-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthorizing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              <span>اتصال دوباره</span>
            </button>
          </div>
        </div>

        {authError && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <span>{authError}</span>
            <button
              type="button"
              onClick={onDismissError}
              className="font-medium underline cursor-pointer shrink-0"
            >
              بستن
            </button>
          </div>
        )}
      </section>
    );
  }

  if (!isAuthenticated) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2 max-w-xl">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl dark:text-slate-100 [text-wrap:balance]">
              انتقال خصوصی متن، تصویر و فایل میان دستگاه‌های شما
            </h1>
            <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
              همه داده‌ها مستقیماً از مرورگر در پوشه مخفی{' '}
              <code dir="ltr" className="font-mono text-xs text-slate-800 dark:text-slate-200">
                appDataFolder
              </code>{' '}
              گوگل درایو شخصی شما نگهداری می‌شوند؛ بدون هیچ سرور میانی.
            </p>
            <div className="flex items-center gap-1.5 pt-1 text-xs text-slate-500 dark:text-slate-400">
              <ShieldCheck className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span>فقط مجوز drive.appdata · حداکثر ۵ مگابایت برای هر مورد</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={isAuthorizing || !isScriptReady}
              className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-xl bg-blue-600 px-6 text-sm font-medium text-white transition-colors hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAuthorizing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              <span>اتصال به گوگل</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="h-4 w-4" />
              <span>تنظیمات</span>
            </button>
          </div>
        </div>

        {authError && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <span>{authError}</span>
            <button
              type="button"
              onClick={onDismissError}
              className="font-medium underline cursor-pointer shrink-0"
            >
              بستن
            </button>
          </div>
        )}
      </section>
    );
  }

  return null;
}
