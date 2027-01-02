// Информационные плитки в верхнем ряду. Каждый вид описан в KIND: что показать, что спросить, откуда взять данные.
import { T, RU } from './i18n.js';
import * as st from './state.js';
import { h } from './ui.js';
import * as feed from './feed.js';
import * as wx from './weather.js';
import * as fx from './rates.js';
import * as sky from './sky.js';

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
    try { const k = of(w), was = data.get(w.id)?.at, d = await feed.fetched(k.keyOf(w), k.fresh, now, () => k.load(w)); if (d) { errors.delete(w.id); data.set(w.id, d); if (d.at !== was) changed(w.id); } }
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
    errors.get(w.id) ? h('p', { className: 'note err' }, T('Не обновилось: ') + errors.get(w.id)) : null,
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
