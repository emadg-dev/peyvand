import { LogIn, LogOut, Moon, RefreshCw, Settings, Sun } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  isDark: boolean;
  onToggleTheme: () => void;
  isConfigured: boolean;
  isAuthenticated: boolean;
  isSyncing: boolean;
  isOnline: boolean;
  isSettingsOpen: boolean;
  onToggleSettings: () => void;
  onGoHome: () => void;
  onSync: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function Header({
  isDark,
  onToggleTheme,
  isConfigured,
  isAuthenticated,
  isSyncing,
  isOnline,
  isSettingsOpen,
  onToggleSettings,
  onGoHome,
  onSync,
  onSignIn,
  onSignOut,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 pt-[env(safe-area-inset-top)] backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/85">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <button
          type="button"
          onClick={onGoHome}
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 text-slate-900 dark:text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded-lg cursor-pointer"
        >
          <img
            src={`${import.meta.env.BASE_URL}icon.svg`}
            alt=""
            className="h-7 w-7 rounded-lg"
            referrerPolicy="no-referrer"
          />
          <span className="text-lg font-bold tracking-tight">پیوند</span>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton />

          {isAuthenticated && !isSettingsOpen && (
            <button
              type="button"
              onClick={onSync}
              disabled={isSyncing || !isOnline}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
              aria-label="همگام‌سازی اکنون"
              title="همگام‌سازی اکنون"
            >
              <RefreshCw className={`h-[18px] w-[18px] ${isSyncing ? 'animate-spin text-blue-600 dark:text-blue-400' : ''}`} />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleSettings}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors cursor-pointer ${
              isSettingsOpen
                ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100'
            }`}
            aria-label="تنظیمات"
            aria-pressed={isSettingsOpen}
            title="تنظیمات"
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
            aria-label={isDark ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
            title={isDark ? 'حالت روشن' : 'حالت تاریک'}
          >
            {isDark ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>

          {isAuthenticated ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="قطع اتصال از گوگل"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">قطع اتصال</span>
            </button>
          ) : (
            isConfigured && (
              <button
                type="button"
                onClick={onSignIn}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="h-4 w-4 shrink-0" />
                <span>اتصال</span>
              </button>
            )
          )}
        </div>
      </div>
    </header>
  );
}
