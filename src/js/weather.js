// Погода для информационных плиток. Источник: Open-Meteo, без ключа. Запросы идут, только когда плитка включена.
import { T, RU } from './i18n.js';
import * as db from './db.js';

const FRESH = 30 * 6e4, RETRY = 6e4, failed = new Map();
// Сервис изредка подвисает на первом запросе, поэтому пробуем дважды
async function json(url, q) {
  for (let last = false; ; last = true) {
    try {
      const r = await fetch(url + '?' + new URLSearchParams(q), { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(last ? 9000 : 5000) });
      if (!r.ok) throw Object.assign(new Error(r.status === 429 ? T('слишком много запросов, попробуй позже') : 'Open-Meteo ' + r.status), { final: true });
      return await r.json();
    } catch (e) { if (last || e.final || !navigator.onLine) throw e; }
  }
}
export async function findCity(name) {
  const j = await json('https://geocoding-api.open-meteo.com/v1/search', { name, count: 8, language: RU ? 'ru' : 'en', format: 'json' });
  return (j.results ?? []).filter(c => Number.isFinite(c.latitude) && Number.isFinite(c.longitude)).map(c => ({ name: String(c.name), place: [...new Set([c.admin1, c.country])].filter(x => x && x !== c.name).join(', '), lat: +c.latitude.toFixed(3), lon: +c.longitude.toFixed(3) }));
}
const keyOf = w => `wx:${w.lat},${w.lon},${w.unit}`;
export const saved = w => db.get('kv', keyOf(w));
export const isOld = d => !d || Date.now() - d.at > FRESH;
// Свежие данные или null, если обновлять рано. Одна вкладка спрашивает за всех.
export const refresh = (w, now = false) => navigator.locks.request('plitki-' + keyOf(w), async () => {
  const k = keyOf(w), had = await saved(w); if (!now && !isOld(had)) return had;
  if (!now && Date.now() - (failed.get(k) ?? 0) < RETRY) return null;
  try {
    const j = await json('https://api.open-meteo.com/v1/forecast', { latitude: w.lat, longitude: w.lon, current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day', daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max', timezone: 'auto', forecast_days: 5, ...(w.unit === 'f' ? { temperature_unit: 'fahrenheit', wind_speed_unit: 'mph' } : { wind_speed_unit: 'ms' }) });
    const c = j.current, n = x => Number.isFinite(x) ? x : null; if (!Number.isFinite(c?.temperature_2m)) throw new Error(T('в ответе нет погоды'));
    const d = { at: Date.now(), t: c.temperature_2m, feels: n(c.apparent_temperature), code: n(c.weather_code) ?? 3, wind: n(c.wind_speed_10m), day: !!c.is_day,
      days: (j.daily?.time ?? []).map((date, i) => ({ date: String(date), code: n(j.daily.weather_code?.[i]) ?? 3, max: n(j.daily.temperature_2m_max?.[i]), min: n(j.daily.temperature_2m_min?.[i]), wet: n(j.daily.precipitation_probability_max?.[i]) })) };
    await db.put('kv', k, d); failed.delete(k); return d;
  } catch (e) { failed.set(k, Date.now()); throw e; }
});
export async function forget(list) { // данные городов, которых больше нет
  const live = new Set(list.map(keyOf)); for (const k of await db.keys('kv')) if (String(k).startsWith('wx:') && !live.has(k)) await db.del('kv', k);
}
export const deg = (x, unit) => x === null || x === undefined ? '–' : (Math.round(x) > 0 && unit !== 'f' ? '+' : Math.round(x) < 0 ? '−' : '') + Math.abs(Math.round(x)) + '°';

// Коды погоды WMO
const sky = c => c === 0 ? ['sun', T('Ясно')] : c === 1 ? ['sun', T('Почти ясно')] : c === 2 ? ['part', T('Облачно с прояснениями')] : c === 3 ? ['cloud', T('Пасмурно')] : c <= 48 ? ['fog', T('Туман')]
  : c <= 57 ? ['rain', T('Морось')] : c === 66 || c === 67 ? ['rain', T('Ледяной дождь')] : c <= 65 ? ['rain', c === 65 ? T('Сильный дождь') : T('Дождь')] : c <= 77 ? ['snow', c === 75 ? T('Сильный снег') : T('Снег')]
  : c <= 82 ? ['rain', T('Ливень')] : c <= 86 ? ['snow', T('Снегопад')] : ['storm', T('Гроза')];
export const words = c => sky(c)[1];
const CLOUD = '<path class="c" d="M7.5 18.5a4 4 0 0 1-.4-8 5.3 5.3 0 0 1 10.2 1.2 3.5 3.5 0 0 1-.5 6.8z"/>', UP = '<path class="c" d="M7.5 15.5a4 4 0 0 1-.4-8 5.3 5.3 0 0 1 10.2 1.2 3.5 3.5 0 0 1-.5 6.8z"/>';
const RAYS = '<path class="s l" d="M12 2.5v2.3M12 19.2v2.3M2.5 12h2.3M19.2 12h2.3M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>';
const PIC = { sun: '<circle class="s" cx="12" cy="12" r="4.6"/>' + RAYS, moon: '<path class="m" d="M19 14.6A7.8 7.8 0 0 1 9.4 5a7.8 7.8 0 1 0 9.6 9.6z"/>',
  part: '<circle class="s" cx="15.5" cy="8" r="4.2"/>' + CLOUD, partn: '<path class="m" d="M20.5 9.6A5.3 5.3 0 0 1 14 3.2a5.3 5.3 0 1 0 6.5 6.4z"/>' + CLOUD, cloud: CLOUD,
  fog: UP + '<path class="r" d="M5 18.5h14M7.5 21.5h9"/>', rain: UP + '<path class="r" d="M8.5 18l-1 3M12.5 18l-1 3M16.5 18l-1 3"/>',
  snow: UP + '<path class="sn" d="M8 18.6v.01M12 18.6v.01M16 18.6v.01M10 21.6v.01M14 21.6v.01"/>', storm: UP + '<path class="s" d="M12.8 14.5l-3.3 4.6h2.3l-.8 3.4 3.5-4.8h-2.3z"/>' };
export function icon(code, day = true) {
  const k = sky(code)[0], e = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  e.setAttribute('viewBox', '0 0 24 24'); e.setAttribute('class', 'wxi'); e.setAttribute('aria-hidden', 'true'); e.innerHTML = PIC[day ? k : { sun: 'moon', part: 'partn' }[k] ?? k]; return e;
}
