// Поиск логотипов. Наружу уходит только имя сайта, и только когда поиск запущен.
import { T } from './i18n.js';
import { GIL, SI } from './catalog.js';
import { measure } from './image.js';
import { iconsReady } from './shot.js';

const ALIAS = { 'mail.google.com': 'gmail.com', 'web.telegram.org': 'telegram.org', 't.me': 'telegram.org', 'chatgpt.com': 'openai.com', 'youtu.be': 'youtube.com', 'web.whatsapp.com': 'whatsapp.com', 'ya.ru': 'yandex.ru', 'aliexpress.ru': 'aliexpress.com', 'vk.ru': 'vk.com', 'm.vk.com': 'vk.com' };
const TWO = /\.(co|com|org|net|gov|edu|ac|in)\.[a-z]{2}$/;
export const hostOf = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const baseOf = h => h.split('.').slice(TWO.test(h) ? -3 : -2).join('.');
export const isIp = h => /^[\d.]+$/.test(h) || !h.includes('.') || /\.(local|lan|home|internal)$/.test(h);

async function grab(url, opt = {}) {
  const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(9000), ...opt });
  if (!r.ok) throw new Error(r.status);
  return r;
}
async function candidate(blob, src, score) {
  if (!blob.type.startsWith('image/') || blob.size > 4e6 || blob.size < 60) return null;
  const { w, h } = await measure(blob);
  const vec = blob.type.startsWith('image/svg');
  if (!vec && Math.max(w, h) < 32) return null;
  if (!vec) score += Math.max(w, h) >= 180 ? 12 : Math.max(w, h) >= 96 ? 4 : -25;
  return { blob, src, score, w, h, vec };
}
const from = async (url, src, score) => candidate(await (await grab(url)).blob(), src, score);

const WD = 'https://www.wikidata.org/w/api.php?format=json&origin=*&', CM = 'https://commons.wikimedia.org/w/api.php?format=json&origin=*&';
const q = o => new URLSearchParams(o).toString();
async function wikidata(host, name, add) {
  const base = baseOf(host), word = base.split('.')[0];
  const terms = [...new Set([hostOf('https://' + name) === host || /^[\w.-]+\.[a-z]{2,}$/i.test(name ?? '') ? '' : name, word].filter(Boolean))].slice(0, 2);
  const found = await Promise.all(terms.map(t => grab(WD + q({ action: 'wbsearchentities', search: t, language: /[а-яё]/i.test(t) ? 'ru' : 'en', uselang: 'ru', limit: 7 })).then(r => r.json()).catch(() => null)));
  const ids = [...new Set(found.flatMap(f => f?.search?.map(s => s.id) ?? []))].slice(0, 14);
  if (!ids.length) return;
  const ent = (await (await grab(WD + q({ action: 'wbgetentities', ids: ids.join('|'), props: 'claims' }))).json()).entities ?? {};
  const files = new Map();
  for (const id of ids) {
    const c = ent[id]?.claims ?? {};
    const live = (c.P154 ?? []).filter(x => x.rank !== 'deprecated' && !x.qualifiers?.P582 && x.mainsnak.datavalue);
    if (!live.length) continue;
    const sites = (c.P856 ?? []).map(x => hostOf(x.mainsnak.datavalue?.value));
    const score = sites.includes(host) ? 92 : sites.some(s => s && baseOf(s) === base) ? (host === base ? 88 : 60) : 30;
    const best = live.find(x => x.rank === 'preferred') ?? live.at(-1);
    const f = best.mainsnak.datavalue.value;
    if (!files.has(f) || files.get(f) < score) files.set(f, score);
  }
  const top = [...files].sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (!top.length) return;
  const info = await (await grab(CM + q({ action: 'query', titles: top.map(([f]) => 'File:' + f).join('|'), prop: 'imageinfo', iiprop: 'url|mime|size', iiurlwidth: 500 }))).json();
  await Promise.allSettled(Object.values(info.query?.pages ?? {}).map(async p => {
    const i = p.imageinfo?.[0]; if (!i) return;
    const score = files.get(p.title.replace(/^File:/, '')) ?? 30;
    const svg = i.mime === 'image/svg+xml' && i.size < 200e3;
    add(await from(svg ? i.url : i.thumburl ?? i.url, 'Wikidata', score));
  }));
}
async function catalogs(host, add) {
  const base = baseOf(host), exact = GIL[host], list = exact ?? GIL[base] ?? [];
  const jobs = list.map((n, i) => from(`https://cdn.jsdelivr.net/gh/gilbarbara/logos@main/logos/${n}.svg`, T('Каталог'), (exact ? 90 : 55) - i * 3).then(add));
  const slug = base.split('.')[0].replace(/[^a-z0-9]/g, '');
  if (SI[slug]) jobs.push((async () => {
    const t = await (await grab(`https://cdn.jsdelivr.net/npm/simple-icons@16/icons/${slug}.svg`)).text();
    add(await candidate(new Blob([t.replace('<svg ', `<svg fill="#${SI[slug]}" `)], { type: 'image/svg+xml' }), T('Знак'), /\.(com|org|net|io|dev|ai|app)$/.test(base) ? 46 : 38));
  })());
  await Promise.allSettled(jobs);
}
async function icon(host, add) {
  if (!await iconsReady()) return;
  const u = `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://${host}&size=256`;
  add(await from(u, T('Значок сайта'), 48));
}
export const AUTO = 45; // ниже — только показать, сам не ставлю
export async function findLogos(url, name, onFound) {
  const real = hostOf(url), out = [];
  if (!real || isIp(real)) return out;
  const host = ALIAS[real] ?? real;
  const add = c => { if (c) { out.push(c); out.sort((a, b) => b.score - a.score); onFound?.(out); } };
  await Promise.allSettled([catalogs(host, add), icon(real, add), wikidata(host, name?.trim(), add)]);
  return out;
}

