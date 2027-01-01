// Кнопка на панели: добавить открытый сайт. Доступ к странице даёт сам клик (activeTab), только к ней и только сейчас.
import { T } from './i18n.js';
import * as st from './state.js';
import { mountEditor } from './editor.js';
import { collectFromDocument, fetchList, hostOf } from './logos.js';
import { h } from './ui.js';

const root = document.getElementById('editor');
await st.load();
document.documentElement.dataset.theme = st.cfg('theme');
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const web = /^https?:/.test(tab?.url ?? '');

function logoRect() {
  const good = e => { const r = e.getBoundingClientRect(); return r.width >= 24 && r.height >= 14 && r.width < 700 && r.height < 400 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth ? r : null; };
  const sel = ['header [class*=logo i] img', 'header [class*=logo i] svg', '[class*=logo i] img', '[class*=logo i] svg', 'img[class*=logo i]', 'img[alt*=logo i]', 'svg[class*=logo i]', '[class*=logo i]', '[id*=logo i]'];
  for (const s of sel) for (const e of document.querySelectorAll(s)) { const r = good(e); if (r) return { x: r.x, y: r.y, w: r.width, h: r.height, k: devicePixelRatio }; }
  return null;
}
async function fromPage(add) {
  const inject = async func => (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func }))[0]?.result;
  const list = await inject(collectFromDocument).catch(() => null) ?? [];
  const rect = await inject(logoRect).catch(() => null);
  try {
    const shot = await (await fetch(await chrome.tabs.captureVisibleTab({ format: 'png' }))).blob(), bmp = await createImageBitmap(shot);
    const crop = async (x, y, w, hh, max) => { const k = Math.min(1, max / w), c = new OffscreenCanvas(Math.round(w * k), Math.round(hh * k)); c.getContext('2d').drawImage(bmp, x, y, w, hh, 0, 0, c.width, c.height); return { blob: await c.convertToBlob({ type: 'image/webp', quality: .92 }), w: c.width, h: c.height }; };
    const out = [];
    if (rect) out.push({ ...await crop(rect.x * rect.k, rect.y * rect.k, rect.w * rect.k, rect.h * rect.k, 640), src: T('Вырезано'), score: 44, keep: 1 });
    const ph = Math.min(bmp.height, bmp.width * 10 / 16);
    out.push({ ...await crop(0, 0, bmp.width, ph, 640), src: T('Снимок'), score: 10, fit: 'cover', keep: 1 });
    add(out);
  } catch (e) { console.warn('снимок', e); }
  await fetchList(list, c => c && add([{ ...c, src: T('Со страницы'), keep: 1 }]));
}
if (web) mountEditor(root, { popup: true, url: tab.url, name: tab.title?.split(/\s[|—–-]\s/)[0].slice(0, 60) || hostOf(tab.url), group: localStorage.group, extra: fromPage, done: () => close() });
else root.replaceChildren(h('div', { className: 'form' }, h('h2', {}, 'Plitki'), h('p', { className: 'note' }, T('Открой сайт, который хочешь добавить, и нажми эту кнопку ещё раз.')),
  h('button', { className: 'btn main', onclick: () => { chrome.tabs.create({}); close(); } }, T('Открыть плитки'))));
