// Новая версия. Из магазина Chrome скачивает её сам и сообщает, когда она готова; сборка из папки раз в день спрашивает номер у GitHub.
import * as db from './db.js';

export const REPO = 'https://github.com/stiamon77/plitki-new-tab', NOW = chrome.runtime.getManifest().version;
// У расширения из магазина Chrome дописывает в манифест адрес обновлений
export const STORE = !!chrome.runtime.getManifest().update_url;
export const notes = v => `${REPO}/releases/tag/v${v}`;
const DAY = 864e5, good = v => /^\d+(\.\d+){1,3}$/.test(v ?? '');
export function newer(a, b = NOW) {
  if (!good(a)) return false; const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}
// Обновление скачано и ждёт: Chrome не ставит его, пока открыта хоть одна страница расширения
export const ready = v => good(v) ? db.put('kv', 'update', { v, at: Date.now() }) : null;
export async function found() { const u = await db.get('kv', 'update'); return u && newer(u.v) ? { v: u.v, file: typeof u.file === 'string' && u.file.startsWith(REPO + '/releases/download/') ? u.file : null } : null; }
export const later = v => db.put('kv', 'updateLater', v);
export const postponed = async v => await db.get('kv', 'updateLater') === v;
export async function look() {
  if (STORE) return; const last = await db.get('kv', 'updateAsked');
  // Только что поставленное и так свежее: первый вопрос через день, чтобы при знакомстве с расширением в сеть ничего не уходило
  if (last == null) return db.put('kv', 'updateAsked', Date.now());
  if (Date.now() - last < DAY && Date.now() >= last) return;
  await db.put('kv', 'updateAsked', Date.now());
  const r = await fetch('https://api.github.com/repos/stiamon77/plitki-new-tab/releases/latest', { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15000) }); if (!r.ok) return;
  const j = await r.json(), v = String(j.tag_name ?? '').replace(/^v/, ''); if (!newer(v)) return;
  await db.put('kv', 'update', { v, at: Date.now(), file: j.assets?.find(a => a.name === `plitki-${v}.zip`)?.browser_download_url ?? null });
}
// При перезапуске расширения Chrome закрывает его страницы, а вкладку, открытую как новая, заменяет своей пустой.
// Поэтому сначала все вкладки с плитками становятся «новыми», а после перезапуска возвращаем в них плитки.
export async function install() {
  const ids = (await chrome.runtime.getContexts({ contextTypes: ['TAB'] })).filter(c => c.tabId >= 0 && /\/newtab\.html/.test(c.documentUrl)).map(c => c.tabId), me = (await chrome.tabs.getCurrent())?.id, tabs = [];
  for (const id of ids) { const t = await chrome.tabs.get(id).catch(() => null); if (t && !t.incognito) tabs.push({ id, windowId: t.windowId, index: t.index, active: t.active, pinned: t.pinned }); }
  await db.put('kv', 'reopen', { at: Date.now(), tabs }); await chrome.runtime.sendMessage({ do: 'reload' });
  // Своя вкладка последней: вместе с ней остановится и этот код
  for (const id of [...ids.filter(x => x !== me), ...(me ? [me] : [])]) await chrome.tabs.update(id, { url: 'chrome://newtab/' }).catch(() => {});
}
export async function reopen() {
  const r = await db.get('kv', 'reopen'); if (!r) return; await db.del('kv', 'reopen'); if (Date.now() - r.at > 6e4) return;
  for (const { id, ...at } of r.tabs) await chrome.tabs.update(id, { url: 'chrome://newtab/' }).catch(() => chrome.tabs.create(at)).catch(() => chrome.tabs.create({}));
}
