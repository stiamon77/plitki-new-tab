// Локальное хранилище (IndexedDB): состояние, картинки, запас фонов.
let dbp;
const open = () => dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open('plitki', 1);
  r.onupgradeneeded = () => ['kv', 'img', 'bg'].forEach(s => r.result.createObjectStore(s));
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const wrap = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
export const get = async (s, k) => wrap((await open()).transaction(s).objectStore(s).get(k));
export const keys = async s => wrap((await open()).transaction(s).objectStore(s).getAllKeys());
const write = async (s, fn) => {
  const t = (await open()).transaction(s, 'readwrite');
  fn(t.objectStore(s));
  return new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = t.onabort = () => rej(t.error); });
};
export const put = (s, k, v) => write(s, o => o.put(v, k));
export const del = (s, k) => write(s, o => o.delete(k));
// Прочитать, изменить и записать одной операцией, чтобы две вкладки не затёрли друг друга.
export const update = async (s, k, fn) => {
  const t = (await open()).transaction(s, 'readwrite'), o = t.objectStore(s);
  let out;
  o.get(k).onsuccess = e => { out = fn(e.target.result); o.put(out, k); };
  return new Promise((res, rej) => { t.oncomplete = () => res(out); t.onerror = t.onabort = () => rej(t.error); });
};
