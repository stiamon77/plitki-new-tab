// «Сообщить об ошибке»: собирает текст и открывает готовое обращение на GitHub. Само расширение ничего не отправляет.
import { T, lang, RU } from './i18n.js';
import { h } from './ui.js';
import * as st from './state.js';
import { REPO, NOW, STORE } from './updates.js';

const LIMIT = 7300; // GitHub отказывает, когда адрес длиннее примерно 8000 знаков
const SUPPORT = 'https://chromewebstore.google.com/detail/bljagpgiggfgigfjpdfdfamkcbodblai/support';
let draft = '', kind = 'bug', attach = true;
// Только числа и названия программ: ни адресов плиток, ни ключей, ни городов
export function facts() {
  const ua = navigator.userAgentData, br = ua?.brands?.find(b => !/not.?a.?brand|chromium/i.test(b.brand)) ?? ua?.brands?.find(b => /chromium/i.test(b.brand));
  return [`Plitki ${NOW}, ${STORE ? T('из магазина') : T('из папки')}`, `${br ? `${br.brand} ${br.version}` : 'Chrome'}, ${ua?.platform || navigator.platform}, ${RU ? 'ru' : 'en'}`,
    `${document.documentElement.dataset.theme === 'light' ? T('светлая тема') : T('тёмная тема')}, ${T`плиток: ${Object.values(st.S.tiles).filter(x => !x.del).length}, информационных: ${st.widgets().length}`}`, `${T('окно')} ${innerWidth}×${innerHeight}, ×${Math.round(devicePixelRatio * 100) / 100}`];
}
export const compose = () => draft.trim() + (attach ? '\n\n---\n' + facts().map(x => '- ' + x).join('\n') : '');
export function link() {
  const first = [...draft.trim().split('\n')[0]], title = (kind === 'bug' ? T('Ошибка: ') : T('Идея: ')) + first.slice(0, 70).join('') + (first.length > 70 ? '…' : '');
  const make = body => `${REPO}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`, full = make(compose());
  return full.length <= LIMIT ? { url: full, cut: false } : { url: make(T('Текст уже скопирован. Вставь его сюда вместо этой строки: Ctrl+V')), cut: true };
}
const copy = () => navigator.clipboard.writeText(compose()).then(() => true, () => false);
export function mountReport(root, done, toast) {
  const go = url => window.open(url, '_blank', 'noopener');
  const text = h('textarea', { value: draft, maxLength: 10000, placeholder: T('Что делал, что ожидал и что вышло'), oninput: () => { draft = text.value; err.hidden = true; } });
  const err = h('p', { className: 'note err', role: 'alert', hidden: true }), tech = h('div', { className: 'tech' }, facts().map(x => h('div', {}, x)));
  const box = h('input', { type: 'checkbox', checked: attach, onchange: () => { attach = box.checked; tech.hidden = !attach; } }); tech.hidden = !attach;
  const label = h('span'), seg = h('div', { className: 'seg', role: 'group', ariaLabel: T('Что это') });
  const draw = () => { seg.replaceChildren(...[['bug', T('Ошибка')], ['idea', T('Идея')]].map(([v, t]) => { const b = h('button', { type: 'button', onclick: () => { kind = v; draw(); seg.querySelector('[aria-pressed=true]').focus(); } }, t); b.setAttribute('aria-pressed', v === kind); return b; })); label.textContent = kind === 'bug' ? T('Что случилось') : T('Что добавить или изменить'); };
  const filled = () => { if (draft.trim().length >= 5) return true; err.textContent = T('Опиши в двух словах, что случилось'); err.hidden = false; text.focus(); return false; };
  const fail = () => { err.textContent = T('Не получилось скопировать текст. Выдели его и скопируй сам: Ctrl+A, Ctrl+C'); err.hidden = false; text.focus(); };
  async function github() { if (!filled()) return; const l = link(); if (l.cut && !await copy()) return fail(); go(l.url); done(); toast(l.cut ? T('Текст длинный, он скопирован. Вставь его на GitHub: Ctrl+V') : T('Осталось нажать кнопку отправки на GitHub')); draft = ''; }
  async function store() { if (!filled()) return; if (!await copy()) return fail(); go(SUPPORT); done(); toast(T('Текст скопирован. Вставь его на странице магазина: Ctrl+V')); }
  draw();
  root.replaceChildren(h('form', { className: 'form report', onsubmit: e => { e.preventDefault(); github(); } }, h('h2', {}, T('Сообщить об ошибке')), h('div', { className: 'line first' }, T('Что это'), seg), h('label', { className: 'f' }, label, text), err,
    h('label', { className: 'check' }, box, h('span', {}, T('Приложить сведения о системе'))), tech, h('p', { className: 'note' }, T('Сообщение увидят все на GitHub. Не пиши пароли, ключи и личные данные. Адреса плиток не отправляются.')),
    h('div', { className: 'row end' }, h('button', { type: 'button', className: 'btn', onclick: done }, T('Отмена')), h('button', { className: 'btn main' }, T('Открыть на GitHub'), ' ↗')),
    h('p', { className: 'note' }, T('Нет аккаунта GitHub? '), h('a', { href: SUPPORT, onclick: e => { e.preventDefault(); store(); } }, T('Напиши в магазине Chrome')), T(', текст скопируется сам.'))));
  text.focus();
}
