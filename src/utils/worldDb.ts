import JSZip from 'jszip';
import { generateUuid } from './prismLogic';
import type { PrismWorldRecord } from './prismInstanceLogic';

const DB_NAME = 'prism_client_isolated_worlds_v1';
const DB_VERSION = 1;
const STORE_META = 'worlds_meta';
const STORE_BLOBS = 'worlds_blobs';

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
    req.onerror = () => reject(req.error || new Error('Could not open PRISM world storage.'));
  });
}

export async function listPrismWorlds(): Promise<PrismWorldRecord[]> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).getAll();
      req.onsuccess = () => {
        const items = (req.result as PrismWorldRecord[]) || [];
        items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function savePrismWorld(record: PrismWorldRecord, blob?: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const stores = blob ? [STORE_META, STORE_BLOBS] : [STORE_META];
    const tx = db.transaction(stores, 'readwrite');
    tx.objectStore(STORE_META).put(record);
    if (blob) {
      tx.objectStore(STORE_BLOBS).put(blob, record.id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed saving PRISM world.'));
  });
}

export async function getPrismWorldBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_BLOBS, 'readonly');
      const req = tx.objectStore(STORE_BLOBS).get(id);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deletePrismWorld(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_META, STORE_BLOBS], 'readwrite');
    tx.objectStore(STORE_META).delete(id);
    tx.objectStore(STORE_BLOBS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function importMcworldCopy(
  file: File,
  bedrockVersion: string,
  source: 'imported' | 'restored' = 'imported'
): Promise<{ world?: PrismWorldRecord; error?: string }> {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.mcworld') && !lower.endsWith('.zip')) {
    return { error: 'Select a .mcworld or .zip world backup file.' };
  }

  let detectedName = file.name.replace(/\.(mcworld|zip)$/i, '').replace(/[_-]+/g, ' ').trim();
  try {
    const zip = await JSZip.loadAsync(file);
    const entries = Object.values(zip.files).filter((f) => !f.dir);
    if (entries.length === 0) {
      return { error: 'The selected world archive is empty.' };
    }
    const levelNameEntry = entries.find((e) => e.name.toLowerCase().endsWith('levelname.txt'));
    if (levelNameEntry) {
      const text = (await levelNameEntry.async('text')).trim();
      if (text) detectedName = text.slice(0, 40);
    }
  } catch {
    return { error: 'Could not read archive. Ensure it is a valid ZIP-based .mcworld backup.' };
  }

  const now = new Date().toISOString();
  const slug = detectedName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'world';
  const record: PrismWorldRecord = {
    id: `world-${generateUuid().slice(0, 8)}`,
    name: detectedName || 'Imported World',
    mode: 'survival',
    seed: 'From archive',
    bedrockVersion,
    source,
    sizeBytes: file.size,
    hasBinaryArchive: true,
    fileName: `${slug}.mcworld`,
    createdAt: now,
    updatedAt: now,
    backupCount: 1,
  };

  // Copies the uploaded blob into PRISM's isolated IndexedDB — never moves or deletes originals
  const copiedBlob = new Blob([await file.arrayBuffer()], { type: 'application/zip' });
  await savePrismWorld(record, copiedBlob);
  return { world: record };
}

export async function exportPrismWorldArchive(record: PrismWorldRecord): Promise<Blob> {
  const existing = await getPrismWorldBlob(record.id);
  if (existing) {
    return existing;
  }

  // Build a clean minimal valid .mcworld backup metadata package for newly created PRISM worlds
  const zip = new JSZip();
  zip.file('levelname.txt', record.name);
  zip.file(
    'prism_world_meta.json',
    JSON.stringify(
      {
        schema: 'prism-world-v1',
        id: record.id,
        name: record.name,
        mode: record.mode,
        seed: record.seed,
        bedrockVersion: record.bedrockVersion,
        createdAt: record.createdAt,
        note: 'Metadata-only PRISM world scaffold. Create a playable world in your isolated Minecraft instance and import its .mcworld backup here for full binary backups.',
      },
      null,
      2
    )
  );
  return zip.generateAsync({ type: 'blob' });
}
