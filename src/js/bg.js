// Фон: цвет, своя картинка, папка backgrounds или подбор из интернета (Wallhaven).
import * as db from './db.js';
import { cfg, imageUrl } from './state.js';
import { shrink } from './image.js';
import { fetchWeb, webKey, sources, reportUse } from './web.js';

const KEEP = 4; // столько фонов лежит в запасе: смена работает и без доступа к папке или сети
const PERIOD = { tab: 0, hour: 36e5, day: 864e5 };
const META = { folder: 'bgmeta', web: 'webmeta' };
let shown = '', url = '';
export let folderCount = null;
export let webState = '';
const told = new Set();
export const onBg = fn => told.add(fn);
const tell = s => { webState = s; told.forEach(f => f()); };

const el = () => document.getElementById('bg');
function paint(src) {
  credit(null);
  el().style.backgroundColor = cfg('bgColor');
  el().style.backgroundImage = src ? `url("${src}")` : 'none';
  el().dataset.fit = cfg('bgFit');
  const [r, g, b] = [1, 3, 5].map(i => parseInt(cfg('bgColor').slice(i, i + 2), 16));
  document.documentElement.dataset.back = !src && .299 * r + .587 * g + .114 * b > 150 ? 'light' : 'dark'; // подписи читаются на любом цвете
  document.documentElement.style.setProperty('--dim', src ? cfg('bgDim') / 100 : 0);
}
export let credit = () => {};
export const onCredit = fn => { credit = fn; };
async function showCached(name) {
  const b = await db.get('bg', name); if (!b) return false;
  if (b.url) { // Unsplash: показываем с его сервера
    const i = new Image(); i.src = b.url;
    try { await i.decode(); } catch { return false; }
    shown = name; paint(b.url); credit(b);
    if (b.used) { reportUse(b.used); await db.put('bg', name, { ...b, used: '' }); }
    return true;
  }
  if (shown !== name) { if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b); shown = name; }
  paint(url); credit(name.startsWith('web:') ? { wh: name.slice(4) } : { file: name }); return true;
}
// Режим mix чередует оба источника; какой сейчас на экране, помнит запись mix.
const uses = src => cfg('bgMode') === src || cfg('bgMode') === 'mix';
export const usesWeb = () => uses('web'), usesFolder = () => uses('folder');
const active = async () => cfg('bgMode') !== 'mix' ? cfg('bgMode') : (await db.get('kv', 'mix'))?.src ?? 'web';
const readMeta = async src => await db.get('kv', META[src]) ?? { list: [] };
const due = m => cfg('bgRotate') !== 'off' && Date.now() - (m.at ?? 0) >= (PERIOD[cfg('bgRotate')] ?? 864e5);
const fallback = async () => paint(await imageUrl(cfg('bgImage'))); // пока показать нечего — прежняя картинка

export async function applyBg(opening = false) {
  if (cfg('bgMode') === 'image') return paint(await imageUrl(cfg('bgImage')));
  if (!usesWeb() && !usesFolder()) return paint('');
  const m = await readMeta(await active());
  if (opening && due(m) || !m.list.includes(m.cur)) { if (!await choose()) await fallback(); }
  else await showCached(m.cur) || await choose() || await fallback();
  if (usesWeb()) refillWeb();
}
// Показать следующий фон из одного источника. Если картинка не открылась, пробуем следующую.
async function step(src) {
  for (let tries = (await readMeta(src)).list.length; tries > 0; tries--) {
    const m = await db.update('kv', META[src], m => {
      m ??= { list: [] };
      if (m.list.length) { m.cur = m.list[(m.list.indexOf(m.cur) + 1) % m.list.length]; m.at = Date.now(); m.seen = [...new Set([...(m.seen ?? []), m.cur])].slice(-500); }
      return m;
    });
    if (!m.cur || !m.list.length) return false;
    if (await showCached(m.cur)) { if (cfg('bgMode') === 'mix') await db.put('kv', 'mix', { src }); return true; }
  }
  return false;
}
const unseen = m => m.list.filter(n => n !== m.cur && !(m.seen ?? []).includes(n));
// Выбрать, откуда взять следующий: в режиме mix источник случайный, и берётся тот, где есть что показать.
async function choose(wait = false) {
  if (cfg('bgMode') !== 'mix') {
    const src = cfg('bgMode');
    if (wait && src === 'web' && !unseen(await readMeta('web')).length) await refillWeb(true);
    return step(src);
  }
  const now = await active();
  const webFirst = cfg('bgRandom') ? Math.random() < .5 : now === 'folder'; // по очереди: сайт, папка, сайт, папка
  for (const src of webFirst ? ['web', 'folder'] : ['folder', 'web']) {
    if (wait && src === 'web' && !unseen(await readMeta('web')).length) await refillWeb(true);
    const m = await readMeta(src);
    if (m.list.some(n => src !== now || n !== m.cur) && await step(src)) return true;
  }
  return step(now);
}
export async function nextBg() {
  if (!await choose(true) && !shown) await fallback();
  if (usesWeb()) refillWeb();
}
export async function currentBg() {
  const m = await readMeta(await active()); return m.cur ? { name: m.cur, blob: await db.get('bg', m.cur) } : null;
}

