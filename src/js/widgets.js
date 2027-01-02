// Информационные плитки в верхнем ряду. Каждый вид описан в KIND: что показать, что спросить, откуда взять данные.
import { T, RU } from './i18n.js';
import * as st from './state.js';
import { h } from './ui.js';
import * as feed from './feed.js';
import * as wx from './weather.js';
import * as fx from './rates.js';
import * as sky from './sky.js';
import * as sx from './stocks.js';
import * as keys from './keys.js';

const time = at => new Date(at).toLocaleTimeString(RU ? 'ru' : undefined, { hour: '2-digit', minute: '2-digit' });
const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
const data = new Map(), errors = new Map(); // что показываем сейчас
let changed = () => {}; export const onData = fn => { changed = fn; };

// Подробности погоды: ветер, давление, солнце, луна, магнитное поле
function facts(w, d) {
  const unit = w.unit === 'f' ? T('миль/ч') : T('м/с'), m = sky.moon(), f = w.mag !== 0 && data.get('kp') ? sky.field(data.get('kp')) : null, press = wx.pressure(d, w.unit);
  const row = (name, val, more, cls = '') => h('div', {}, h('span', {}, name), h('b', { className: cls }, val), more ? h('small', {}, more) : null);
  const light = d.rise && d.set && d.rise !== d.set ? (([a, b]) => b - a)([d.rise, d.set].map(x => x.slice(0, 2) * 60 + +x.slice(3))) : 0, ahead = f?.top && sky.storm(f.top.kp) ? T`ждут бурю G${sky.storm(f.top.kp)} ${new Date(f.top.t).toLocaleDateString(RU ? 'ru' : 'en', { day: 'numeric', month: 'short' })}` : f?.top ? T`до Kp ${Math.round(f.top.kp)} за три дня` : '';
  return h('div', { className: 'facts' },
    d.wind !== null ? row(T('Ветер'), `${Math.round(d.wind)} ${unit}${d.from !== undefined && d.from !== null && Math.round(d.wind) ? ', ' + wx.side(d.from) : ''}`, d.gust ? T`порывы до ${Math.round(d.gust)}` : '') : null,
    press ? row(T('Давление'), press) : null,
    light > 0 ? [row(T('Восход'), d.rise, T`день ${Math.floor(light / 60)} ч ${light % 60} мин`), row(T('Закат'), d.set)] : null,
    row(T('Луна'), [sky.moonIcon(m, w.lat < 0), m.name], T`освещена на ${Math.round(m.lit * 100)}%`),
    f ? row(T('Магнитное поле'), sky.calm(f.kp), `Kp ${Math.round(f.kp)}${ahead ? ', ' + ahead : ''}`, sky.storm(f.kp) ? 'bad' : '') : null);
}
const pairs = (w, d) => w.items.flatMap(x => { const q = d.list.find(q => q.id === sx.idOf(x)); return q ? [[x, q]] : []; });
const freshOf = w => w.kind === 'stock' ? sx.MARKETS[w.market].fresh : of(w).fresh;
const KIND = {
  weather: {
    add: T('Погода'), fresh: 30 * 6e4, stale: 3 * 36e5, ...wx, name: w => T('Погода: ') + w.name, cap: w => w.name,
    label: (w, d) => `${w.name}: ${wx.deg(d.t, w.unit)}, ${wx.words(d.code)}`,
    face(w, d) { const t = d.days[0]; return [wx.icon(d.code, d.day), h('span', {}, st.cfg('quickTitles') ? null : h('i', {}, w.name), h('u', {}, h('b', {}, wx.deg(d.t, w.unit)), t ? h('small', {}, `${wx.deg(t.min, w.unit)}…${wx.deg(t.max, w.unit)}`.replaceAll('°', '')) : null))]; },
    title: w => [w.name, w.place],
    card(w, d) {
      const day = (s, i) => i ? new Date(s + 'T12:00').toLocaleDateString(RU ? 'ru' : 'en', { weekday: 'short', day: 'numeric' }) : T('Сегодня');
      return [h('div', { className: 'wxnow' }, wx.icon(d.code, d.day), h('b', {}, wx.deg(d.t, w.unit)), h('span', {}, wx.words(d.code), d.feels !== null ? h('small', {}, T`ощущается как ${wx.deg(d.feels, w.unit)}`) : null)), facts(w, d),
        h('div', { className: 'wxdays' }, d.days.map((x, i) => h('div', { title: wx.words(x.code) }, h('span', {}, day(x.date, i)), wx.icon(x.code), h('b', {}, wx.deg(x.max, w.unit)), h('small', {}, wx.deg(x.min, w.unit)), h('small', { className: 'wet' }, x.wet ? x.wet + '%' : ' '))))];
    },
    source: w => [link('https://open-meteo.com/', 'Open-Meteo.com'), ' (CC BY 4.0)', w.mag !== 0 && data.get('kp') ? ['; ', T('магнитное поле: '), link('https://www.swpc.noaa.gov/products/planetary-k-index', 'NOAA')] : ''], mount: mountWeather,
  },
  rate: {
    add: T('Курсы валют'), fresh: 2 * 36e5, stale: 4 * 864e5, ...fx, name: w => T`Курсы к ${w.base}: ${w.codes.slice(0, 2).join(', ') + (w.codes.length > 2 ? ' +' + (w.codes.length - 2) : '')}`, cap: w => T`к ${w.base}`,
    label: (w, d) => d.list.map(x => `${x.code} ${fx.num(x.v)} ${w.base}`).join(', '),
    face: (w, d) => [h('span', { className: 'fx' }, d.list.slice(0, 2).map(x => { const m = fx.move(x); return h('u', {}, h('i', {}, x.code, h('s', {}, '/' + w.base)), h('b', {}, fx.short(x.v)), m && !m.flat ? h('small', { className: m.up ? 'up' : 'down' }, m.text) : h('small')); }))],
    title: w => [T('Курсы валют'), T`за единицу, в ${w.base}`],
    card: (w, d) => h('div', { className: 'fxlist' }, d.list.map(x => { const m = fx.move(x); return h('div', { title: x.by === 'cbr' ? T('Банк России') : 'currency-api' }, h('b', {}, x.code), h('span', {}, fx.nameOf(x.code)), h('b', {}, fx.num(x.v)), h('small', { className: m && !m.flat ? (m.up ? 'up' : 'down') : '' }, m ? (m.flat ? '0%' : m.text) : '')); })),
    source(w, d) { const by = [...new Set((d?.list ?? []).map(x => x.by))]; return by.flatMap((b, i) => [i ? '; ' : '', b === 'cbr' ? [T('Банк России'), ' (', link('https://www.cbr-xml-daily.ru/', 'cbr-xml-daily.ru'), ')'] : link('https://github.com/fawazahmed0/exchange-api', 'currency-api'), T` на ${fx.day(d.list.find(x => x.by === b).date)}`]); }, mount: mountRates,
  },
  stock: {
    add: T('Акции'), fresh: 5 * 6e4, stale: 4 * 36e5, keyOf: sx.keyOf, load: sx.load, name: w => T`Акции, ${sx.MARKETS[w.market].name}: ${w.items.slice(0, 2).map(x => x.s).join(', ') + (w.items.length > 2 ? ' +' + (w.items.length - 2) : '')}`, cap: w => w.items.slice(0, 2).map(x => x.s).join(', '),
    label: (w, d) => pairs(w, d).map(([x, q]) => `${x.s} ${sx.price(q.v, q.c)}`).join(', ') + (w.market === 'eu' ? '. Data by Sparcero' : ''),
    face: (w, d) => [h('span', { className: 'fx st' }, pairs(w, d).slice(0, 2).map(([x, q]) => { const m = fx.move(q); return h('u', {}, h('i', {}, x.s), h('b', {}, sx.price(q.v, q.c)), m && !m.flat ? h('small', { className: m.up ? 'up' : 'down' }, m.text) : h('small')); }))],
    title: w => [T`Акции, ${sx.MARKETS[w.market].name}`, sx.MARKETS[w.market].sub],
    card: (w, d) => h('div', { className: 'fxlist st' }, w.items.map(x => { const q = d.list.find(q => q.id === sx.idOf(x)), m = q && fx.move(q), where = x.m ? `${x.n}, ${sx.venue(x.m)}` : x.n; return h('div', { title: where }, h('b', {}, x.s), h('span', {}, where), h('b', {}, q ? sx.price(q.v, q.c) : '—'), h('small', { className: m && !m.flat ? (m.up ? 'up' : 'down') : '' }, m ? (m.flat ? '0%' : m.text) : '')); })),
    source: w => w.market === 'us' ? link('https://finnhub.io/', 'Finnhub') : w.market === 'eu' ? link('https://sparcero.com/', 'Data by Sparcero') : link('https://www.moex.com/', T('Московская биржа')), mount: mountStocks,
  },
};
export const kinds = Object.entries(KIND).map(([k, x]) => [k, x.add]);
const of = w => KIND[w.kind];
export const name = w => of(w).name(w), caption = w => of(w).cap(w);

