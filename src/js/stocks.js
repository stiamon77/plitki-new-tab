// Акции. Биржи США — Finnhub, Европа и Лондон — Sparcero (у каждого свой бесплатный ключ), Россия — Московская биржа, без ключа.
import { T, RU } from './i18n.js';
import { json } from './feed.js';
import * as keys from './keys.js';
import { num } from './rates.js';

export const MAX = 6;
// Площадки Европы, которые предлагаем: код, название, страна в ISIN
export const VENUES = [['XETR', 'Xetra', 'DE'], ['XLON', T('Лондон'), 'GB'], ['XPAR', T('Париж'), 'FR'], ['XAMS', T('Амстердам'), 'NL'], ['XMIL', T('Милан'), 'IT'], ['BMEX', T('Мадрид'), 'ES'], ['XBRU', T('Брюссель'), 'BE'], ['XLIS', T('Лиссабон'), 'PT'], ['XDUB', T('Дублин'), 'IE'], ['XWBO', T('Вена'), 'AT'], ['XSTO', T('Стокгольм'), 'SE'], ['XHEL', T('Хельсинки'), 'FI'], ['XCSE', T('Копенгаген'), 'DK'], ['XOSL', T('Осло'), 'NO'], ['XPRA', T('Прага'), 'CZ'], ['ASEX', T('Афины'), 'GR']];
export const venue = m => VENUES.find(x => x[0] === m)?.[1] ?? m;
const ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
export const MARKETS = {
  us: { name: T('США'), key: 'finnhub', fresh: 5 * 6e4, sub: T('цены в долларах') },
  eu: { name: T('Европа'), key: 'sparcero', fresh: 15 * 6e4, sub: T('отставание 15 минут') },
  ru: { name: T('Россия'), key: null, fresh: 5 * 6e4, sub: T('Московская биржа, отставание 15 минут') },
};
// Чужие данные: оставляем только то, что понимаем
export function cleanItems(market, list) {
  const out = [], seen = new Set();
  for (const x of Array.isArray(list) ? list : []) {
    const s = String(x?.s ?? ''), n = String(x?.n ?? '').slice(0, 80), c = String(x?.c ?? ''), eu = market === 'eu', id = eu ? x?.m + ':' + x?.i : s;
    if (!/^[\w .\/-]{1,20}$/.test(s) || seen.has(id) || (eu && !(ISIN.test(x.i) && /^[A-Z0-9]{4}$/.test(x.m) && /^[A-Za-z]{3}$/.test(c)))) continue;
    seen.add(id); out.push(eu ? { s, n, m: x.m, i: x.i, c } : { s, n });
    if (out.length === MAX) break;
  }
  return out;
}
export const idOf = x => x.i ? x.m + ':' + x.i : x.s;
const good = x => Number.isFinite(x) && x > 0;
const stop = m => Object.assign(new Error(m), { stop: true });
// Названия приходят заглавными: APPLE INC → Apple Inc, но SAP SE остаётся
const tidy = s => s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(-])(\S)/g, (_, a, b) => a + b.toUpperCase()).replace(/\b(Se|Ag|Nv|Sa|Plc|Ab|Asa|Spa|Adr|Etf|Ucits|Kgaa|Sap|Bmw|Asml|Hsbc|Bp|Ing|Bnp|Rwe|Lvmh|Ibm|Amd|Usa|Us|Uk)\b/g, x => x.toUpperCase()).replace(/-([A-Z])$/, '-$1') : s;

