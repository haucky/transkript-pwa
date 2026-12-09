let dbP = null;
function db() {
    return (dbP ??= new Promise((ok, fail) => {
        const r = indexedDB.open("transkript", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("entries", { keyPath: "id" });
        r.onsuccess = () => ok(r.result);
        r.onerror = () => fail(r.error);
    }));
}
async function tx(mode, fn) {
    const s = (await db()).transaction("entries", mode).objectStore("entries");
    return new Promise((ok, fail) => { const r = fn(s); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); });
}
export const put = (e) => tx("readwrite", (s) => s.put(e));
export const remove = (id) => tx("readwrite", (s) => s.delete(id));
export const all = async () => (await tx("readonly", (s) => s.getAll())).sort((a, b) => b.at - a.at);
