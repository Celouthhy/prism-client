import { generateUuid } from './prismLogic';

export interface ScreenshotRecord {
  id: string;
  title: string;
  profileName: string;
  capturedAt: string;
  sizeBytes: number;
  mimeType: string;
}

const DB_NAME = 'prism_client_screenshots_v1';
const DB_VERSION = 1;
const STORE_META = 'shots_meta';
const STORE_BLOBS = 'shots_blobs';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open screenshot vault.'));
  });
}

export async function listScreenshots(): Promise<(ScreenshotRecord & { url: string })[]> {
  try {
    const db = await openDb();
    const meta: ScreenshotRecord[] = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).getAll();
      req.onsuccess = () => resolve((req.result as ScreenshotRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    meta.sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));

    const results: (ScreenshotRecord & { url: string })[] = [];
    for (const item of meta) {
      const blob: Blob | null = await new Promise((resolve) => {
        const tx = db.transaction(STORE_BLOBS, 'readonly');
        const req = tx.objectStore(STORE_BLOBS).get(item.id);
        req.onsuccess = () => resolve((req.result as Blob) || null);
        req.onerror = () => resolve(null);
      });
      if (blob) {
        results.push({ ...item, url: URL.createObjectURL(blob) });
      }
    }
    return results;
  } catch {
    return [];
  }
}

export async function saveScreenshotFile(
  file: File,
  profileName: string
): Promise<ScreenshotRecord> {
  const db = await openDb();
  const record: ScreenshotRecord = {
    id: `shot-${generateUuid().slice(0, 8)}`,
    title: file.name.replace(/\.[^.]+$/, '').slice(0, 36) || 'PRISM Capture',
    profileName,
    capturedAt: new Date().toISOString(),
    sizeBytes: file.size,
    mimeType: file.type || 'image/png',
  };
  const blob = new Blob([await file.arrayBuffer()], { type: record.mimeType });
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).put(record);
    tx.objectStore(STORE_BLOBS).put(blob, record.id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return record;
}

export async function deleteScreenshot(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).delete(id);
    tx.objectStore(STORE_BLOBS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getScreenshotBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).get(id);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}
