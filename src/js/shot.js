// Снимок сайта для плитки. Chrome даёт снять чужую страницу только с доступом ко всем сайтам,
// поэтому берём его на время снимка и сразу возвращаем.
import { T } from './i18n.js';
import * as db from './db.js';

const ALL = { origins: ['<all_urls>'] };
export const ICONS = 'https://t1.gstatic.com/faviconV2*';
// В сборке для магазина этих двух прав нет: снимок там делает кнопка на панели, значок берётся с самого сайта.
const may = chrome.runtime.getManifest().optional_host_permissions ?? [];
export const SHOTS = may.includes('<all_urls>'), GICONS = may.includes(ICONS);
// Магазин требует спросить согласие, прежде чем имя сайта уйдёт в каталоги логотипов.
export const mayLook = () => SHOTS || localStorage.logoNet === 'yes';
export const iconsReady = async () => GICONS && await has(ICONS);
const OWN = ['https://*.wallhaven.cc/*', ICONS]; // свои разрешения: Chrome снимает их вместе с общим
const has = o => chrome.permissions.contains({ origins: [o] });
const wait = ms => new Promise(r => setTimeout(r, ms));

// Вернуть свои разрешения. Диалога нет: они уже были выданы. Нужен недавний клик, иначе ждём следующего.
let giving = null;
export const giveBack = () => giving ??= (async () => {
  try {
    const lost = await db.get('kv', 'lost') ?? [];
    if (!lost.length || await has('<all_urls>')) return;
    await chrome.permissions.request({ origins: lost });
    await db.put('kv', 'lost', []);
  } catch { /* клика не было */ } finally { giving = null; }
})();

// При открытии вкладки: снять общий доступ, если браузер закрыли посреди снимка.
export async function tidy() {
  addEventListener('click', giveBack, true); addEventListener('keydown', giveBack, true);
  await navigator.locks.request('plitki-shot', { ifAvailable: true }, async l => { if (l && SHOTS && await has('<all_urls>')) { await chrome.permissions.remove(ALL); await giveBack(); } });
}

export async function askIcons(ask = true) {
  if (!GICONS) return false;
  if (await has(ICONS)) return true;
  if (!ask || localStorage.noIcons) return false;
  const ok = await chrome.permissions.request({ origins: [ICONS] }).catch(() => null);
  if (ok === false) localStorage.noIcons = 1; // отказался — больше не спрашиваем
  return !!ok;
}

// Выполняется на странице: ждём, пока она перестанет дорисовываться.
function settle() {
  document.documentElement.style.scrollbarWidth = 'none';
  return new Promise(done => {
    const t0 = Date.now(); let last = t0;
    const o = new MutationObserver(() => { last = Date.now(); }); o.observe(document, { childList: true, subtree: true });
    const i = setInterval(() => { const n = Date.now(); if (n - t0 > 6000 || (n - t0 > 1200 && n - last > 700)) { clearInterval(i); o.disconnect(); done(location.href); } }, 100);
  });
}
async function picture(win) {
  const bmp = await createImageBitmap(await (await fetch(await chrome.tabs.captureVisibleTab(win, { format: 'png' }))).blob());
  const hh = Math.min(bmp.height, Math.round(bmp.width * 10 / 16)), w = 800, c = new OffscreenCanvas(w, Math.round(hh * w / bmp.width)), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, bmp.width, hh, 0, 0, w, c.height);
  const d = x.getImageData(0, 0, w, c.height).data; let lo = 255, hi = 0;
  for (let i = 0; i < d.length; i += 52) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; if (v < lo) lo = v; if (v > hi) hi = v; }
  return { blob: await c.convertToBlob({ type: 'image/webp', quality: .9 }), w, h: c.height, empty: hi - lo < 8 };
}

// Страницы своего магазина Chrome не даёт расширениям ни читать, ни снимать, с любыми правами.
export const noShot = host => /^(chrome|chromewebstore)\.google\.com$/i.test(host);
const fail = text => Object.assign(new Error(text), { known: true });
const STORE_PAGE = () => T('Chrome не разрешает снимать страницы своего магазина');

// Вызывать прямо из нажатия. null — не разрешили. Ошибка — сайт не открылся.
export const shoot = url => noShot(new URL(url).hostname) ? Promise.reject(fail(STORE_PAGE())) : navigator.locks.request('plitki-shot', async () => {
  const own = []; for (const o of OWN) if (await has(o)) own.push(o);
  await db.update('kv', 'lost', l => [...new Set([...(l ?? []), ...own])]);
  if (!await chrome.permissions.request(ALL)) { await db.put('kv', 'lost', []); return null; }
  let win;
  try {
    const me = await chrome.windows.getCurrent();
    win = await chrome.windows.create({ url, type: 'popup', width: 1280, height: 860, left: Math.max(0, (me.left ?? 0) + 40), top: Math.max(0, (me.top ?? 0) + 40), focused: true });
    const id = win.tabs[0].id; chrome.tabs.update(id, { muted: true }).catch(() => {});
    const tab = () => chrome.tabs.get(id).catch(() => { throw fail(T('окно закрыли раньше времени')); });
    for (let tries = 0; ; tries++) { // сайт может перейти на другую страницу (например, на вход) — тогда ждём ещё раз
      for (let t = 0; t < 150; t++) { const x = await tab(); if (x.status === 'complete' && /^(https?|file):/.test(x.url ?? '')) break; await wait(100); }
      try { if ((await chrome.scripting.executeScript({ target: { tabId: id }, func: settle }))[0]?.result) break; throw new Error('пусто'); }
      catch (e) {
        const x = await tab();
        if (x.url && noShot(new URL(x.url).hostname)) throw fail(STORE_PAGE());
        if (/error page/i.test(e.message)) throw fail(T('страница не открылась'));
        if (tries >= 3) { console.warn('снимок', e); break; } // прочитать нельзя, но снять ещё можно
        await wait(300);
      }
    }
    let p = await picture(win.id);
    if (p.empty) { await wait(2000); p = await picture(win.id); }
    if (p.empty) throw fail(T('страница пустая'));
    return p;
  } finally {
    await chrome.permissions.remove(ALL).catch(() => {});
    if (win) await chrome.windows.remove(win.id).catch(() => {});
    await giveBack();
  }
});
