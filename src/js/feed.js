// Общее для информационных плиток: запрос с повтором и запас в браузере, один на все вкладки.
import { T } from './i18n.js';
import * as db from './db.js';

const RETRY = 45e3, // таймер страницы тикает раз в минуту
   failed = new Map();
// Сервер изредка подвисает на первом запросе или отказывает из-за общего адреса (VPN, офис): пробуем ещё.
// К одному серверу ходим по очереди.
const wait = ms => new Promise(r => setTimeout(r, ms));
export const json = (url, q, headers) => navigator.locks.request('plitki-net:' + new URL(url).hostname, () => ask(url, q, headers));
async function ask(url, q, headers) {
  for (let n = 1; ; n++) {
    let busy = false;
    try {
      const r = await fetch(q ? url + '?' + new URLSearchParams(q) : url, { headers, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(n > 1 ? 9000 : 5000) });
      if (r.ok) return await r.json();
      busy = r.status === 429; if (!busy) n = 9;
      throw Object.assign(new Error(busy ? T('сервер занят, повторю через минуту') : `${new URL(url).hostname}: ${r.status}`), { status: r.status });
    } catch (e) { if (n >= (busy ? 3 : 2) || !navigator.onLine) throw e; await wait(n * 1500); }
  }
}
export const saved = k => db.get('kv', k);
// Свежие данные или null, если после неудачи пробовать ещё рано.
export const fetched = (k, fresh, now, load) => navigator.locks.request('plitki-' + k, async () => {
  const had = await saved(k); if (!now && had && Date.now() - had.at < fresh) return had;
  if (!now && Date.now() - (failed.get(k) ?? 0) < RETRY) return null;
  try { const d = { ...await load(), at: Date.now() }; await db.put('kv', k, d); failed.delete(k); return d; }
  catch (e) { failed.set(k, Date.now()); throw e; }
});
export async function forget(live) { // запас плиток, которых больше нет
  for (const k of await db.keys('kv')) if (/^(wx|fx|kp|st):/.test(k) && !live.has(k)) await db.del('kv', k);
}
