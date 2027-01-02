// Состояние: группы, плитки, настройки. У каждой записи есть время правки u — по нему объединяются устройства.
import { T } from './i18n.js';
import * as db from './db.js';
import { cleanItems } from './stocks.js';

export const DEFAULTS = {
  open: 'new', button: 'tiles', place: 'end', size: 190, titles: true, caption: 'name', quick: true, quickSize: 72, quickTitles: false, quickAlign: 'left', fontSize: 13, theme: 'dark',
  bgMode: 'color', bgColor: '#17212b', bgImage: '', bgFit: 'cover', bgDim: 25, bgRotate: 'day', bgRandom: true, webTopics: 'night sky,space', webDark: true, webSource: 'wallhaven', autoLogo: true, autoShot: true, askVersion: true,
};
const blank = () => ({ groups: { main: { name: T('Главная'), o: 1, u: 1 } }, tiles: {}, settings: {}, widgets: {} });
export let S = blank();
export const uid = () => crypto.randomUUID().slice(0, 13);
export const cfg = k => S.settings[k]?.v ?? DEFAULTS[k];
export const groups = () => Object.entries(S.groups).filter(([, g]) => !g.del).map(([id, g]) => ({ id, ...g })).sort(byOrder);
export const tiles = gid => Object.entries(S.tiles).filter(([, t]) => !t.del && (!gid || t.g === gid)).map(([id, t]) => ({ id, ...t })).sort(byOrder);
const byOrder = (a, b) => (a.o ?? 0) - (b.o ?? 0) || (a.id < b.id ? -1 : 1);

const OK_URL = /^(https?|file|ftp|chrome|edge):/i;
export function fixUrl(s) {
  s = String(s ?? '').trim();
  if (!s || /^(javascript|data|vbscript|blob|about):/i.test(s)) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s) || /^[\w.-]+:\d+(\/|$)/.test(s)) s = (/^(localhost|\d+\.\d+\.\d+\.\d+)/.test(s) ? 'http://' : 'https://') + s;
  try { const u = new URL(s); return OK_URL.test(u.href) ? u.href : ''; } catch { return ''; }
}
export const IMG_NAME = /^[a-f0-9]{32}\.(png|jpg|webp|svg|gif|avif|ico|bmp)$/;

