/**
 * Original files of imported pieces, kept in IndexedDB (localStorage is far too small for them).
 * With the source kept, a piece can be rebuilt whenever the importers improve, so earlier imports
 * get new notation features (dynamics, pedal, clefs, rhythm repair...) without re-importing by hand.
 */
import type { PieceSource } from '../core/import-source';

const DB = 'noteo-sources', STORE = 'files';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return; }
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const r = run(db.transaction(STORE, mode).objectStore(STORE));
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  } finally { db.close(); }
}

export const saveSource = (id: string, src: PieceSource) => tx('readwrite', (s) => s.put(src, id)).then(() => true, () => false);
export const loadSource = (id: string) => tx<PieceSource | undefined>('readonly', (s) => s.get(id)).catch(() => undefined);
export const deleteSource = (id: string) => tx('readwrite', (s) => s.delete(id)).then(() => true, () => false);