export async function prepare() { for (const w of st.widgets()) { const d = await feed.saved(of(w).keyOf(w)); if (d) data.set(w.id, d); else data.delete(w.id); } const k = await feed.saved(sky.KP); if (k) data.set('kp', k); }
async function magnet(now) { // одно на все города; без него погода обойдётся
  const on = st.widgets().filter(w => w.kind === 'weather' && !w.off && w.mag !== 0); if (!on.length) return;
  try { const was = data.get('kp')?.at, d = await feed.fetched(sky.KP, sky.KP_FRESH, now, sky.loadKp); if (d && d.at !== was) { data.set('kp', d); on.forEach(w => changed(w.id)); } } catch (e) { console.warn('Kp', e.message); }
}
export async function update(only, now = false) {
  magnet(false);
  await Promise.all(st.widgets().filter(w => !w.off && (!only || w.id === only)).map(async w => {
    try { const k = of(w), was = data.get(w.id)?.at, d = await feed.fetched(k.keyOf(w), freshOf(w), now, () => k.load(w)); if (d) { errors.delete(w.id); data.set(w.id, d); if (d.at !== was) changed(w.id); } }
    catch (e) { errors.set(w.id, e.name === 'TimeoutError' || e instanceof TypeError ? T('сервер не отвечает') : e.message); changed(w.id); if (now) throw new Error(errors.get(w.id)); }
  }));
}
export const tidyUp = () => feed.forget(new Set([sky.KP, ...st.widgets().map(w => of(w).keyOf(w))]));
export function face(w) {
  const d = data.get(w.id), old = d && Date.now() - d.at > of(w).stale;
  return h('div', { className: 'face' + (old ? ' old' : '') }, d ? of(w).face(w, d) : h('span', { className: 'wait' }, h('i', {}, caption(w)), h('small', {}, errors.get(w.id) ?? T('загружаю…'))));
}
export const label = w => { const d = data.get(w.id); return d ? of(w).label(w, d) : name(w); };
export function card(w, edit) {
  const d = data.get(w.id), k = of(w), [a, b] = k.title(w);
  return [h('div', { className: 'wxhead' }, h('div', {}, h('b', {}, a), b ? h('small', {}, b) : null), h('button', { type: 'button', className: 'btn', onclick: edit }, T('Изменить'))),
    d ? k.card(w, d) : null,
    errors.get(w.id) ? h('p', { className: 'note err' }, T('Не обновилось: ') + errors.get(w.id)) : null, errors.get(w.id) && w.market === 'ru' ? moexHelp() : null,
    d ? h('p', { className: 'note' }, T`Обновлено в ${time(d.at)}. `, T('Данные: '), k.source(w, d)) : null];
}
export const mount = (root, kind, opt) => KIND[opt.id ? st.S.widgets[opt.id].kind : kind].mount(root, opt);
async function keep(id, patch) { const key = id ?? st.uid(); st.set('widgets', key, { ...patch, ...(id ? {} : { qo: st.barEnd(), off: 0 }) }); await st.commit(); return key; }