// ---------- папка ----------
export async function listBackgrounds(folder) {
  const files = new Map();
  for await (const [n, h] of folder.entries()) if (h.kind === 'file' && /\.(jpe?g|png|webp|avif|bmp)$/i.test(n)) files.set(n, h);
  folderCount = files.size;
  return files;
}
const byName = new Intl.Collator('ru', { numeric: true }).compare;
// Вызывается при синхронизации: заменяет уже показанные фоны в запасе новыми из папки.
export const refillBackgrounds = files => !usesFolder() ? undefined : navigator.locks.request('plitki-bg', async () => {
  const m = await db.get('kv', 'bgmeta') ?? { list: [] };
  const had = new Set((await db.keys('bg')).filter(n => !n.startsWith('web:'))), ok = n => files.has(n) && had.has(n);
  let seen = m.seen ?? [], list, pool;
  if (!cfg('bgRandom')) { // по порядку имён: 2.jpg раньше 10.jpg
    const names = [...files.keys()].sort(byName), at = names.findIndex(n => m.cur && byName(n, m.cur) > 0);
    list = ok(m.cur) ? [m.cur] : [];
    pool = (at < 0 ? names : [...names.slice(at), ...names.slice(0, at)]).filter(n => !list.includes(n)).reverse();
  } else {
    list = m.list.filter(n => ok(n) && (n === m.cur || !seen.includes(n) || files.size <= KEEP));
    pool = [...files.keys()].filter(n => !list.includes(n) && !seen.includes(n));
    if (!pool.length && !list.some(n => n !== m.cur)) { // показали всё — начинаем круг заново
      seen = m.cur ? [m.cur] : []; pool = [...files.keys()].filter(n => !list.includes(n));
    }
    pool.sort(() => Math.random() - .5);
  }
  while (list.length < KEEP && pool.length) {
    const n = pool.pop();
    try {
      if (!had.has(n)) await db.put('bg', n, await shrink(await files.get(n).getFile(), 2560));
      list.push(n);
    } catch (e) { console.warn('фон', n, e); }
  }
  // пока готовили запас, фон могли переключить: то, что на экране сейчас, не трогаем
  const now = await db.update('kv', 'bgmeta', x => ({ ...(x ?? {}), list: x?.cur && x.cur !== m.cur && ok(x.cur) && !list.includes(x.cur) ? [x.cur, ...list] : list, seen: x?.cur !== m.cur ? [...new Set([...seen, x.cur])] : seen }));
  for (const n of had) if (!now.list.includes(n)) await db.del('bg', n);
  if (now.list.length && !now.list.includes(now.cur) && (await active() === 'folder' || !shown)) await applyBg();
});

// ---------- интернет ----------
let busy = null;
export function refillWeb(now = false) {
  if (busy) return busy;
  const key = webKey();
  // темы могли смениться, пока шла загрузка: тогда подбираем ещё раз
  return busy = refill(now, key).finally(() => { busy = null; if (usesWeb() && webKey() !== key) refillWeb(); });
}
const refill = (now, key) => navigator.locks.request('plitki-web', { ifAvailable: true }, async lock => {
  if (!lock) return;
  let m = await db.get('kv', 'webmeta') ?? { list: [] };
  const fresh = m.key !== key;
  const seen = new Set(m.seen ?? []);
  let list = m.list.filter(n => n === m.cur || (!fresh && !seen.has(n)));
  if (list.filter(n => n !== m.cur).length >= 2) return;
  if (!fresh && !now && m.failed && Date.now() - m.failed < 6e4) return; // после неудачи не дёргаем сайт чаще раза в минуту
  const { ready, lack } = await sources();
  if (!ready.length) return tell('need');
  tell('busy');
  try {
    let error = '';
    const { got, warn } = await fetchWeb(KEEP - list.length, new Set([...seen, ...list].map(n => n.slice(4))), ready).catch(e => { error = e.message; return { got: [], warn: '' }; });
    for (const g of got) { const n = 'web:' + g.id; await db.put('bg', n, g.remote ?? await shrink(g.blob, 2560)); list.push(n); }
    m = await db.update('kv', 'webmeta', cur => {
      cur ??= {}; const now = new Set([...list, ...(cur.cur ? [cur.cur] : [])]);
      return { ...cur, key: got.length ? key : cur.key, failed: got.length ? 0 : Date.now(), list: [...now] };
    });
    for (const n of await db.keys('bg')) if (n.startsWith('web:') && !m.list.includes(n)) await db.del('bg', n);
    if (warn) error = warn;
    tell(got.length && !warn ? 'ok' : error ? 'error:' + error : list.length > 1 ? 'ok' : 'empty');
    if (got.length && (fresh || !m.cur) && usesWeb() && webKey() === key) { // тема сменилась — сразу показать новое
      await db.update('kv', 'webmeta', x => ({ ...x, list: fresh ? x.list.filter(n => n !== x.cur) : x.list, cur: fresh ? undefined : x.cur })); if (await active() === 'web' || !shown) await step('web'); if (!warn) tell('ok');
    }
  } catch (e) { tell('error:' + e.message); }
});
