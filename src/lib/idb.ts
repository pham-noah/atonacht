/**
 * The IndexedDB boilerplate both stores in this app need: one lazy connection, a promise for "this transaction has
 * committed", and the two ways of emptying a store.
 *
 * The cache and the version history are separate databases with separate shapes, but they open, await and clear in
 * exactly the same way — and the copy of that, kept twice, was the closest clone in the repo.
 */

/** Builds the key that sits beside a root in a store, so rows of one folder are a contiguous range. */
export const KEYSEP = "\u0000";

/** Resolve when the transaction commits; reject with its error when it fails or aborts. */
export const done = (tx: IDBTransaction) =>
  new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
    tx.onabort = () => rej(tx.error);
  });

/**
 * One connection per store, opened on first use.
 *
 * A failed open is forgotten rather than remembered: the next call tries again, instead of the feature staying dead
 * for the rest of the session because the first attempt came too early.
 */
export function lazyDb(factory: IDBFactory, name: string, upgrade: (db: IDBDatabase) => void) {
  let opened: Promise<IDBDatabase> | undefined;
  return () =>
    (opened ??= new Promise<IDBDatabase>((res, rej) => {
      const req = factory.open(name, 1);
      req.onupgradeneeded = () => upgrade(req.result);
      req.onsuccess = () => res(req.result);
      req.onerror = () => {
        opened = undefined;
        rej(req.error);
      };
    }));
}

/** Empty a store: all of it, or only the rows whose `root` index matches. */
export async function clearByRoot(db: IDBDatabase, store: string, root?: string): Promise<void> {
  const tx = db.transaction(store, "readwrite");
  const s = tx.objectStore(store);
  if (root === undefined) s.clear();
  else {
    const req = s.index("root").openKeyCursor(IDBKeyRange.only(root));
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return;
      s.delete(c.primaryKey);
      c.continue();
    };
  }
  await done(tx);
}
