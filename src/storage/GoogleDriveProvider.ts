import {
  AuthExpiredError,
  DriveApiError,
  FileTooLargeError,
  MAX_FILE_SIZE_BYTES,
  type CreateItemInput,
  type ShareItem,
  type ShareItemKind,
  type SyncChangesResult,
} from '../types';
import type { StorageProvider } from './StorageProvider';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const FILE_FIELDS = 'id,name,mimeType,size,createdTime,modifiedTime,trashed,appProperties,description';

interface DriveFileResource {
  id: string;
  name?: string;
  mimeType?: string;
  size?: string;
  createdTime?: string;
  modifiedTime?: string;
  trashed?: boolean;
  appProperties?: Record<string, string>;
  description?: string;
}

interface DriveListResponse {
  files?: DriveFileResource[];
  nextPageToken?: string;
}

interface DriveChangesResponse {
  nextPageToken?: string;
  newStartPageToken?: string;
  changes?: Array<{
    fileId: string;
    removed?: boolean;
    file?: DriveFileResource;
  }>;
}

function inferKind(file: DriveFileResource): ShareItemKind {
  const propKind = file.appProperties?.peyvandKind;
  if (propKind === 'text' || propKind === 'image' || propKind === 'file') {
    return propKind;
  }
  const mime = file.mimeType || '';
  if (mime.startsWith('image/')) return 'image';
  if (mime === 'text/plain' && (file.name?.startsWith('note-') || file.description === 'text')) {
    return 'text';
  }
  return 'file';
}

function mapDriveFileToShareItem(file: DriveFileResource): ShareItem {
  const now = new Date().toISOString();
  const createdAt = file.createdTime || file.modifiedTime || now;
  const modifiedAt = file.modifiedTime || createdAt;
  const rawDevice = file.appProperties?.peyvandDevice;
  return {
    id: file.id,
    kind: inferKind(file),
    name: file.name || 'بدون نام',
    mimeType: file.mimeType || 'application/octet-stream',
    size: Number(file.size ?? 0),
    createdAt,
    modifiedAt,
    device: rawDevice || undefined,
  };
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]/g, ' ').slice(0, 100);
}

/**
 * Direct browser-to-Google-Drive REST API implementation.
 * Uses only the `drive.appdata` scope and stores one Drive file per shared item
 * inside the user's hidden `appDataFolder`.
 */
export class GoogleDriveProvider implements StorageProvider {
  readonly id = 'google-drive-appdata';
  private getAccessToken: () => string | null;

  constructor(getAccessToken: () => string | null) {
    this.getAccessToken = getAccessToken;
  }

  private async request(url: string, init: RequestInit = {}): Promise<Response> {
    const token = this.getAccessToken();
    if (!token) {
      throw new AuthExpiredError();
    }

    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);

    const res = await fetch(url, { ...init, headers });

    if (res.status === 401) {
      throw new AuthExpiredError();
    }

    if (!res.ok) {
      let message = `خطای ارتباط با گوگل درایو (${res.status})`;
      try {
        const body = (await res.json()) as { error?: { message?: string } };
        if (body?.error?.message) {
          message = `${message}: ${body.error.message}`;
        }
      } catch {
        // Ignore JSON parse errors
      }
      throw new DriveApiError(res.status, message);
    }

