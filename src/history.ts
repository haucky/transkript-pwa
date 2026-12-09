// Past transcripts, kept on this device in IndexedDB.
export interface Entry { id: number; at: number; source: string; text: string }

let dbP: Promise<IDBDatabase> | null = null;
function db() {
  return (dbP ??= new Promise((ok, fail) => {
    const r = indexedDB.open("transkript", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("entries", { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  }));
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const s = (await db()).transaction("entries", mode).objectStore("entries");
  return new Promise((ok, fail) => { const r = fn(s); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
}
export const put = (e: Entry) => tx("readwrite", (s) => s.put(e));
export const remove = (id: number) => tx("readwrite", (s) => s.delete(id));
export const all = async () => (await tx<Entry[]>("readonly", (s) => s.getAll())).sort((a, b) => b.at - a.at);