// Окно: какие валюты и в чём считать
function mountRates(root, { id, done }) {
  const old = id ? st.S.widgets[id] : null; let codes = [...(old?.codes ?? ['USD', 'EUR'])];
  const note = h('p', { className: 'note' }), chips = h('div', { className: 'row chips' }), save = h('button', { className: 'btn main' }, old ? T('Сохранить') : T('Добавить'));
  const base = h('select', { ariaLabel: T('В какой валюте считать'), onchange: () => { codes = codes.filter(c => c !== base.value); draw(); } }, fx.CODES.filter(c => !/^(BTC|ETH|XA.)$/.test(c)).map(c => h('option', { value: c, selected: c === (old?.base ?? (RU ? 'RUB' : 'USD')) }, `${c} · ${fx.nameOf(c)}`)));
  const more = h('select', { ariaLabel: T('Добавить валюту'), onchange: () => { toggle(more.value); } });
  const toggle = c => { if (codes.includes(c)) codes = codes.filter(x => x !== c); else if (codes.length < fx.MAX) codes.push(c); else { note.textContent = T`Не больше ${fx.MAX} в одной плитке. Для остальных добавь ещё одну.`; note.classList.add('err'); more.value = ''; return; } draw(); };
  function draw() {
    const show = [...new Set([...codes, ...fx.POPULAR])].filter(c => c !== base.value);
    chips.replaceChildren(...show.map(c => { const b = h('button', { type: 'button', className: 'chip', title: fx.nameOf(c), onclick: () => { toggle(c); chips.querySelector(`[data-c="${c}"]`)?.focus(); } }, c); b.dataset.c = c; b.setAttribute('aria-pressed', codes.includes(c)); return b; }));
    more.replaceChildren(h('option', { value: '' }, T('Другая…')), ...fx.CODES.filter(c => !show.includes(c) && c !== base.value).map(c => h('option', { value: c }, `${c} · ${fx.nameOf(c)}`)));
    note.classList.remove('err'); note.textContent = codes.length > 2 ? T`На плитке видны первые две: ${codes.slice(0, 2).join(', ')}. Остальные по щелчку.` : ''; save.disabled = !codes.length;
  }
  root.replaceChildren(h('form', { className: 'form', onsubmit: async e => { e.preventDefault(); if (codes.length) done(await keep(id, { kind: 'rate', codes, base: base.value })); } }, h('h2', {}, T('Курсы валют')),
    h('div', { className: 'line' }, T('В какой валюте считать'), base), h('div', { className: 'f' }, h('span', {}, T('Что показывать')), chips), h('div', { className: 'line' }, T('Добавить валюту'), more), note,
    h('p', { className: 'note' }, T('К рублю: официальные курсы Банка России. Остальное: открытый набор currency-api, раз в день. Для сделок сверяйся со своим банком.')),
    h('div', { className: 'row end' }, h('button', { type: 'button', className: 'btn', onclick: () => done(null) }, T('Отмена')), save)));
  draw();
}
// Окно: найти город и выбрать градусы
function mountWeather(root, { id, done }) {
  const old = id ? st.S.widgets[id] : null; let pick = old ? { name: old.name, place: old.place, lat: old.lat, lon: old.lon } : null, unit = old?.unit ?? 'c', turn = 0; const mag = h('input', { type: 'checkbox', className: 'switch', role: 'switch', ariaLabel: T('Магнитные бури'), checked: old?.mag !== 0 });
  const city = h('input', { type: 'text', value: old?.name ?? '', placeholder: T('Например, Ульяновск'), ariaLabel: T('Город'), maxLength: 80, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); find(); } } });
  const list = h('div', { className: 'cities', role: 'radiogroup', ariaLabel: T('Город') }), note = h('p', { className: 'note' }), save = h('button', { className: 'btn main', disabled: !pick }, old ? T('Сохранить') : T('Добавить'));
  const say = (s, bad) => { note.textContent = s; note.classList.toggle('err', !!bad); };
  const show = all => list.replaceChildren(...all.map(c => h('label', { className: 'check' }, h('input', { type: 'radio', name: 'city', checked: c === pick, onchange: () => { pick = c; } }), h('span', {}, c.name, c.place ? h('small', {}, c.place) : null))));
  async function find() {
    const q = city.value.trim(), my = ++turn; if (q.length < 2) return say(T('Впиши название города'), true);
    say(T('Ищу…'));
    try { const all = await wx.findCity(q); if (my !== turn) return; pick = all[0] ?? null; show(all); save.disabled = !pick; say(all.length ? '' : T('Такой город не нашёлся. Попробуй написать иначе или по-английски.'), !all.length); }
    catch (e) { if (my === turn) say(T('Не получилось: ') + (e instanceof TypeError || e.name === 'TimeoutError' ? T('сервер не отвечает') : e.message), true); }
  }
  const units = h('div', { className: 'seg', role: 'group', ariaLabel: T('Градусы') }, [['c', '°C'], ['f', '°F']].map(([v, n]) => { const b = h('button', { type: 'button', onclick: () => { unit = v; units.childNodes.forEach(x => x.setAttribute('aria-pressed', x === b)); } }, n); b.setAttribute('aria-pressed', v === unit); return b; }));
  root.replaceChildren(h('form', { className: 'form', onsubmit: async e => {
    e.preventDefault(); if (!pick) return find();
    done(await keep(id, { kind: 'weather', ...pick, unit, mag: mag.checked ? 1 : 0 }));
  } }, h('h2', {}, T('Погода')), h('div', { className: 'row', style: 'flex-wrap:nowrap' }, city, h('button', { type: 'button', className: 'btn', onclick: find }, T('Найти'))), list, note,
    h('div', { className: 'line' }, T('Градусы'), units), h('div', { className: 'line' }, T('Магнитные бури'), mag),
    h('p', { className: 'note' }, T('Название города и его координаты уходят на Open-Meteo.com. Данные о магнитном поле общие для всей планеты, их даёт NOAA. Твоё местоположение Plitki не определяет.')),
    h('div', { className: 'row end' }, h('button', { type: 'button', className: 'btn', onclick: () => done(null) }, T('Отмена')), save)));
  if (pick) show([pick]); city.focus(); city.select();
}

