import type { CreateItemInput, ShareItem, SyncChangesResult } from '../types';

/**
 * Abstract storage backend contract for syncing clipboard items across devices.
 * Implementations manage remote CRUD and incremental change polling.
 */
export interface StorageProvider {
  readonly id: string;
  listItems(): Promise<{ items: ShareItem[]; pageToken: string }>;
  getChanges(pageToken: string): Promise<SyncChangesResult>;
  createItem(input: CreateItemInput): Promise<ShareItem>;
  downloadBlob(itemId: string): Promise<Blob>;
  deleteItem(itemId: string): Promise<void>;
}
