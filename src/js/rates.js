// Курсы валют. К рублю — Банк России, остальное — открытый набор currency-api (CC0) с jsDelivr. Без ключей.
import { T, RU } from './i18n.js';
import { json } from './feed.js';

export const MAX = 6, POPULAR = ['USD', 'EUR', 'CNY', 'GBP', 'RUB', 'RSD', 'KZT', 'TRY', 'BTC'];
const EXTRA = { BTC: () => T('Биткоин'), ETH: () => 'Ethereum', XAU: () => T('Золото, унция'), XAG: () => T('Серебро, унция') };
export const CODES = ['USD', 'EUR', 'RUB', 'CNY', 'GBP', 'CHF', 'JPY', 'RSD', 'TRY', 'KZT', 'BYN', 'UAH', 'GEL', 'AMD', 'AZN', 'UZS', 'KGS', 'TJS', 'MDL', 'AED', 'ILS', 'INR', 'THB', 'KRW', 'HKD', 'SGD', 'IDR', 'VND', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'SEK', 'NOK', 'DKK', 'ISK', 'BAM', 'MKD', 'ALL', 'CAD', 'AUD', 'NZD', 'BRL', 'MXN', 'ARS', 'ZAR', 'EGP', 'BTC', 'ETH', 'XAU', 'XAG'];
let names; export const nameOf = c => { if (EXTRA[c]) return EXTRA[c](); try { return (names ??= new Intl.DisplayNames(RU ? 'ru' : 'en', { type: 'currency' })).of(c); } catch { return c; } };
export const keyOf = w => `fx:${w.base}:${w.codes.join()}`;

const good = x => Number.isFinite(x) && x > 0;
async function bank(codes) {
  const j = await json('https://www.cbr-xml-daily.ru/daily_json.js'), date = String(j.Date).slice(0, 10);
  return codes.flatMap(c => { const v = j.Valute?.[c], n = v?.Nominal || 1; return good(v?.Value) ? [{ code: c, v: v.Value / n, was: good(v.Previous) ? v.Previous / n : null, date, by: 'cbr' }] : []; });
}
async function open(codes, base) {
  const b = base.toLowerCase(), file = d => json(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${d}/v1/currencies/${b}.min.json`);
  const j = await file('latest'), date = String(j.date), before = new Date(Date.parse(date) - 864e5).toISOString().slice(0, 10), old = await file(before).catch(() => null);
  return codes.flatMap(c => { const x = j[b]?.[c.toLowerCase()], y = old?.[b]?.[c.toLowerCase()]; return good(x) ? [{ code: c, v: 1 / x, was: good(y) ? 1 / y : null, date, by: 'open' }] : []; });
}
export async function load(w) {
  let got = w.base === 'RUB' ? await bank(w.codes).catch(e => { console.warn('курсы ЦБ', e.message); return []; }) : [];
  const rest = w.codes.filter(c => !got.some(x => x.code === c));
  if (rest.length) got = got.concat(await open(rest, w.base).catch(e => { if (got.length) return []; throw e; }));
  if (!got.length) throw new Error(T('таких курсов нет'));
  return { list: w.codes.flatMap(c => got.find(x => x.code === c) ?? []) };
}
const loc = RU ? 'ru' : undefined;
export const num = v => v.toLocaleString(loc, v >= 1000 ? { maximumFractionDigits: 0 } : v >= 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumSignificantDigits: 4 });
export const short = v => v >= 1e6 ? v.toLocaleString(loc, { notation: 'compact', minimumFractionDigits: 2, maximumFractionDigits: 2 }) : num(v); // для плитки
export const move = x => { if (!x.was) return null; const p = (x.v / x.was - 1) * 100, s = Math.abs(p).toLocaleString(loc, { maximumFractionDigits: Math.abs(p) < 10 ? 1 : 0 }); return { up: p > 0, flat: !Number(Math.abs(p).toFixed(1)), text: (p > 0 ? '▲' : '▼') + s + '%' }; };
export const day = d => new Date(d + 'T12:00').toLocaleDateString(loc, { day: 'numeric', month: 'long' });