    return res;
  }

  private async getStartPageToken(): Promise<string> {
    const res = await this.request(
      `${DRIVE_API_BASE}/changes/startPageToken?spaces=appDataFolder`
    );
    const data = (await res.json()) as { startPageToken: string };
    return data.startPageToken;
  }

  async listItems(): Promise<{ items: ShareItem[]; pageToken: string }> {
    // Capture startPageToken before listing so concurrent changes are never lost.
    const pageToken = await this.getStartPageToken();
    const collected: DriveFileResource[] = [];
    let nextPageToken: string | undefined;

    do {
      const params = new URLSearchParams({
        spaces: 'appDataFolder',
        q: 'trashed = false',
        orderBy: 'createdTime desc',
        pageSize: '100',
        fields: `nextPageToken,files(${FILE_FIELDS})`,
      });
      if (nextPageToken) params.set('pageToken', nextPageToken);

      const res = await this.request(`${DRIVE_API_BASE}/files?${params.toString()}`);
      const data = (await res.json()) as DriveListResponse;
      if (data.files) {
        collected.push(...data.files);
      }
      nextPageToken = data.nextPageToken;
    } while (nextPageToken);

    const items = collected
      .filter((f) => !f.trashed)
      .map(mapDriveFileToShareItem)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return { items, pageToken };
  }

  async getChanges(pageToken: string): Promise<SyncChangesResult> {
    const upsertedMap = new Map<string, ShareItem>();
    const removedSet = new Set<string>();
    let currentToken: string | undefined = pageToken;
    let finalToken = pageToken;

    try {
      while (currentToken) {
        const params = new URLSearchParams({
          pageToken: currentToken,
          spaces: 'appDataFolder',
          includeRemoved: 'true',
          pageSize: '100',
          fields: `nextPageToken,newStartPageToken,changes(fileId,removed,file(${FILE_FIELDS}))`,
        });

        const res = await this.request(`${DRIVE_API_BASE}/changes?${params.toString()}`);
        const data = (await res.json()) as DriveChangesResponse;

        for (const change of data.changes ?? []) {
          if (change.removed || change.file?.trashed) {
            upsertedMap.delete(change.fileId);
            removedSet.add(change.fileId);
          } else if (change.file) {
            removedSet.delete(change.fileId);
            upsertedMap.set(change.file.id, mapDriveFileToShareItem(change.file));
          }
        }

        if (data.nextPageToken) {
          currentToken = data.nextPageToken;
        } else {
          finalToken = data.newStartPageToken || currentToken;
          currentToken = undefined;
        }
      }
    } catch (err) {
      if (err instanceof DriveApiError && (err.status === 410 || err.status === 404)) {
        return { upserted: [], removedIds: [], nextPageToken: '', resetRequired: true };
      }
      throw err;
    }

    return {
      upserted: Array.from(upsertedMap.values()),
      removedIds: Array.from(removedSet),
      nextPageToken: finalToken,
    };
  }

  async createItem(input: CreateItemInput): Promise<ShareItem> {
    if (input.blob.size > MAX_FILE_SIZE_BYTES) {
      throw new FileTooLargeError(input.blob.size);
    }

    const boundary = `peyvand_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const safeMime = input.mimeType || input.blob.type || 'application/octet-stream';
    const metadata: Record<string, unknown> = {
      name: input.name,
      parents: ['appDataFolder'],
      mimeType: safeMime,
      description: input.kind === 'text' ? 'text' : undefined,
      appProperties: {
        peyvandKind: input.kind,
        peyvandV: '1',
        ...(input.device ? { peyvandDevice: sanitizeHeaderValue(input.device).slice(0, 60) } : {}),
      },
    };

    const body = new Blob(
      [
        `--${boundary}\r\n`,
        'Content-Type: application/json; charset=UTF-8\r\n\r\n',
        JSON.stringify(metadata),
        `\r\n--${boundary}\r\n`,
        `Content-Type: ${safeMime}\r\n\r\n`,
        input.blob,
        `\r\n--${boundary}--`,
      ],
      { type: `multipart/related; boundary=${boundary}` }
    );

    const res = await this.request(
      `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=${encodeURIComponent(FILE_FIELDS)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body,
      }
    );

    const created = (await res.json()) as DriveFileResource;
    const item = mapDriveFileToShareItem(created);
    return {
      ...item,
      textContent: input.textContent,
      hasCachedBlob: true,
    };
  }

  async downloadBlob(itemId: string): Promise<Blob> {
    const res = await this.request(
      `${DRIVE_API_BASE}/files/${encodeURIComponent(itemId)}?alt=media`
    );
    return await res.blob();
  }

  async deleteItem(itemId: string): Promise<void> {
    await this.request(`${DRIVE_API_BASE}/files/${encodeURIComponent(itemId)}`, {
      method: 'DELETE',
    });
  }
}