async function keyFor(market) {
  const id = MARKETS[market].key; if (!id) return null;
  const key = await keys.get(id); if (!key) throw stop(T`нужен ключ ${keys.SITES[id].name}`);
  if (!await keys.allowed(id)) throw stop(T`нужен доступ к ${keys.SITES[id].site}`);
  return key;
}
const ask = async (market, url, q, headers) => {
  try { return await json(url, q, headers); } catch (e) {
    if (e.status === 401) throw stop(T`${keys.SITES[MARKETS[market].key]?.name ?? ''} не принял ключ`);
    if (market === 'ru' && e instanceof TypeError && navigator.onLine) throw stop(T('нет доступа к Мосбирже'));
    throw e;
  }
};
// --- США ---
const FH = 'https://finnhub.io/api/v1/';
async function findUS(q, key) {
  const all = (await ask('us', FH + 'search', { q, exchange: 'US', token: key })).result ?? [], up = q.toUpperCase();
  return all.filter(x => x.symbol && !/\.([A-Z]{2,}|[FLNSTV])$/.test(x.symbol)).sort((a, b) => (b.symbol === up) - (a.symbol === up)).slice(0, 12).map(x => ({ s: x.symbol, n: tidy(String(x.description ?? '')), sub: [x.type === 'Common Stock' ? T('обыкновенная акция') : x.type, T('доллары')].filter(Boolean).join(', ') }));
}
async function loadUS(items, key) {
  const out = []; let error = null;
  for (const x of items) try {
    const j = await ask('us', FH + 'quote', { symbol: x.s, token: key });
    if (good(j.c)) out.push({ id: x.s, v: j.c, was: good(j.pc) ? j.pc : null, c: 'USD' });
  } catch (e) { if (e.stop) throw e; error = e; }
  if (!out.length && error) throw error;
  return out;
}
// --- Европа ---
const PRICE = 'https://mifid.sparcero.com/api/1.0/cgi/last-prices-pc/', MAP = 'https://mapper.sparcero.com/api/1.0/';
const KINDS = /stock|share|etp|etf|reit|receipt|adr|gdr|fund|unit|preference|ny reg/i;
async function findEU(q, key, only) {
  const head = { Authorization: 'Bearer ' + key }, get = (path, p) => ask('eu', MAP + path, p, head), up = q.toUpperCase(), names = new Map();
  const note = x => { if (x?.isin && !names.has(x.isin) && (!x.market_sector || x.market_sector === 'Equity') && (!x.security_type || KINDS.test(x.security_type + ' ' + x.security_type2))) names.set(x.isin, x.name ?? ''); };
  if (ISIN.test(up)) names.set(up, '');
  else {
    // Тикер точнее названия, поэтому он первым
    if (/^[\w .\/-]{1,12}$/.test(up)) for (const x of (await get('ticker/' + up.split('/').map(encodeURIComponent).join('/'), { limit: 100 })).listings ?? []) { if (names.size < 12) note(x); }
    if (q.length >= 3) ((await get('search', { name: q, limit: 100 })).results ?? []).sort((a, b) => (a.name ?? '').length - (b.name ?? '').length).forEach(x => { if (names.size < 24) note(x); });
  }
  const isins = [...names.keys()]; if (!isins.length) return [];
  const [map, price] = [(await get('isin', { isins: isins.join(','), include: 'tickers' })).data ?? {}, await ask('eu', PRICE, { isins: isins.join(',') }, head)], out = [];
  for (const i of isins) {
    const home = VENUES.find(v => v[2] === i.slice(0, 2))?.[0], on = VENUES.map(v => v[0]).filter(m => price[i]?.[m] && (!only || m === only)).sort((a, b) => (b === home) - (a === home));
    for (const m of on.slice(0, only ? 1 : 3)) for (const c of Object.keys(price[i][m])) {
      if (!/^[A-Za-z]{3}$/.test(c)) continue; // облигации в процентах
      const all = (map[i]?.tickers ?? []).filter(t => t.operating_mic === m || t.mic === m), t = all.find(t => t.currency === c) ?? all[0];
      out.push({ s: t?.ticker ?? map[i]?.resolved?.ticker ?? i, n: tidy(names.get(i) || map[i]?.resolved?.name || t?.name || i), m, i, c, sub: `${venue(m)}, ${/^(GBX|GBp)$/.test(c) ? T('пенсы') : c}` });
    }
  }
  return out.slice(0, 15);
}
const berlin = t => new Date(t).toLocaleDateString('sv', { timeZone: 'Europe/Berlin' });
async function loadEU(items, key) {
  const j = await ask('eu', PRICE, { pairs: items.map(x => x.m + ':' + x.i).join(',') }, { Authorization: 'Bearer ' + key });
  return items.flatMap(x => {
    const p = j[x.i]?.[x.m]?.[x.c]; if (!p) return [];
    const v = good(p.p) ? p.p : p.pcp; if (!good(v)) return [];
    return [{ id: idOf(x), v, was: good(p.p) && good(p.pcp) && berlin(p.t * 1000) === berlin(Date.now()) ? p.pcp : null, c: x.c }]; // изменение за день верно, только если сделка сегодняшняя
  });
}
// --- Россия ---
const ISS = 'https://iss.moex.com/iss/', rows = t => (t?.data ?? []).map(r => Object.fromEntries(t.columns.map((c, i) => [c.toLowerCase(), r[i]])));
async function findRU(q) {
  const j = await ask('ru', ISS + 'securities.json', { q, 'iss.meta': 'off', engine: 'stock', market: 'shares', is_trading: '1', limit: '30', 'securities.columns': 'secid,shortname,name,type,primary_boardid' });
  return rows(j.securities).filter(x => x.primary_boardid === 'TQBR').slice(0, 12).map(x => ({ s: x.secid, n: x.shortname || x.secid, sub: x.name || T('рубли') }));
}
async function loadRU(items) {
  const j = await ask('ru', ISS + 'engines/stock/markets/shares/boards/TQBR/securities.json', { securities: items.map(x => x.s).join(','), 'iss.meta': 'off', 'iss.only': 'securities,marketdata', 'securities.columns': 'SECID,PREVPRICE', 'marketdata.columns': 'SECID,LAST' });
  const last = new Map(rows(j.marketdata).map(x => [x.secid, x.last]));
  return rows(j.securities).flatMap(x => { const v = last.get(x.secid); return good(v) ? [{ id: x.secid, v, was: good(x.prevprice) ? x.prevprice : null, c: 'RUB' }] : good(x.prevprice) ? [{ id: x.secid, v: x.prevprice, was: null, c: 'RUB' }] : []; });
}
export async function find(market, q, only) { const key = await keyFor(market); return market === 'us' ? findUS(q, key) : market === 'eu' ? findEU(q, key, only) : findRU(q); }
export const keyOf = w => 'st:' + w.market + ':' + w.items.map(idOf).join(',');
export async function load(w) {
  const key = await keyFor(w.market), got = await (w.market === 'us' ? loadUS(w.items, key) : w.market === 'eu' ? loadEU(w.items, key) : loadRU(w.items));
  const list = w.items.flatMap(x => got.find(g => g.id === idOf(x)) ?? []); if (!list.length) throw new Error(T('таких котировок нет'));
  return { list };
}
// Цена со знаком валюты. В Лондоне часть цен в пенсах.
export function price(v, c) {
  if (/^(GBX|GBp)$/.test(c)) return num(v) + 'p';
  let sign = c + ' '; try { const s = new Intl.NumberFormat(RU ? 'ru' : 'en', { style: 'currency', currency: c, currencyDisplay: 'narrowSymbol' }).formatToParts(1).find(x => x.type === 'currency').value; sign = /^[A-Za-zА-я]/.test(s) ? s + ' ' : s; } catch { /* неизвестная валюта: останется код */ }
  return sign + num(v);
}
