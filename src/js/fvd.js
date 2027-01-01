// Перенос из Speed Dial [FVD]. Читаем только файл, который человек сам выгрузил из его настроек.
import { T } from './i18n.js';
import * as st from './state.js';
import { measure, shrink } from './image.js';

const ID = /^[\w-]{6,36}$/, file = s => decodeURIComponent(String(s).split(/[?#]/)[0].split('/').pop());
export const isFvd = j => Array.isArray(j?.db?.dials) && Array.isArray(j.db.groups);
// Второй файл, с превью: { "имя.png": "data:image/…" }
export const isPictures = j => { const e = j && typeof j === 'object' && !Array.isArray(j) ? Object.entries(j) : []; return e.length > 0 && e.every(([k, v]) => /\.\w{3,4}$/.test(k) && /^data:image\//.test(v)); };

const plain = s => { const t = document.createElement('textarea'); t.innerHTML = String(s ?? ''); return t.value.replace(/\s+/g, ' ').trim(); };
export function parse(j) {
  const num = x => Number(x) || 0, groups = new Map(), tiles = [];
  for (const g of [...j.db.groups].sort((a, b) => num(a.position) - num(b.position))) groups.set(String(g.id ?? g.rowid), plain(g.name).slice(0, 80) || T('Закладки'));
  for (const d of [...j.db.dials].sort((a, b) => num(a.position) - num(b.position))) {
    const url = st.fixUrl(d?.url); if (!url || num(d.deny)) continue;
    const pic = String(d.thumb || d.thumb_url || '');
    tiles.push({ id: ID.test(d.global_id ?? '') ? 'fvd-' + d.global_id : st.uid(), url, name: plain(d.title || d.auto_title).slice(0, 200) || new URL(url).hostname, group: groups.has(String(d.group_id)) ? String(d.group_id) : null,
      inside: /^data:image\//.test(pic) ? pic : '', local: pic.startsWith('filesystem:') ? file(pic) : '', web: [pic, d.thumb_url].find(u => /^https?:/.test(u ?? '') && URL.canParse(u)) ?? '' });
  }
  return { groups, tiles };
}
// Сайты, где лежат превью: доступ просим только к ним и только на время переноса.
export const sites = (data, pics = {}) => [...new Set(data.tiles.filter(t => !t.inside && !pics[t.local] && t.web).map(t => new URL(t.web)).map(u => `${u.protocol}//${u.hostname}/*`))];
// Откуда возьмётся картинка каждой плитки
export const count = (data, pics = {}) => {
  const c = { inside: 0, file: 0, web: 0, lost: 0 };
  for (const t of data.tiles) c[t.inside ? 'inside' : pics[t.local] ? 'file' : t.web ? 'web' : 'lost']++;
  return c;
};

// Снимок страницы растягиваем на всю плитку, логотип с ровными полями вписываем целиком.
async function look(blob) {
  const { img, w, h } = await measure(blob); if (!w || !h) throw new Error('нет размера');
  const n = 40, c = new OffscreenCanvas(n, n), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n).data, edge = [];
  for (let i = 0; i < n; i++) for (const [a, b] of [[i, 0], [i, n - 1], [0, i], [n - 1, i]]) edge.push((b * n + a) * 4);
  const near = (i, k) => Math.abs(d[i] - d[k]) + Math.abs(d[i + 1] - d[k + 1]) + Math.abs(d[i + 2] - d[k + 2]) + Math.abs(d[i + 3] - d[k + 3]) < 36;
  const even = edge.filter(i => near(i, 0)).length / edge.length > .97, clear = d[3] < 128;
  if (!even && w / h > 1.35 && w / h < 1.9) return { fit: 'cover', pad: 0, back: '#ffffff' };
  return { fit: 'contain', pad: 3, back: even && !clear ? '#' + [0, 1, 2].map(i => d[i].toString(16).padStart(2, '0')).join('') : '#ffffff' };
}
const get = async u => { const r = await fetch(u, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error(r.status); return r.blob(); };

export async function run(data, { pics = {}, web = false, say = () => {} } = {}) {
  // Разрешение просим первым делом: позже Chrome не засчитает нажатие. Уже выданные сайты не трогаем.
  const need = []; if (web) for (const o of sites(data, pics)) if (!await chrome.permissions.contains({ origins: [o] })) need.push(o);
  const allowed = web && (!need.length || await chrome.permissions.request({ origins: need }).catch(() => false));
  const old = new Map(st.tiles().map(t => [t.g + ' ' + t.url, t.id])), gid = new Map(), made = [], out = { added: 0, pics: 0, lost: 0 };
  const live = (part, id) => st.S[part][id] && !st.S[part][id].del;
  let o = st.groups().at(-1)?.o ?? 0;
  for (const [id, name] of data.groups) {
    const g = st.groups().find(x => x.name === name)?.id ?? (live('groups', 'fvd-g' + id) ? 'fvd-g' + id : null);
    if (!g) st.set('groups', 'fvd-g' + id, { name, o: ++o }); gid.set(id, g ?? 'fvd-g' + id);
  }
  for (const t of data.tiles) {
    const g = gid.get(t.group) ?? st.groups()[0].id, had = live('tiles', t.id) ? t.id : old.get(g + ' ' + t.url), id = had ?? t.id;
    if (!had) { st.set('tiles', id, { url: t.url, name: t.name, g, o: st.lastOrder(g), img: '', fit: 'contain', pad: 14, back: '#ffffff' }); old.set(g + ' ' + t.url, id); out.added++; }
    else if (st.S.tiles[id].img) continue;
    made.push({ id, t });
  }
  out.first = [...gid.values()].find(g => st.tiles(g).length);
  await st.commit(); // плитки уже на месте, даже если вкладку закроют
  let n = 0, all = 0;
  const put = async (x, blob) => { const b = await shrink(blob); st.set('tiles', x.id, { img: await st.saveImage(b), ...await look(b) }); out.pics++; x.ok = true; };
  const step = async (list, load) => {
    const q = [...list]; all += q.length; const one = async () => { for (let x; (x = q.shift());) { say(++n, all); try { await put(x, await load(x.t)); } catch (e) { console.warn('картинка FVD', x.t.url, e.message); } if (n % 40 === 0) await st.commit(); } };
    await Promise.all(Array.from({ length: 6 }, one));
  };
  const ready = t => t.inside || pics[t.local];
  const online = made.filter(x => !ready(x.t) && x.t.web);
  const local = () => step(made.filter(x => ready(x.t)), async t => (await fetch(ready(t))).blob());
  await local();
  try { if (allowed) await step(online, t => get(t.web)); } finally { if (allowed && need.length) await chrome.permissions.remove({ origins: need }).catch(() => {}); }
  await st.commit(); out.lost = made.filter(x => !x.ok).length; return out;
}
