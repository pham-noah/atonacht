import { KEYSEP as SEP, clearByRoot, done, lazyDb } from "./idb";

export interface CachedNote {
  content: string;
  mtime: number;
  size: number;
}

/** A copy of every note kept in the app's own storage, so the next start can show notes at once and read only what changed. */
export interface NoteCache {
  load(root: string): Promise<Record<string, CachedNote>>;
  put(root: string, notes: Record<string, CachedNote>): Promise<void>;
  remove(root: string, paths: string[]): Promise<void>;
  clear(root?: string): Promise<void>;
}

const DB = "atonacht-cache-v1";
const STORE = "notes";

/** IndexedDB-backed cache. Where IndexedDB isn't available it quietly does nothing, and the app just reads every note as before. */
export function createIdbCache(factory: IDBFactory | null = (globalThis as { indexedDB?: IDBFactory }).indexedDB ?? null): NoteCache {
  if (!factory) return { load: async () => ({}), put: async () => {}, remove: async () => {}, clear: async () => {} };
  const open = lazyDb(factory, DB, (db) => {
    db.createObjectStore(STORE, { keyPath: "key" }).createIndex("root", "root");
  });

  return {
    async load(root) {
      const db = await open();
      const out: Record<string, CachedNote> = {};
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).index("root").openCursor(IDBKeyRange.only(root));
      req.onsuccess = () => {
        const c = req.result;
        if (!c) return;
        const v = c.value as { path: string } & CachedNote;
        out[v.path] = { content: v.content, mtime: v.mtime, size: v.size };
        c.continue();
      };
      await done(tx);
      return out;
    },
    async put(root, notes) {
      const entries = Object.entries(notes);
      if (!entries.length) return;
      const db = await open();
      const tx = db.transaction(STORE, "readwrite");
      const s = tx.objectStore(STORE);
      for (const [path, n] of entries) s.put({ key: root + SEP + path, root, path, ...n });
      await done(tx);
    },
    async remove(root, paths) {
      if (!paths.length) return;
      const db = await open();
      const tx = db.transaction(STORE, "readwrite");
      for (const p of paths) tx.objectStore(STORE).delete(root + SEP + p);
      await done(tx);
    },
    async clear(root) {
      await clearByRoot(await open(), STORE, root);
    },
  };
}

export const noteCache: NoteCache = createIdbCache();
