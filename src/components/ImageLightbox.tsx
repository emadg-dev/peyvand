import { useEffect } from 'react';
import { Copy, Download, X } from 'lucide-react';
import type { ShareItem } from '../types';
import { copyImageToClipboard, triggerBlobDownload } from '../utils/clipboard';

interface ImageLightboxProps {
  item: ShareItem;
  objectUrl: string;
  blob: Blob;
  onClose: () => void;
  onNotify: (message: string, tone?: 'info' | 'error' | 'success') => void;
}

export function ImageLightbox({ item, objectUrl, blob, onClose, onNotify }: ImageLightboxProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={item.name}
      onClick={onClose}
    >
      <div
        className="flex items-center justify-between gap-4 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <p dir="ltr" className="min-w-0 truncate text-right text-sm font-mono text-slate-200">
          {item.name}
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={async () => {
              const ok = await copyImageToClipboard(blob);
              onNotify(
                ok ? 'تصویر کپی شد.' : 'مرورگر اجازه کپی مستقیم تصویر را نداد.',
                ok ? 'success' : 'info'
              );
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20 cursor-pointer"
          >
            <Copy className="h-4 w-4" />
            <span className="hidden sm:inline">کپی</span>
          </button>
          <button
            type="button"
            onClick={() => triggerBlobDownload(blob, item.name)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-white/10 px-3 text-xs font-medium text-white hover:bg-white/20 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">دانلود</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            aria-label="بستن پیش‌نمایش"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div
        className="flex flex-1 items-center justify-center p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        onClick={onClose}
      >
        <img
          src={objectUrl}
          alt={item.name}
          referrerPolicy="no-referrer"
          className="max-h-full max-w-full rounded-lg object-contain"
          onClick={(e) => e.stopPropagation()}
        />
      </div>
    </div>
  );
}
