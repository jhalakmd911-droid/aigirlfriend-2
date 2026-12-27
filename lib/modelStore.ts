import type { CharacterId } from "./types";

const DB_NAME = "ai_gf_3d_models_v1";
const STORE_NAME = "models";

export interface StoredModelMeta {
  name: string;
  size: number;
  updatedAt: number;
}

export interface StoredModelRecord {
  id: CharacterId;
  name: string;
  size: number;
  updatedAt: number;
  buffer: ArrayBuffer;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveCharacterModel(
  id: CharacterId,
  fileName: string,
  buffer: ArrayBuffer
): Promise<StoredModelMeta> {
  const db = await openDb();
  const meta: StoredModelMeta = {
    name: fileName,
    size: buffer.byteLength,
    updatedAt: Date.now(),
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put({ id, ...meta, buffer } satisfies StoredModelRecord);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return meta;
}

export async function loadCharacterModel(id: CharacterId): Promise<StoredModelRecord | null> {
  if (typeof indexedDB === "undefined") return null;
  try {
    const db = await openDb();
    const record = await new Promise<StoredModelRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve((req.result as StoredModelRecord) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record;
  } catch {
    return null;
  }
}

export async function deleteCharacterModel(id: CharacterId): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listStoredModelMeta(): Promise<Record<CharacterId, StoredModelMeta | null>> {
  const out: Record<CharacterId, StoredModelMeta | null> = {
    lily: null,
    emma: null,
    jan: null,
    jin: null,
    maya: null,
  };
  if (typeof indexedDB === "undefined") return out;
  try {
    const db = await openDb();
    const all = await new Promise<StoredModelRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredModelRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    for (const r of all) {
      if (r.id in out) {
        out[r.id] = { name: r.name, size: r.size, updatedAt: r.updatedAt };
      }
    }
  } catch {
    // ignore storage read issues
  }
  return out;
}