// Сервер Мосбиржи работает на сертификате Минцифры, а Chrome ему сам не доверяет
const moexHelp = () => h('p', { className: 'note' }, T('Chrome не доверяет сертификату Мосбиржи, пока в системе не установлен корневой сертификат Минцифры. '), link('https://www.gosuslugi.ru/crt', T('Как его установить')), '. ', link('https://iss.moex.com/iss/index.json', T('Проверить доступ')), '.');
// Окно: биржа, ключ, если он нужен, поиск бумаг
function mountStocks(root, { id, done }) {
  const old = id ? st.S.widgets[id] : null, mine = { us: [], eu: [], ru: [] }; let market = old?.market ?? 'us', found = [], turn = 0, ready = false; if (old) mine[market] = [...old.items];
  const q = h('input', { type: 'text', ariaLabel: T('Название или тикер'), maxLength: 80, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); search(); } } });
  const only = h('select', { ariaLabel: T('Площадка'), onchange: () => { if (q.value.trim()) search(); } }, h('option', { value: '' }, T('Все')), sx.VENUES.map(v => h('option', { value: v[0] }, v[1])));
  const list = h('div', { className: 'cities' }), chips = h('div', { className: 'row chips' }), chosen = h('div', { className: 'f' }, h('span', {}, T('Выбрано')), chips), note = h('p', { className: 'note', role: 'status' }), body = h('div', { className: 'form in' }), help = h('div');
  const save = h('button', { className: 'btn main' }, old ? T('Сохранить') : T('Добавить')), seg = h('div', { className: 'seg', role: 'group', ariaLabel: T('Биржа') });
  const say = (s, bad) => { note.textContent = s; note.classList.toggle('err', !!bad); };
  const hint = () => mine[market].length > 2 ? T`На плитке видны первые две: ${mine[market].slice(0, 2).map(x => x.s).join(', ')}. Остальные по щелчку.` : '';
  function toggle(x) {
    const has = mine[market].some(y => sx.idOf(y) === sx.idOf(x));
    if (!has && mine[market].length >= sx.MAX) { say(T`Не больше ${sx.MAX} в одной плитке. Для остальных добавь ещё одну.`, true); return draw(true); }
    mine[market] = has ? mine[market].filter(y => sx.idOf(y) !== sx.idOf(x)) : sx.cleanItems(market, [...mine[market], x]); draw();
  }
  function draw(keep) {
    const on = mine[market];
    list.replaceChildren(...found.map(x => h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: on.some(y => sx.idOf(y) === sx.idOf(x)), onchange: () => toggle(x) }), h('span', {}, `${x.s} · ${x.n}`, h('small', {}, x.sub)))));
    chips.replaceChildren(...on.map(x => { const b = h('button', { type: 'button', className: 'chip', title: x.m ? `${x.n}, ${sx.venue(x.m)}` : x.n, ariaLabel: T`Убрать ${x.s}`, onclick: () => toggle(x) }, x.s, ' ✕'); b.setAttribute('aria-pressed', true); return b; }));
    chosen.hidden = !on.length; save.disabled = !on.length || !ready; if (!keep) say(hint());
  }
  async function search() {
    const text = q.value.trim(), my = ++turn, m = market; if (!text) return say(T('Впиши название или тикер'), true);
    say(T('Ищу…')); help.replaceChildren();
    try { const all = await sx.find(m, text, m === 'eu' ? only.value : ''); if (my !== turn) return; found = all; draw(true); say(all.length ? hint() : T('Такой бумаги не нашлось. Попробуй тикер или первое слово названия.'), !all.length); }
    catch (e) { if (my !== turn) return; say(T('Не получилось: ') + (e instanceof TypeError || e.name === 'TimeoutError' ? T('сервер не отвечает') : e.message), true); if (m === 'ru') help.replaceChildren(moexHelp()); }
  }
  async function show() {
    const my = ++turn, k = sx.MARKETS[market].key, s = k && keys.SITES[k], has = !k || await keys.get(k), open = !k || await keys.allowed(k); if (my !== turn) return;
    found = []; help.replaceChildren(); ready = !!(has && open); const saved = async text => { await show(); say(text); st.widgets().forEach(w => { if (w.kind === 'stock' && w.market === market && !w.off) update(w.id, true).catch(() => {}); }); };
    q.placeholder = { us: T('Например, Apple или AAPL'), eu: T('Например, SAP или ASML'), ru: T('Например, Сбербанк или SBER') }[market];
    seg.replaceChildren(...Object.entries(sx.MARKETS).map(([v, x]) => { const b = h('button', { type: 'button', onclick: () => { market = v; q.value = ''; show().then(() => seg.querySelector('[aria-pressed=true]').focus()); } }, x.name); b.setAttribute('aria-pressed', v === market); return b; }));
    body.replaceChildren(...[
      !has ? [h('div', { className: 'line' }, h('span', { className: 'lab' }, T`Ключ ${s.name}`), h('button', { type: 'button', className: 'btn', onclick: () => keys.how(k, saved) }, T('Получить ключ'))), h('div', {}, keys.field(k, saved)), h('p', { className: 'note' }, T('Вставляется один раз, на все плитки этой биржи.'))]
        : !open ? [h('p', { className: 'note' }, T`Котировки приходят с ${s.site}. Нужно разрешение браузера.`), h('div', { className: 'row' }, h('button', { type: 'button', className: 'btn main', onclick: async () => { if (await keys.allow(k)) saved(''); } }, T`Разрешить ${s.site}`))]
        : [market === 'eu' ? h('div', { className: 'line' }, T('Площадка'), only) : null, h('div', { className: 'row', style: 'flex-wrap:nowrap' }, q, h('button', { type: 'button', className: 'btn', onclick: search }, T('Найти'))), list],
      chosen, note, help,
      ready ? h('p', { className: 'note' }, { us: T('Котировки Finnhub, для личного использования. Туда уходят выбранные тикеры и твой ключ.'), eu: T('Data by Sparcero. Отставание 15 минут. Туда уходят выбранные бумаги и твой ключ.'), ru: T('Котировки Московской биржи, отставание 15 минут. Ключ не нужен.') }[market]) : null,
      k && has ? h('div', { className: 'line' }, h('span', { className: 'lab' }, T`Ключ ${s.name}`), h('span', { className: 'val' }, T('сохранён'), h('button', { type: 'button', className: 'btn', onclick: async () => { await keys.drop(k); show(); } }, T('Убрать')))) : null,
    ].flat().filter(Boolean)); draw();
  }
  root.replaceChildren(h('form', { className: 'form', onsubmit: async e => { e.preventDefault(); if (mine[market].length && ready) done(await keep(id, { kind: 'stock', market, items: mine[market] })); } }, h('h2', {}, T('Акции')),
    h('div', { className: 'line first' }, T('Биржа'), seg), body, h('div', { className: 'row end' }, h('button', { type: 'button', className: 'btn', onclick: () => done(null) }, T('Отмена')), save)));
  show().then(() => { if (ready) q.focus(); });
}
