import { useEffect, useState, type ReactNode } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Paperclip,
  Trash2,
} from 'lucide-react';
import type { ShareItem } from '../types';
import { copyImageToClipboard, copyTextToClipboard, triggerBlobDownload } from '../utils/clipboard';
import {
  detectTextDirection,
  formatBytes,
  formatRelativeTimeFa,
  isLikelyTextMime,
  isSafeHttpUrl,
} from '../utils/format';

interface HistoryItemCardProps {
  item: ShareItem;
  nowMs: number;
  canMutate: boolean;
  loadItemBlob: (item: ShareItem) => Promise<Blob | null>;
  onDelete: (id: string) => Promise<boolean>;
  onPreviewImage: (item: ShareItem, objectUrl: string, blob: Blob) => void;
  onNotify: (message: string, tone?: 'info' | 'error' | 'success') => void;
}

const URL_REGEX = /(https?:\/\/[^\s<>"']+)/g;

function renderSafeLinkedText(text: string): ReactNode[] {
  const parts = text.split(URL_REGEX);
  return parts.map((part, idx) => {
    if (part.startsWith('http://') || part.startsWith('https://')) {
      if (isSafeHttpUrl(part)) {
        return (
          <a
            key={idx}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 underline decoration-blue-300 underline-offset-2 hover:text-blue-700 dark:text-blue-400 dark:decoration-blue-700 dark:hover:text-blue-300 break-all"
          >
            {part}
          </a>
        );
      }
    }
    return <span key={idx}>{part}</span>;
  });
}

export function HistoryItemCard({
  item,
  nowMs,
  canMutate,
  loadItemBlob,
  onDelete,
  onPreviewImage,
  onNotify,
}: HistoryItemCardProps) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [isLoadingMedia, setIsLoadingMedia] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [expanded, setExpanded] = useState(false);

  // Lazily load image previews from IndexedDB cache or Drive
  useEffect(() => {
    if (item.kind !== 'image') return;
    let active = true;
    let createdUrl: string | null = null;
    setIsLoadingMedia(true);
    setMediaError(false);

    loadItemBlob(item)
      .then((blob) => {
        if (!active) return;
        if (!blob) {
          setMediaError(true);
          return;
        }
        createdUrl = URL.createObjectURL(blob);
        setImageBlob(blob);
        setImageUrl(createdUrl);
      })
      .catch(() => {
        if (active) setMediaError(true);
      })
      .finally(() => {
        if (active) setIsLoadingMedia(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [item.id, item.kind, item.modifiedAt, loadItemBlob]);

  const markCopied = () => {
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleCopy = async () => {
    if (item.kind === 'text') {
      let content = item.textContent;
      if (content === undefined) {
        const blob = await loadItemBlob(item);
        if (!blob) {
          onNotify('دریافت متن ممکن نشد.', 'error');
          return;
        }
        content = await blob.text();
      }
      const ok = await copyTextToClipboard(content);
      if (ok) {
        markCopied();
        onNotify('متن کپی شد.', 'success');
      } else {
        onNotify('کپی انجام نشد.', 'error');
      }
      return;
    }

    if (item.kind === 'image') {
      const blob = imageBlob ?? (await loadItemBlob(item));
      if (!blob) {
        onNotify('دریافت تصویر ممکن نشد.', 'error');
        return;
      }
      const ok = await copyImageToClipboard(blob);
      if (ok) {
        markCopied();
        onNotify('تصویر در کلیپ‌بورد کپی شد.', 'success');
      } else {
        onNotify('مرورگر اجازه کپی مستقیم تصویر را نداد؛ از دکمه دانلود استفاده کنید.', 'info');
      }
      return;
    }

    // File item: copy text content if text-based, otherwise copy file name
    if (isLikelyTextMime(item.mimeType, item.name) && item.size <= 512 * 1024) {
      const blob = await loadItemBlob(item);
      if (blob) {
        const ok = await copyTextToClipboard(await blob.text());
        if (ok) {
          markCopied();
          onNotify('محتوای فایل کپی شد.', 'success');
          return;
        }
      }
    }
    const ok = await copyTextToClipboard(item.name);
    if (ok) {
      markCopied();
      onNotify('نام فایل کپی شد.', 'success');
    }
  };

  const handleDownload = async () => {
    setIsDownloading(true);
    try {
      const blob =
        item.kind === 'text' && item.textContent !== undefined
          ? new Blob([item.textContent], { type: 'text/plain;charset=utf-8' })
          : (imageBlob ?? (await loadItemBlob(item)));
      if (!blob) {
        onNotify('دریافت فایل برای دانلود ناموفق بود.', 'error');
        return;
      }
      triggerBlobDownload(blob, item.name);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleConfirmDelete = async () => {
    setIsDeleting(true);
    const ok = await onDelete(item.id);
    setIsDeleting(false);
    setConfirmDelete(false);
    if (ok) {
      onNotify('مورد حذف شد.', 'info');
    }
  };

  const textContent = item.textContent ?? '';
  const isLongText = item.kind === 'text' && (textContent.length > 260 || textContent.split('\n').length > 5);
  const textDir = item.kind === 'text' ? detectTextDirection(textContent) : 'rtl';
  const kindLabel = item.kind === 'text' ? 'متن' : item.kind === 'image' ? 'تصویر' : 'فایل';

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 transition-colors dark:border-slate-800 dark:bg-slate-900">
      {/* Unboxed quiet metadata row */}
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          {item.kind === 'text' && <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />}
          {item.kind === 'image' && <ImageIcon className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />}
          {item.kind === 'file' && <Paperclip className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />}
          <span className="font-medium text-slate-700 dark:text-slate-300 shrink-0">{kindLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums shrink-0">{formatBytes(item.size)}</span>
          {item.device && (
            <>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline font-mono truncate">{item.device}</span>
            </>
          )}
        </div>
        <time
          dateTime={item.createdAt}
          className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0"
        >
          {formatRelativeTimeFa(item.createdAt, nowMs)}
        </time>
      </div>

      {/* Body */}
      {item.kind === 'text' && (
        <div>
          {item.textContent === undefined ? (
            <div className="flex items-center gap-2 py-2 text-sm text-slate-400 dark:text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>در حال بارگذاری متن...</span>
            </div>
          ) : (
            <>
              <div
                dir={textDir}
                className={`whitespace-pre-wrap break-words text-sm leading-6 text-slate-900 dark:text-slate-100 ${
                  !expanded && isLongText ? 'line-clamp-5' : ''
                }`}
              >
                {renderSafeLinkedText(textContent)}
              </div>
              {isLongText && (
                <button
                  type="button"
                  onClick={() => setExpanded((e) => !e)}
                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 cursor-pointer"
                >
                  {expanded ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" />
                      <span>بستن</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" />
                      <span>نمایش کامل</span>
                    </>
                  )}
                </button>
              )}
            </>
          )}
        </div>
      )}

      {item.kind === 'image' && (
        <div className="space-y-2">
          <div className="relative overflow-hidden rounded-xl border border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
            {isLoadingMedia && (
              <div className="flex h-44 items-center justify-center text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            )}
            {!isLoadingMedia && mediaError && (
              <div className="flex h-36 flex-col items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <ImageIcon className="h-6 w-6 opacity-60" />
                <span>پیش‌نمایش در حافظه نیست</span>
              </div>
            )}
            {!isLoadingMedia && imageUrl && imageBlob && (
              <button
                type="button"
                onClick={() => onPreviewImage(item, imageUrl, imageBlob)}
                className="group relative block w-full text-start cursor-pointer focus-visible:outline-2 focus-visible:outline-blue-600"
                aria-label={`بزرگ‌نمایی ${item.name}`}
              >
                <img
                  src={imageUrl}
                  alt={item.name}
                  referrerPolicy="no-referrer"
                  className="max-h-72 w-full object-contain bg-slate-50 dark:bg-slate-950"
                />
                <span className="absolute bottom-2 left-2 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900/70 text-white opacity-0 transition-opacity group-hover:opacity-100">
                  <Maximize2 className="h-4 w-4" />
                </span>
              </button>
            )}
          </div>
          <p dir="ltr" className="truncate text-right text-xs font-mono text-slate-500 dark:text-slate-400">
            {item.name}
          </p>
        </div>
      )}

      {item.kind === 'file' && (
        <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3.5 py-3 dark:bg-slate-950/70">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <Paperclip className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p dir="ltr" className="truncate text-right text-sm font-medium text-slate-900 dark:text-slate-100">
              {item.name}
            </p>
            <p dir="ltr" className="truncate text-right text-xs font-mono text-slate-500 dark:text-slate-400">
              {item.mimeType}
            </p>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800/80">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? (
              <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <Copy className="h-4 w-4 shrink-0" />
            )}
            <span>{copied ? 'کپی شد' : 'کپی'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={isDownloading}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isDownloading ? (
              <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            ) : (
              <Download className="h-4 w-4 shrink-0" />
            )}
            <span>دانلود</span>
          </button>
        </div>

        {confirmDelete ? (
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500 dark:text-slate-400">حذف شود؟</span>
            <button
              type="button"
              onClick={() => void handleConfirmDelete()}
              disabled={isDeleting || !canMutate}
              className="inline-flex min-h-[36px] items-center rounded-lg bg-red-600 px-2.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50 cursor-pointer"
            >
              {isDeleting ? '...' : 'بله'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              disabled={isDeleting}
              className="inline-flex min-h-[36px] items-center rounded-lg px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              لغو
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            disabled={!canMutate}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400 whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="حذف مورد"
          >
            <Trash2 className="h-4 w-4 shrink-0" />
            <span>حذف</span>
          </button>
        )}
      </div>
    </article>
  );
}
