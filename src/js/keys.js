// Свои бесплатные ключи для источников, где без них нельзя, и окошко с инструкцией.
// Ключи лежат только в этом браузере: ни в папку синхронизации, ни в копию не попадают.
import { T } from './i18n.js';
import { h } from './ui.js';
import * as db from './db.js';

const SPARCERO = { origins: ['https://*.sparcero.com/*'] };
const probe = (url, headers) => fetch(url, { headers, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(15000) });
// В шагах *звёздочками* выделены надписи с самого сайта: они там по-английски.
export const SITES = {
  unsplash: {
    name: 'Unsplash', kv: 'unsplashKey', site: 'unsplash.com', open: 'https://unsplash.com/oauth/applications', hint: 'Access Key', like: /^[\w-]{20,120}$/,
    about: T('Для фоновых картинок. Бесплатно, 50 запросов в час: для смены фона хватает.'),
    steps: [T('Войди в Unsplash или создай аккаунт.'), T('Нажми *New Application*, отметь все галочки, затем *Accept terms*.'), T('Впиши любое название и описание, нажми *Create application*.'), T('Прокрути до раздела *Keys* и скопируй *Access Key*. Secret Key не нужен.')],
  },
  finnhub: {
    name: 'Finnhub', kv: 'key:finnhub', site: 'finnhub.io', open: 'https://finnhub.io/register', hint: 'API Key', like: /^[\w-]{10,120}$/,
    about: T('Для акций США. Бесплатно, для личного использования, карта не нужна.'),
    steps: [T('Зарегистрируйся по почте.'), T('Открой письмо от Finnhub и подтверди адрес.'), T('Зайди в *Dashboard* и скопируй *API Key*.')],
    test: key => probe('https://finnhub.io/api/v1/quote?' + new URLSearchParams({ symbol: 'AAPL', token: key })),
  },
  sparcero: {
    name: 'Sparcero', kv: 'key:sparcero', site: 'sparcero.com', open: 'https://sparcero.com/sign-up-individual/', hint: 'API key', like: /^[\w-]{10,200}$/, host: SPARCERO,
    about: T('Для акций Европы и Лондона. Бесплатно, карта не нужна.'),
    steps: [T('Впиши имя, почту и пароль, прими условия, нажми *Create account*.'), T('Если сайт попросит, подтверди адрес по ссылке из письма.'), T('Открой *Dashboard* и скопируй ключ API.'), T('При сохранении браузер спросит доступ к sparcero.com: разреши, иначе котировки не придут.')],
    test: key => probe('https://mifid.sparcero.com/api/1.0/cgi/exchange-list/', { Authorization: 'Bearer ' + key }),
  },
};
export const get = id => db.get('kv', SITES[id].kv);
export const drop = id => db.del('kv', SITES[id].kv);
export const allowed = async id => !SITES[id].host || chrome.permissions.contains(SITES[id].host);
export const allow = async id => !SITES[id].host || chrome.permissions.request(SITES[id].host);

// Сохранить ключ. Вызывать прямо из нажатия: иначе браузер не покажет запрос доступа.
export async function save(id, text) {
  const s = SITES[id], key = text.trim();
  if (!s.like.test(key)) throw new Error(T`Это не похоже на ${s.hint}`);
  if (!await allow(id)) throw new Error(T`Без доступа к ${s.site} котировки не придут`);
  let checked = true;
  if (s.test) try { const r = await s.test(key); if (r.status === 401 || r.status === 403) throw Object.assign(new Error(T`${s.name} не принял ключ. Проверь, что он скопирован целиком`), { bad: true }); checked = r.ok; } catch (e) { if (e.bad) throw e; checked = false; }
  await db.put('kv', s.kv, key);
  return checked ? T('Ключ сохранён в этом браузере') : T`Ключ сохранён, но проверить его не вышло: ${s.site} не отвечает`;
}
// Поле и кнопка. ok(сообщение) вызывается после удачи.
export function field(id, ok, main) {
  const s = SITES[id], note = h('p', { className: 'note err', role: 'alert', hidden: true });
  const inp = h('input', { type: 'password', autocomplete: 'off', spellcheck: false, placeholder: s.hint, ariaLabel: T`Ключ ${s.name}`, onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); go(); } }, oninput: () => { note.hidden = true; } });
  const btn = h('button', { type: 'button', className: 'btn' + (main ? ' main' : ''), onclick: () => go() }, T('Сохранить'));
  async function go() {
    if (btn.disabled) return; btn.disabled = true; note.hidden = true;
    try { const say = await save(id, inp.value); await ok(say); } catch (e) { note.textContent = e.message; note.hidden = false; inp.focus(); } finally { btn.disabled = false; }
  }
  return [h('div', { className: 'row keyrow' }, inp, btn), note];
}
const rich = s => s.split('*').map((x, i) => i % 2 ? h('b', {}, x) : x);
// Инструкция поверх того окна, откуда её открыли
export function how(id, ok) {
  const s = SITES[id], d = document.getElementById('how'), close = () => d.close();
  d.replaceChildren(h('div', { className: 'form' }, h('h2', { id: 'howname' }, T`Ключ ${s.name}`), h('p', { className: 'note' }, s.about),
    h('div', { className: 'row' }, h('a', { className: 'btn', href: s.open, target: '_blank', rel: 'noopener' }, T`Открыть ${s.site}`, ' ↗')),
    h('ol', { className: 'steps' }, [...s.steps, T('Вернись сюда и вставь ключ:')].map(x => h('li', {}, h('span', {}, rich(x))))),
    h('div', {}, field(id, async say => { close(); await ok(say); }, true)), h('p', { className: 'note' }, T('Ключ хранится только в этом браузере, в папку синхронизации не попадает.')),
    h('div', { className: 'row end' }, h('button', { type: 'button', className: 'btn', onclick: close }, T('Закрыть')))));
  d.setAttribute('aria-labelledby', 'howname'); d.showModal();
}
