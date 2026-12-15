import { openDB, type IDBPDatabase } from 'idb';
import type { OfflineEvidenceItem } from '../types';
import { ApiError } from './api';
import { newIdempotencyKey } from './format';

const DB_NAME = 'buildtrust-offline-vault';
const DB_VERSION = 1;
const STORE_NAME = 'pending_evidence';

interface BuildTrustVaultDB {
  pending_evidence: {
    key: string;
    value: OfflineEvidenceItem;
    indexes: { 'by-created': string };
  };
}

let dbPromise: Promise<IDBPDatabase<BuildTrustVaultDB>> | null = null;

function getDb(): Promise<IDBPDatabase<BuildTrustVaultDB>> {
  dbPromise ??= openDB<BuildTrustVaultDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('by-created', 'createdAt');
      }
    },
  });
  return dbPromise;
}

export async function enqueueOfflineEvidence(params: {
  userId: number;
  projectId: number;
  milestoneId: number;
  milestoneTitle: string;
  file: File;
  gpsNote: string;
  capturedAt?: string;
  idempotencyKey?: string;
}): Promise<OfflineEvidenceItem> {
  const db = await getDb();
  const item: OfflineEvidenceItem = {
    id: newIdempotencyKey(),
    userId: params.userId,
    projectId: params.projectId,
    milestoneId: params.milestoneId,
    milestoneTitle: params.milestoneTitle,
    fileName: params.file.name,
    mimeType: params.file.type || 'application/octet-stream',
    sizeBytes: params.file.size,
    blob: params.file,
    gpsNote: params.gpsNote,
    capturedAt: params.capturedAt || new Date().toISOString(),
    idempotencyKey: params.idempotencyKey || newIdempotencyKey(),
    createdAt: new Date().toISOString(),
  };
  await db.put(STORE_NAME, item);
  return item;
}

export async function listQueuedEvidence(userId?: number): Promise<OfflineEvidenceItem[]> {
  try {
    const db = await getDb();
    const items = await db.getAllFromIndex(STORE_NAME, 'by-created');
    const filtered =
      typeof userId === 'number'
        ? items.filter((item) => item.userId === userId)
        : items;
    return filtered.reverse();
  } catch {
    return [];
  }
}

export async function removeQueuedEvidence(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(STORE_NAME, id);
}

export async function updateQueuedEvidenceError(id: string, lastError: string): Promise<void> {
  const db = await getDb();
  const existing = await db.get(STORE_NAME, id);
  if (existing) {
    existing.lastError = lastError;
    await db.put(STORE_NAME, existing);
  }
}

export interface SyncResult {
  syncedCount: number;
  failedCount: number;
  abortedAuth: boolean;
  errors: string[];
}

async function syncSingleQueuedItem(
  item: OfflineEvidenceItem,
  uploader: (item: OfflineEvidenceItem) => Promise<void>,
  result: SyncResult
): Promise<SyncResult> {
  if (result.abortedAuth) return result;
  try {
    await uploader(item);
    await removeQueuedEvidence(item.id);
    result.syncedCount += 1;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      result.abortedAuth = true;
      return result;
    }
    result.failedCount += 1;
    const msg = err instanceof Error ? err.message : 'Network error during sync';
    result.errors.push(`${item.fileName}: ${msg}`);
    await updateQueuedEvidenceError(item.id, msg);
  }
  return result;
}

export async function syncPendingEvidence(
  userId: number,
  uploader: (item: OfflineEvidenceItem) => Promise<void>
): Promise<SyncResult> {
  const items = await listQueuedEvidence(userId);
  const initial: SyncResult = {
    syncedCount: 0,
    failedCount: 0,
    abortedAuth: false,
    errors: [],
  };
  return items.reduce<Promise<SyncResult>>(
    (chain, item) => chain.then((acc) => syncSingleQueuedItem(item, uploader, acc)),
    Promise.resolve(initial)
  );
}
