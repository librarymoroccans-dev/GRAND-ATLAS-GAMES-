// IndexedDB wrapper: schema, migrations and small promise helpers.
const DB_NAME = 'english-trainer';
const DB_VERSION = 2;

export const CONTENT_STORES = ['words', 'grammar', 'readings', 'exercises', 'dialogues', 'speaking'];
export const USER_STORES = ['srs', 'progress', 'sessions', 'quizResults', 'notebook', 'bookmarks'];

let dbPromise = null;

export function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = e => migrate(req.result, e.oldVersion);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dbPromise.catch(() => { dbPromise = null; });
  }
  return dbPromise;
}

// Add a new `if (old < N)` block and raise DB_VERSION for every future schema change.
function migrate(db, old) {
  if (old < 1) {
    db.createObjectStore('meta', { keyPath: 'key' });

    // Content (replaced from JSON when contentVersion changes)
    const words = db.createObjectStore('words', { keyPath: 'id' });
    words.createIndex('level', 'level');
    words.createIndex('category', 'category');
    for (const n of ['grammar', 'readings', 'dialogues']) {
      db.createObjectStore(n, { keyPath: 'id' }).createIndex('level', 'level');
    }
    const ex = db.createObjectStore('exercises', { keyPath: 'id' });
    ex.createIndex('type', 'type');
    ex.createIndex('level', 'level');

    // User data (never touched by content updates)
    const srs = db.createObjectStore('srs', { keyPath: 'wordId' });
    srs.createIndex('due', 'due');
    srs.createIndex('status', 'status');
    db.createObjectStore('progress', { keyPath: 'key' }).createIndex('type', 'type');
    db.createObjectStore('sessions', { keyPath: 'id', autoIncrement: true }).createIndex('date', 'date');
    db.createObjectStore('quizResults', { keyPath: 'id', autoIncrement: true }).createIndex('ts', 'ts');
    db.createObjectStore('notebook', { keyPath: 'id', autoIncrement: true });
    db.createObjectStore('bookmarks', { keyPath: 'key' }).createIndex('type', 'type');
  }
  if (old < 2) {
    // Phase 7: pronunciation content. Existing user data is untouched.
    db.createObjectStore('speaking', { keyPath: 'id' }).createIndex('level', 'level');
  }
}

const wrap = req => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
const txDone = tx => new Promise((res, rej) => {
  tx.oncomplete = () => res();
  tx.onerror = () => rej(tx.error);
  tx.onabort = () => rej(tx.error || new Error('Transaction aborted'));
});

async function os(name, mode = 'readonly') {
  const db = await openDB();
  return db.transaction(name, mode).objectStore(name);
}

export async function get(name, key) { return wrap((await os(name)).get(key)); }
export async function getAll(name) { return wrap((await os(name)).getAll()); }
export async function count(name) { return wrap((await os(name)).count()); }
export async function put(name, value) { return wrap((await os(name, 'readwrite')).put(value)); }
export async function remove(name, key) { return wrap((await os(name, 'readwrite')).delete(key)); }
export async function byIndex(name, index, query) { return wrap((await os(name)).index(index).getAll(query)); }

// Atomically replace the whole contents of several stores: { storeName: [records] }.
export async function replaceMany(map) {
  const db = await openDB();
  const names = Object.keys(map);
  const tx = db.transaction(names, 'readwrite');
  for (const n of names) {
    const store = tx.objectStore(n);
    store.clear();
    for (const item of map[n]) store.put(item);
  }
  return txDone(tx);
}