const newer = (a, b) => !a ? b : !b ? a : a.u !== b.u ? (a.u > b.u ? a : b) : (JSON.stringify(a) >= JSON.stringify(b) ? a : b);
export function merge(a, b) {
  const out = {};
  for (const part of ['groups', 'tiles', 'settings', 'widgets']) {
    out[part] = {};
    for (const id of new Set([...Object.keys(a?.[part] ?? {}), ...Object.keys(b?.[part] ?? {})]))
      out[part][id] = newer(a?.[part]?.[id], b?.[part]?.[id]);
  }
  return out;
}
// Данные из файлов чужие, пока не проверены: лишнее отбрасываем.
export function clean(raw) {
  const out = { groups: {}, tiles: {}, settings: {}, widgets: {} };
  const each = (part, fn) => { for (const [id, v] of Object.entries(raw?.[part] ?? {})) if (/^[\w-]{1,40}$/.test(id) && v && Number.isFinite(v.u)) { const r = fn(v, id); if (r) out[part][id] = { ...r, u: v.u }; } };
  each('groups', g => g.del ? { del: 1 } : { name: String(g.name ?? '').slice(0, 80) || T('Группа'), o: +g.o || 0 });
  each('tiles', t => {
    if (t.del) return { del: 1 };
    const url = fixUrl(t.url); if (!url) return null;
    return { url, name: String(t.name ?? '').slice(0, 200), g: String(t.g ?? 'main'), o: +t.o || 0, img: IMG_NAME.test(t.img) ? t.img : '',
      fit: t.fit === 'cover' ? 'cover' : 'contain', pad: Math.min(40, Math.max(0, Number.isFinite(+t.pad) ? +t.pad : 14)), back: /^#[0-9a-f]{6}$/i.test(t.back) ? t.back : '#ffffff', ...(t.q ? { q: 1, qo: +t.qo || 0 } : {}) };
  });
  each('settings', (s, k) => k in DEFAULTS && typeof s.v === typeof DEFAULTS[k] ? { v: s.v } : null);
  each('widgets', w => {
    if (w.del) return { del: 1 };
    const row = { qo: +w.qo || 0, off: w.off ? 1 : 0 }, code = c => /^[A-Z]{3,5}$/.test(c);
    if (w.kind === 'rate') { const codes = [...new Set(Array.isArray(w.codes) ? w.codes.filter(code) : [])].slice(0, 6); return codes.length && code(w.base) ? { kind: 'rate', codes, base: w.base, ...row } : null; }
    if (w.kind === 'stock') { const market = ['us', 'eu', 'ru'].includes(w.market) ? w.market : '', items = market ? cleanItems(market, w.items) : []; return items.length ? { kind: 'stock', market, items, ...row } : null; }
    const lat = +w.lat, lon = +w.lon; if (w.kind !== 'weather' || !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return null;
    return { kind: 'weather', name: String(w.name ?? '').slice(0, 80), place: String(w.place ?? '').slice(0, 160), lat, lon, unit: w.unit === 'f' ? 'f' : 'c', mag: w.mag === 0 ? 0 : 1, ...row };
  });
  return out;
}

const bus = new BroadcastChannel('plitki');
const listeners = new Set();
export const onChange = fn => listeners.add(fn);
const fire = why => listeners.forEach(f => f(why));
bus.onmessage = async () => { S = merge(S, await db.get('kv', 'state')); ready(); fire('other'); };

function ready() { // плитки удалённой группы показываем в первой, чтобы они не пропали
  if (!groups().length) S.groups.main = { name: T('Главная'), o: 1, u: Date.now() };
  const live = new Set(groups().map(g => g.id)), first = groups()[0].id;
  for (const t of Object.values(S.tiles)) if (!t.del && !live.has(t.g)) t.g = first;
}
export async function load() { S = merge(blank(), await db.get('kv', 'state')); ready(); }
export async function absorb(other, why = 'sync') {
  const before = JSON.stringify(S);
  const m = await db.update('kv', 'state', cur => merge(merge(cur ?? blank(), S), other));
  S = merge(S, m); ready();
  if (JSON.stringify(S) !== before) { bus.postMessage(1); fire(why); }
}
const stamp = old => Math.max(Date.now(), (old?.u ?? 0) + 1);
export function set(part, id, patch) {
  const old = S[part][id];
  S[part][id] = patch === null ? { del: 1, u: stamp(old) } : { ...(old?.del ? {} : old), ...patch, u: stamp(old) };
}
export async function commit() {
  const m = await db.update('kv', 'state', cur => merge(cur ?? blank(), S));
  S = merge(S, m); // пока шла запись, S могли поменять ещё раз
  ready(); bus.postMessage(1); fire('local');
}
export const setCfg = (k, v) => { set('settings', k, { v }); return commit(); };
export const quick = () => tiles().filter(t => t.q).sort((a, b) => (a.qo ?? 0) - (b.qo ?? 0) || (a.id < b.id ? -1 : 1)); // быстрый доступ
export const setQuick = (id, on) => set('tiles', id, on ? { q: 1, qo: barEnd() } : { q: 0 });
// Верхний ряд: плитки быстрого доступа и информационные плитки, порядок у них общий.
const byRow = (a, b) => (a.qo ?? 0) - (b.qo ?? 0) || (a.id < b.id ? -1 : 1);
export const widgets = () => Object.entries(S.widgets).filter(([, w]) => !w.del).map(([id, w]) => ({ id, ...w })).sort(byRow);
export const bar = () => [...quick(), ...widgets()].sort(byRow);
export const barEnd = () => (bar().at(-1)?.qo ?? 0) + 1;
export const firstOrder = g => (tiles(g)[0]?.o ?? 2) - 1;
export const lastOrder = g => (tiles(g).at(-1)?.o ?? 0) + 1;

// --- картинки ---
const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/gif': 'gif', 'image/avif': 'avif', 'image/x-icon': 'ico', 'image/vnd.microsoft.icon': 'ico', 'image/bmp': 'bmp' };
export const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', gif: 'image/gif', avif: 'image/avif', ico: 'image/x-icon', bmp: 'image/bmp' };
export async function saveImage(blob) {
  const type = blob.type.split(';')[0], ext = EXT[type];
  if (!ext) throw new Error(T('Это не картинка'));
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  const name = [...h.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('') + '.' + ext;
  await db.put('img', name, new Blob([blob], { type }));
  return name;
}
const urls = new Map();
export async function imageUrl(name) {
  if (!name) return '';
  if (urls.has(name)) return urls.get(name);
  const b = await db.get('img', name);
  if (!b) return '';
  const u = URL.createObjectURL(b); urls.set(name, u); return u;
}
export const usedImages = () => new Set([...tiles().map(t => t.img), cfg('bgImage')].filter(n => IMG_NAME.test(n)));
// Как добавить открытый сайт: зависит от того, что выбрано для значка на панели.
export const howToAdd = () => cfg('button') === 'add' ? T('нажми значок Plitki на панели браузера') : T('нажми правой кнопкой значок Plitki на панели браузера → «Добавить этот сайт»');
