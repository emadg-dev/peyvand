export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const POLL_INTERVAL_MS = 5000;

export type ShareItemKind = 'text' | 'image' | 'file';

export interface ShareItem {
  id: string;
  kind: ShareItemKind;
  name: string;
  mimeType: string;
  size: number;
  createdAt: string; // ISO 8601
  modifiedAt: string; // ISO 8601
  /** Cached text content (only populated for kind === 'text' once loaded) */
  textContent?: string;
  /** Short device hint stored in Drive description */
  device?: string;
  /** Whether the full Blob payload is currently cached in IndexedDB */
  hasCachedBlob?: boolean;
}

export interface CreateItemInput {
  kind: ShareItemKind;
  name: string;
  mimeType: string;
  blob: Blob;
  textContent?: string;
  device?: string;
}

export interface SyncChangesResult {
  upserted: ShareItem[];
  removedIds: string[];
  nextPageToken: string;
  /** True when the saved pageToken is invalid/expired and caller should perform full listItems() */
  resetRequired?: boolean;
}

export interface AuthSession {
  accessToken: string;
  expiresAt: number; // unix epoch ms
  email?: string;
}

export class AuthExpiredError extends Error {
  constructor(message = 'نشست گوگل منقضی شده است. لطفاً دوباره وارد شوید.') {
    super(message);
    this.name = 'AuthExpiredError';
  }
}

export class FileTooLargeError extends Error {
  constructor(sizeBytes: number) {
    super(`حجم فایل (${sizeBytes} بایت) بیش از سقف مجاز ۵ مگابایت است.`);
    this.name = 'FileTooLargeError';
  }
}

export class DriveApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'DriveApiError';
    this.status = status;
  }
}
