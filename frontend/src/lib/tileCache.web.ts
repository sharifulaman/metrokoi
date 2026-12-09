/**
 * Web version of the offline map tiles. localStorage holds only ~5 MB, which a few 3D tiles fill, so tiles were
 * never really kept in the browser. This keeps them in IndexedDB (hundreds of MB) and mirrors them in memory so the
 * calls stay synchronous like the native version. The mirror is filled when the app starts, long before the 3D map asks.
 */
const DB = 'metro-koi-tiles';
const STORE = 'tiles';
const MAX_TILES = 150;

const mem = new Map<string, { data: string; at: number }>();
let db: IDBDatabase | null = null;

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

if (typeof window !== 'undefined') {
  void open().then((d) => {
    db = d;
    if (!d) return;
    try {
      const cur = d.transaction(STORE, 'readonly').objectStore(STORE).openCursor();
      cur.onsuccess = () => {
        const c = cur.result;
        if (!c) return;
        const v = c.value as { data: string; at: number };
        if (!mem.has(String(c.key))) mem.set(String(c.key), v);
        c.continue();
      };
    } catch {
      // unreadable: tiles are fetched again
    }
  });
}

/** A saved tile as the JSON text the 3D page stored, or null. */
export function getTile(key: string): string | null {
  return mem.get(key)?.data ?? null;
}

export function putTile(key: string, data: string): void {
  const at = Date.now();
  mem.set(key, { data, at });
  // newest last: drop the oldest beyond the limit
  if (mem.size > MAX_TILES) {
    const old = [...mem.entries()].sort((a, b) => a[1].at - b[1].at).slice(0, mem.size - MAX_TILES);
    for (const [k] of old) {
      mem.delete(k);
      try {
        db?.transaction(STORE, 'readwrite').objectStore(STORE).delete(k);
      } catch {
        // ignore
      }
    }
  }
  try {
    db?.transaction(STORE, 'readwrite').objectStore(STORE).put({ data, at }, key);
  } catch {
    // storage full or unavailable: the map still works, it just is not saved
  }
}

/** How many map tiles are saved in this browser. */
export function tileCount(): number {
  return mem.size;
}
