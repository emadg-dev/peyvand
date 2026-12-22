import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { ClipboardPaste, Loader2, Paperclip, Send, UploadCloud } from 'lucide-react';
import { MAX_FILE_SIZE_BYTES } from '../types';
import { readFromClipboard } from '../utils/clipboard';
import { detectTextDirection, formatBytes } from '../utils/format';

interface ComposerProps {
  disabled: boolean;
  isUploading: boolean;
  onSendText: (text: string) => Promise<boolean>;
  onSendFile: (file: File | Blob, fallbackName?: string) => Promise<boolean>;
  onNotify: (message: string, tone?: 'info' | 'error' | 'success') => void;
}

export function Composer({
  disabled,
  isUploading,
  onSendText,
  onSendFile,
  onNotify,
}: ComposerProps) {
  const [text, setText] = useState('');
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const handleFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;

    for (const file of list) {
      if (file.size > MAX_FILE_SIZE_BYTES) {
        onNotify(`«${file.name}» (${formatBytes(file.size)}) بیش از حد مجاز ۵ مگابایت است.`, 'error');
        continue;
      }
      const ok = await onSendFile(file, file.name);
      if (ok) {
        onNotify(`«${file.name}» ذخیره شد.`, 'success');
      }
    }
  };

  const handleSubmitText = async () => {
    const trimmed = text.trim();
    if (!trimmed || isUploading || disabled) return;
    const ok = await onSendText(trimmed);
    if (ok) {
      setText('');
      onNotify('متن ذخیره و همگام شد.', 'success');
    }
  };

  const handlePasteButton = async () => {
    if (disabled) {
      onNotify('ابتدا وارد حساب گوگل شوید.', 'error');
      return;
    }
    const result = await readFromClipboard();
    if (result.kind === 'image' && result.blob) {
      if (result.blob.size > MAX_FILE_SIZE_BYTES) {
        onNotify('حجم تصویر کلیپ‌بورد بیش از ۵ مگابایت است.', 'error');
        return;
      }
      const ext = result.mimeType?.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
      const ok = await onSendFile(result.blob, `clipboard-${Date.now()}.${ext}`);
      if (ok) onNotify('تصویر از کلیپ‌بورد ارسال شد.', 'success');
      return;
    }
    if (result.kind === 'text' && result.text) {
      const ok = await onSendText(result.text);
      if (ok) onNotify('متن از کلیپ‌بورد ارسال شد.', 'success');
      return;
    }
    if (result.kind === 'empty') {
      onNotify('کلیپ‌بورد خالی است.', 'info');
      return;
    }
    // iOS Safari / restricted context fallback: focus textarea so user can tap native Paste
    textareaRef.current?.focus();
    onNotify('در این مرورگر، کادر متن را لمس کنید و گزینه Paste را بزنید.', 'info');
  };

  const handleTextareaPaste = async (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (disabled) return;
    const clipboardData = e.clipboardData;
    if (!clipboardData) return;

    const files = Array.from(clipboardData.files ?? []);
    if (files.length > 0) {
      e.preventDefault();
      await handleFiles(files);
      return;
    }

    const imageItem = Array.from(clipboardData.items ?? []).find((it) =>
      it.type.startsWith('image/')
    );
    if (imageItem) {
      const file = imageItem.getAsFile();
      if (file) {
        e.preventDefault();
        await handleFiles([file]);
      }
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void handleSubmitText();
    }
  };

  const dir = text.length > 0 ? detectTextDirection(text) : 'rtl';
  const charCount = text.length;

  return (
    <section
      aria-label="ارسال مورد جدید"
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setIsDraggingOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDraggingOver(false);
        }
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingOver(false);
        if (disabled) {
          onNotify('برای ارسال فایل ابتدا وارد حساب گوگل شوید.', 'error');
          return;
        }
        if (e.dataTransfer?.files?.length) {
          void handleFiles(e.dataTransfer.files);
        }
      }}
      className={`relative rounded-2xl border bg-white p-4 transition-colors sm:p-5 dark:bg-slate-900 ${
        isDraggingOver
          ? 'border-blue-500 bg-blue-50/50 dark:border-blue-400 dark:bg-blue-950/30'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">ارسال سریع</h2>
        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          سقف ۵ مگابایت
        </span>
      </div>

      <div className="relative">
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => void handleTextareaPaste(e)}
          onKeyDown={handleKeyDown}
          dir={dir}
          rows={5}
          disabled={disabled || isUploading}
          placeholder="متن بنویسید یا تصویر و فایل را اینجا بچسبانید (Ctrl+V)..."
          className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3 text-sm leading-6 text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none disabled:opacity-60 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500 dark:focus:bg-slate-950"
        />
        {isDraggingOver && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-blue-50/95 text-blue-700 dark:bg-slate-900/95 dark:text-blue-300">
            <UploadCloud className="h-8 w-8" />
            <span className="text-sm font-medium">فایل را برای ارسال رها کنید</span>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handlePasteButton()}
            disabled={disabled || isUploading}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardPaste className="h-4 w-4 shrink-0" />
            <span>چسباندن</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled || isUploading}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Paperclip className="h-4 w-4 shrink-0" />
            <span>انتخاب فایل</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="sr-only"
            aria-label="انتخاب فایل برای ارسال"
            onChange={(e) => {
              if (e.target.files?.length) {
                void handleFiles(e.target.files);
              }
              e.target.value = '';
            }}
          />
        </div>

        <button
          type="button"
          onClick={() => void handleSubmitText()}
          disabled={disabled || isUploading || !text.trim()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-medium text-white transition-colors hover:bg-blue-700 active:scale-[0.98] disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isUploading ? (
            <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          ) : (
            <Send className="h-4 w-4 shrink-0 rtl:rotate-180" />
          )}
          <span>ارسال</span>
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
        <span>پشتیبانی از متن، تصویر و فایل (کشیدن و رها کردن یا Ctrl+V)</span>
        {charCount > 0 && (
          <span className="tabular-nums font-mono">{charCount} کاراکتر</span>
        )}
      </div>
    </section>
  );
}
