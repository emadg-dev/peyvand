import { sanitizeFileName } from './format';

/**
 * Copy plain text to clipboard with iOS Safari textarea fallback.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for iOS Safari / restricted contexts
    }
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.inset = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Convert an image Blob to PNG Blob via canvas (ClipboardItem requires image/png across Safari/Chromium).
 */
async function convertBlobToPng(blob: Blob): Promise<Blob> {
  if (blob.type === 'image/png') return blob;
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image decode failed'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (png) => (png ? resolve(png) : reject(new Error('PNG export failed'))),
        'image/png'
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Copy an image blob to clipboard (uses Promise inside ClipboardItem for iOS Safari compatibility).
 */
export async function copyImageToClipboard(blob: Blob): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.clipboard?.write ||
    typeof ClipboardItem === 'undefined'
  ) {
    return false;
  }
  try {
    const pngPromise = convertBlobToPng(blob);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngPromise })]);
    return true;
  } catch {
    return false;
  }
}

export interface ClipboardReadResult {
  kind: 'text' | 'image' | 'empty' | 'unsupported';
  text?: string;
  blob?: Blob;
  mimeType?: string;
}

/**
 * Read current clipboard content (prefers images when present alongside text).
 */
export async function readFromClipboard(): Promise<ClipboardReadResult> {
  if (typeof navigator === 'undefined' || !navigator.clipboard) {
    return { kind: 'unsupported' };
  }

  if (navigator.clipboard.read) {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((t) => t.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          return { kind: 'image', blob, mimeType: imageType };
        }
      }
      for (const item of items) {
        if (item.types.includes('text/plain')) {
          const blob = await item.getType('text/plain');
          const text = await blob.text();
          if (text.trim().length > 0) {
            return { kind: 'text', text };
          }
        }
      }
      return { kind: 'empty' };
    } catch (err) {
      // Fallback to readText (e.g. older Safari or permission nuance)
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        return { kind: 'unsupported' };
      }
    }
  }

  if (navigator.clipboard.readText) {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim().length > 0) return { kind: 'text', text };
      return { kind: 'empty' };
    } catch {
      return { kind: 'unsupported' };
    }
  }

  return { kind: 'unsupported' };
}

/**
 * Trigger a safe file download with delayed object URL revocation for iOS Safari.
 */
export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const safeName = sanitizeFileName(fileName);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeName;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
