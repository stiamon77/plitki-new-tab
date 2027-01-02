// Информационные плитки в верхнем ряду. Пока одна порода: погода.
import { T, RU } from './i18n.js';
import * as st from './state.js';
import { h } from './ui.js';
import * as wx from './weather.js';

export const SITE = 'https://open-meteo.com/';
const time = at => new Date(at).toLocaleTimeString(RU ? 'ru' : undefined, { hour: '2-digit', minute: '2-digit' });
const data = new Map(), errors = new Map(); // что показываем сейчас
let changed = () => {}; export const onData = fn => { changed = fn; };

export async function prepare() { for (const w of st.widgets()) { const d = await wx.saved(w); if (d) data.set(w.id, d); else data.delete(w.id); } }
export async function update(only, now = false) {
  await Promise.all(st.widgets().filter(w => !w.off && (!only || w.id === only)).map(async w => {
    try { const was = data.get(w.id)?.at, d = await wx.refresh(w, now); if (d) { errors.delete(w.id); data.set(w.id, d); if (d.at !== was) changed(w.id); } }
    catch (e) { errors.set(w.id, e.name === 'TimeoutError' || e instanceof TypeError ? T('нет связи с Open-Meteo') : e.message); changed(w.id); if (now) throw new Error(errors.get(w.id)); }
  }));
}
export const tidyUp = () => wx.forget(st.widgets());
export function face(w) {
  const d = data.get(w.id), old = d && Date.now() - d.at > 3 * 36e5, today = d?.days[0];
  const e = h('div', { className: 'face wx' + (old ? ' old' : '') }, d ? [wx.icon(d.code, d.day), h('span', {}, st.cfg('quickTitles') ? null : h('i', {}, w.name), h('u', {}, h('b', {}, wx.deg(d.t, w.unit)), today ? h('small', {}, `${wx.deg(today.min, w.unit)}…${wx.deg(today.max, w.unit)}`.replaceAll('°', '')) : null))] : [h('span', { className: 'wait' }, h('i', {}, w.name), h('small', {}, errors.get(w.id) ?? T('загружаю…')))]);
  return e;
}
export const label = w => { const d = data.get(w.id); return d ? `${w.name}: ${wx.deg(d.t, w.unit)}, ${wx.words(d.code)}` : w.name; };
export function card(w, edit) {
  const d = data.get(w.id), day = (s, i) => i ? new Date(s + 'T12:00').toLocaleDateString(RU ? 'ru' : 'en', { weekday: 'short', day: 'numeric' }) : T('Сегодня');
  return [h('div', { className: 'wxhead' }, h('div', {}, h('b', {}, w.name), w.place ? h('small', {}, w.place) : null), h('button', { type: 'button', className: 'btn', onclick: edit }, T('Изменить'))),
    d ? [h('div', { className: 'wxnow' }, wx.icon(d.code, d.day), h('b', {}, wx.deg(d.t, w.unit)), h('span', {}, wx.words(d.code), h('small', {}, [d.feels !== null ? T`ощущается как ${wx.deg(d.feels, w.unit)}` : '', d.wind !== null ? T`ветер ${Math.round(d.wind)} ${w.unit === 'f' ? T('миль/ч') : T('м/с')}` : ''].filter(Boolean).join(', ')))),
      h('div', { className: 'wxdays' }, d.days.map((x, i) => h('div', { title: wx.words(x.code) }, h('span', {}, day(x.date, i)), wx.icon(x.code), h('b', {}, wx.deg(x.max, w.unit)), h('small', {}, wx.deg(x.min, w.unit)), h('small', { className: 'wet' }, x.wet ? x.wet + '%' : ' '))))] : null,
    errors.get(w.id) ? h('p', { className: 'note err' }, T('Не обновилось: ') + errors.get(w.id)) : null,
    h('p', { className: 'note' }, d ? T`Обновлено в ${time(d.at)}. ` : '', T('Данные: '), h('a', { href: SITE, target: '_blank', rel: 'noopener' }, 'Open-Meteo.com'), ' (CC BY 4.0)')];
}
// Окно: найти город и выбрать градусы
export function mountWeather(root, { id, done }) {
  const old = id ? st.S.widgets[id] : null; let pick = old ? { name: old.name, place: old.place, lat: old.lat, lon: old.lon } : null, unit = old?.unit ?? 'c', turn = 0;
  const city = h('input', { type: 'text', value: old?.name ?? '', placeholder: T('Например, Ульяновск'), ariaLabel: T('Город'), maxLength: 80, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); find(); } } });
  const list = h('div', { className: 'cities', role: 'radiogroup', ariaLabel: T('Город') }), note = h('p', { className: 'note' }), save = h('button', { className: 'btn main', disabled: !pick }, old ? T('Сохранить') : T('Добавить'));
  const say = (s, bad) => { note.textContent = s; note.classList.toggle('err', !!bad); };
  const show = all => list.replaceChildren(...all.map(c => h('label', { className: 'check' }, h('input', { type: 'radio', name: 'city', checked: c === pick, onchange: () => { pick = c; } }), h('span', {}, c.name, c.place ? h('small', {}, c.place) : null))));
  async function find() {
    const q = city.value.trim(), my = ++turn; if (q.length < 2) return say(T('Впиши название города'), true);
    say(T('Ищу…'));
    try { const all = await wx.findCity(q); if (my !== turn) return; pick = all[0] ?? null; show(all); save.disabled = !pick; say(all.length ? '' : T('Такой город не нашёлся. Попробуй написать иначе или по-английски.'), !all.length); }
    catch (e) { if (my === turn) say(T('Не получилось: ') + (e instanceof TypeError || e.name === 'TimeoutError' ? T('нет связи с Open-Meteo') : e.message), true); }
  }
  const units = h('div', { className: 'seg', role: 'group', ariaLabel: T('Градусы') }, [['c', '°C'], ['f', '°F']].map(([v, n]) => { const b = h('button', { type: 'button', onclick: () => { unit = v; units.childNodes.forEach(x => x.setAttribute('aria-pressed', x === b)); } }, n); b.setAttribute('aria-pressed', v === unit); return b; }));
  root.replaceChildren(h('form', { className: 'form', onsubmit: async e => {
    e.preventDefault(); if (!pick) return find();
    const key = id ?? st.uid(); st.set('widgets', key, { kind: 'weather', ...pick, unit, ...(old ? {} : { qo: st.barEnd(), off: 0 }) }); await st.commit(); done(key);
  } }, h('h2', {}, T('Погода')), h('div', { className: 'row', style: 'flex-wrap:nowrap' }, city, h('button', { type: 'button', className: 'btn', onclick: find }, T('Найти'))), list, note,
    h('div', { className: 'line' }, T('Градусы'), units),
    h('p', { className: 'note' }, T('Название города и его координаты уходят на Open-Meteo.com. Твоё местоположение Plitki не определяет.')),
    h('div', { className: 'row end' }, h('button', { type: 'button', className: 'btn', onclick: () => done(null) }, T('Отмена')), save)));
  if (pick) show([pick]); city.focus(); city.select();
}