// --- Поиск на самом сайте: спрашивает доступ к одному сайту и сразу его возвращает ---
// Самодостаточная: её же расширение запускает прямо на открытой странице.
export function collectFromDocument(doc, base) {
  doc ||= document; base ||= document.baseURI;
  const list = [], abs = u => { try { return new URL(u, base).href; } catch { return ''; } };
  const push = (u, s) => { u = u && abs(u); if (u && /^(https?|data):/.test(u) && !list.some(x => x.u === u)) list.push({ u, s }); };
  for (const l of doc.querySelectorAll('link[rel~="apple-touch-icon"],link[rel="apple-touch-icon-precomposed"]')) push(l.getAttribute('href'), 70);
  for (const l of doc.querySelectorAll('link[rel~="icon"]')) push(l.getAttribute('href'), /svg/.test(l.type + l.getAttribute('href')) ? 76 : 50);
  const logo = /logo|логотип|brand/i, inHead = e => e.closest('header,nav,[class*=header i],[id*=header i]') ? 10 : 0;
  for (const i of doc.querySelectorAll('img')) {
    const s = [i.getAttribute('src'), i.alt, i.className, i.id, i.parentElement?.className].join(' ');
    if (logo.test(s)) push(i.getAttribute('src') || i.dataset.src, 66 + inHead(i));
    if (list.length > 14) break;
  }
  for (const s of doc.querySelectorAll('svg')) {
    const p = [s.getAttribute('class'), s.id, s.getAttribute('aria-label'), s.parentElement?.getAttribute('class'), s.parentElement?.getAttribute('aria-label')].join(' ');
    if (!logo.test(p) || s.querySelector('use') || s.outerHTML.length > 60000) continue;
    const c = s.cloneNode(true); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    push('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(c.outerHTML), 72 + inHead(s)); break;
  }
  push(doc.querySelector('meta[property="og:image"]')?.content, 34);
  return list.slice(0, 12);
}
export const fetchList = (list, add) => Promise.allSettled(list.map(async x => add(await from(x.u, T('С сайта'), x.s))));
export async function askSite(url) {
  const u = new URL(url), base = baseOf(u.hostname);
  const origins = [`*://${u.hostname}/*`]; if (!isIp(u.hostname)) origins.push(`*://*.${base}/*`);
  return await chrome.permissions.request({ origins }) ? origins : null;
}
export async function findOnSite(url, origins, onFound) {
  const out = [], add = c => { if (c) { out.push(c); out.sort((a, b) => b.score - a.score); onFound?.(out); } };
  try {
    const r = await grab(url), doc = new DOMParser().parseFromString(await r.text(), 'text/html');
    const list = collectFromDocument(doc, r.url);
    const guess = new URL('/apple-touch-icon.png', r.url).href;
    if (!list.some(x => x.u === guess)) list.push({ u: guess, s: 64 });
    await fetchList(list, add);
  } finally { await chrome.permissions.remove({ origins }).catch(() => {}); }
  return out;
}
export async function fromUrl(url) {
  try { return (await from(url, T('Адрес'), 100)) ?? Promise.reject(new Error(T('Картинка слишком мелкая или это не картинка'))); }
  catch (e) {
    const o = [`*://${new URL(url).hostname}/*`];
    if (!await chrome.permissions.request({ origins: o }).catch(() => false)) throw new Error(T('Сайт не отдаёт картинку. Скопируй её и нажми Ctrl+V'));
    try { return await from(url, T('Адрес'), 100) ?? Promise.reject(new Error(T('Это не картинка'))); } finally { chrome.permissions.remove({ origins: o }).catch(() => {}); }
  }
}
