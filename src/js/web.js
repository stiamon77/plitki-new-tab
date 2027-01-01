// Подбор фонов: Wallhaven (без ключа, 45 запросов в минуту) и Unsplash (свой бесплатный ключ, 50 в час).
import { T } from './i18n.js';
import * as db from './db.js';
import { cfg } from './state.js';
import { measure } from './image.js';

export const TOPICS = [[T('Ночное небо'), 'night sky'], [T('Космос'), 'space'], [T('Млечный Путь'), 'milky way'], [T('Лес'), 'forest'], [T('Туман'), 'mist'], [T('Горы'), 'mountains'], [T('Море'), 'sea'], [T('Город ночью'), 'city lights'], [T('Минимализм'), 'minimalism'], [T('Абстракция'), 'abstract']];
export const topics = () => cfg('webTopics').split(',').map(s => s.trim()).filter(Boolean);
export const webKey = () => [topics().sort().join(','), cfg('webDark'), cfg('webSource')].join('|');

const stop = m => Object.assign(new Error(m), { stop: true });
const get = async u => {
  const r = await fetch(u, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(40000) });
  if (r.status === 429) throw stop(T('слишком много запросов, попробую позже'));
  if (!r.ok) throw new Error(T('сайт ответил ') + r.status);
  return r;
};
async function brightness(blob) { // средняя яркость 0…255 и доля светлых пятен
  const { img } = await measure(blob), c = new OffscreenCanvas(48, 27), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, 48, 27);
  const d = x.getImageData(0, 0, 48, 27).data; let s = 0, hi = 0;
  for (let i = 0; i < d.length; i += 4) { const l = .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; s += l; if (l > 170) hi++; }
  return [s / (48 * 27), hi / (48 * 27)];
}
const isDark = async u => { const [avg, hi] = await brightness(await (await get(u)).blob()); return avg <= 62 && hi <= .06; };
// ---------- Wallhaven: картинка скачивается в запас ----------
export const WH = { origins: ['https://*.wallhaven.cc/*'] };
async function wallhaven(q, need, skip, dark) {
  const p = new URLSearchParams({ q: q + ' -women -men -logo -"anime girls"', categories: '100', purity: '100', atleast: '2560x1440', ratios: '16x9,16x10', sorting: 'random' });
  const found = (await (await get('https://wallhaven.cc/api/v1/search?' + p)).json()).data ?? [], out = [];
  for (const w of found) {
    if (out.length >= need) break;
    if (skip.has(w.id) || w.purity !== 'sfw' || w.file_size > 6e6 || !/^https:\/\/w\.wallhaven\.cc\//.test(w.path)) continue;
    skip.add(w.id);
    try {
      if (dark && !await isDark(w.thumbs.large)) continue;
      out.push({ id: w.id, blob: await (await get(w.path)).blob() });
    } catch (e) { if (e.stop) throw e; }
  }
  return out;
}
// ---------- Unsplash: по его правилам картинка показывается прямо с сайта, с подписью автора ----------
const UTM = '?utm_source=plitki&utm_medium=referral';
export const getKey = () => db.get('kv', 'unsplashKey'); // ключ хранится только в этом браузере: ни в папку, ни в копию не попадает
export const setKey = k => k ? db.put('kv', 'unsplashKey', k) : db.del('kv', 'unsplashKey');
async function unsplash(q, need, skip, dark, key) {
  const p = new URLSearchParams({ query: q, orientation: 'landscape', content_filter: 'high', count: '20' });
  const r = await fetch('https://api.unsplash.com/photos/random?' + p, { headers: { Authorization: 'Client-ID ' + key, 'Accept-Version': 'v1' }, credentials: 'omit', signal: AbortSignal.timeout(30000) });
  if (r.status === 404) return []; // по теме ничего нет
  if (r.status === 401) throw stop(T('Unsplash не принял ключ. Проверь, что вставлен Access Key целиком'));
  if (r.status === 403 || r.status === 429) throw stop(T('у Unsplash кончился лимит на этот час, попробую позже'));
  if (!r.ok) throw new Error(T('Unsplash ответил ') + r.status);
  const out = [];
  for (const w of await r.json()) {
    if (out.length >= need) break;
    const id = 'u-' + w.id;
    if (skip.has(id) || w.width < 2560 || !/^https:\/\/images\.unsplash\.com\//.test(w.urls?.raw ?? '')) continue;
    skip.add(id);
    try {
      if (dark && !await isDark(w.urls.small)) continue;
      const u = new URL(w.urls.raw); for (const [k, v] of Object.entries({ w: 2560, q: 80, fm: 'jpg', fit: 'max' })) u.searchParams.set(k, v);
      out.push({ id, remote: { url: u.href, author: String(w.user?.name ?? T('автор')).slice(0, 80), page: link(w.user?.links?.html), photo: link(w.links?.html), used: w.links?.download_location ?? '' } });
    } catch (e) { if (e.stop) throw e; }
  }
  return out;
}
const link = u => /^https:\/\/unsplash\.com\//.test(u ?? '') ? u.split('?')[0] + UTM : 'https://unsplash.com/' + UTM;
export const unsplashHome = 'https://unsplash.com/' + UTM;
// Правило Unsplash: сообщать, когда фото поставлено фоном.
export async function reportUse(used) {
  const key = await getKey(); if (!key || !/^https:\/\/api\.unsplash\.com\//.test(used)) return;
  fetch(used, { headers: { Authorization: 'Client-ID ' + key }, credentials: 'omit' }).catch(() => {});
}

export async function sources() { // чем из выбранного можно пользоваться и чего не хватает
  const want = cfg('webSource'), ready = [], lack = [];
  if (want !== 'unsplash') (await chrome.permissions.contains(WH) ? ready : lack).push('wallhaven');
  if (want !== 'wallhaven') (await getKey() ? ready : lack).push('unsplash');
  return { ready, lack };
}
// need картинок по темам, кроме уже виденных
export async function fetchWeb(need, skip, ready) {
  const list = topics(); if (!list.length) throw new Error(T('не выбрана ни одна тема'));
  const out = [], dark = cfg('webDark'), key = await getKey(); let error = null, turn = Math.floor(Math.random() * ready.length);
  for (let page = 0; page < 6 && out.length < need; page++) {
    const q = list[Math.floor(Math.random() * list.length)], src = ready[turn++ % ready.length], n = Math.min(2, need - out.length); // не больше двух за раз, чтобы темы чередовались
    try { out.push(...await (src === 'unsplash' ? unsplash(q, n, skip, dark, key) : wallhaven(q, n, skip, dark))); }
    catch (e) { error = e; if (e.stop) { ready = ready.filter(x => x !== src); if (!ready.length) break; } }
  }
  if (!out.length && error) throw error;
  return { got: out, warn: error?.stop ? error.message : '' };
}
