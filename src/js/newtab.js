import { T } from './i18n.js';
import * as st from './state.js';
import * as sync from './sync.js';
import { applyBg, nextBg, currentBg, usesWeb, usesFolder, refillWeb, onBg, onCredit, folderCount, webState } from './bg.js';
import { TOPICS, topics, sources, WH, getKey, setKey, unsplashHome } from './web.js';
import { mountEditor } from './editor.js';
import { findLogos, hostOf, AUTO } from './logos.js';
import { shrink, pickBacking } from './image.js';
import { h, letterFace } from './ui.js';
import { tidy, askIcons, mayLook, SHOTS, GICONS } from './shot.js';
import { lang, setLang, RU } from './i18n.js';
import * as fvd from './fvd.js';

const $ = id => document.getElementById(id);
const grid = $('grid'), nav = $('groups'), menu = $('menu'), panel = $('settings');
let cur = localStorage.group;
const HOME = 'https://github.com/stiamon77/plitki-new-tab';
const out = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
let origin = null; // откуда текущий фон

// ---------- показ ----------
function look() {
  const r = document.documentElement;
  r.dataset.theme = st.cfg('theme');
  r.style.setProperty('--tile', st.cfg('size') + 'px'); r.style.setProperty('--fs', st.cfg('fontSize') + 'px');
  r.style.setProperty('--quick', st.cfg('quickSize') + 'px');
  $('nextbg').hidden = !usesFolder() && !usesWeb(); $('keepbg').hidden = !usesWeb() || !!origin?.file; // свою картинку сохранять незачем
}
function drawGroups() {
  const gs = st.groups(); if (!gs.some(g => g.id === cur)) cur = gs[0].id;
  localStorage.group = cur;
  nav.replaceChildren(...gs.map(g => {
    const b = h('button', { draggable: true, title: g.name, onclick: () => { cur = g.id; draw(); }, oncontextmenu: e => { if (e.shiftKey) return; e.preventDefault(); groupMenu(g, e); }, ondblclick: () => renameGroup(g) }, g.name);
    b.setAttribute('aria-current', g.id === cur); b.dataset.g = g.id; return b;
  }), h('button', { title: T('Новая группа'), ariaLabel: T('Новая группа'), onclick: addGroup }, '+'));
}
// ---------- быстрый доступ ----------
let qturn = 0;
async function drawQuick() {
  const list = st.cfg('quick') ? st.quick() : [], my = ++qturn, pics = await Promise.all(list.map(t => st.imageUrl(t.img)));
  if (my !== qturn) return;
  $('quick').hidden = !list.length; $('quick').dataset.align = st.cfg('quickAlign');
  $('quick').replaceChildren(...list.map((t, i) => {
    const a = h('a', { className: 'q', href: t.url, title: t.name + '\n' + t.url, ariaLabel: t.name, draggable: true, rel: 'noopener', onclick: e => go(e, t.url), oncontextmenu: e => { if (e.shiftKey) return; e.preventDefault(); tileMenu(t, e); } }, faceOf(t, pics[i]), st.cfg('quickTitles') ? h('span', { className: 'qname' }, t.name) : null);
    if (st.cfg('open') === 'new') a.target = '_blank';
    a.dataset.q = t.id; return a;
  }));
}
let turn = 0;
async function draw() {
  look(); drawGroups(); drawQuick();
  const my = ++turn, list = st.tiles(cur);
  const pics = await Promise.all(list.map(t => st.imageUrl(t.img)));
  if (my !== turn) return;
  grid.replaceChildren(...list.map((t, i) => tile(t, pics[i])),
    h('div', { className: 'tile' }, h('button', { className: 'new', ariaLabel: T('Добавить сайт'), onclick: () => edit() }, h('div', { className: 'face' }, '+'), h('span', { className: 'name' }, T('Добавить сайт')))));
}
const shortUrl = u => { try { return decodeURI(u).replace(/^\w+:\/\/(www\.)?/, '').replace(/\/$/, ''); } catch { return u; } };
function faceOf(t, src) {
  const face = h('div', { className: 'face' + (t.fit === 'cover' ? ' cover' : '') });
  if (src) { const i = h('img', { src, alt: '', draggable: false }); i.style.padding = t.fit === 'cover' ? 0 : t.pad + '%'; face.style.background = t.back; face.append(i); }
  else face.append(letterFace(t.name || hostOf(t.url), face));
  return face;
}
function tile(t, src) {
  const face = faceOf(t, src);
  const a = h('a', { href: t.url, title: t.name + '\n' + t.url, draggable: true, rel: 'noopener', onclick: e => go(e, t.url) }, face, st.cfg('titles') ? h('span', { className: 'name' }, st.cfg('caption') === 'url' ? shortUrl(t.url) : t.name) : null);
  if (st.cfg('open') === 'new') a.target = '_blank';
  if (!st.cfg('titles')) a.ariaLabel = t.name;
  const d = h('div', { className: 'tile', oncontextmenu: e => { if (e.shiftKey) return; e.preventDefault(); tileMenu(t, e); } }, a, h('button', { className: 'more', title: T('Действия'), ariaLabel: T('Действия: ') + t.name, onclick: e => tileMenu(t, e) }, '⋯'));
  d.dataset.id = t.id; return d;
}
function go(e, url, how = st.cfg('open')) {
  const web = /^https?:/.test(url);
  if (e?.ctrlKey || e?.metaKey || e?.shiftKey || (web && how !== 'bg')) return; // ссылку откроет сам браузер
  e?.preventDefault();
  if (how === 'cur') chrome.tabs.update({ url }); else chrome.tabs.create({ url, active: how !== 'bg' });
}

// ---------- меню и окна ----------
function openMenu(items, e) {
  menu.replaceChildren(...items.map(([n, fn, bad]) => { const b = h('button', { role: 'menuitem', onclick: () => { menu.hidden = true; fn(); } }, n); if (bad) b.style.color = 'var(--bad)'; return b; }));
  menu.hidden = false;
  const r = e.currentTarget?.getBoundingClientRect?.(), x = e.clientX || r?.left || 0, y = e.clientY || r?.bottom || 0;
  menu.style.left = Math.min(x, innerWidth - menu.offsetWidth - 8) + 'px'; menu.style.top = Math.min(y, innerHeight - menu.offsetHeight - 8) + 'px';
  menu.firstChild.focus();
}
addEventListener('pointerdown', e => { if (!menu.contains(e.target)) menu.hidden = true; if (!panel.hidden && !panel.contains(e.target) && !e.target.closest('dialog,#gear,#toast')) panel.hidden = true; });
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!menu.hidden) menu.hidden = true; else if (!document.querySelector('dialog[open]')) panel.hidden = true; }
  if (!menu.hidden && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); const l = [...menu.children]; l[(l.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus(); }
});
const tileMenu = (t, e) => openMenu([
  [T('Открыть в новой вкладке'), () => chrome.tabs.create({ url: t.url })],
  [T('Изменить'), () => edit(t.id)],
  [st.S.tiles[t.id].q ? T('Убрать из быстрого доступа') : T('В быстрый доступ'), () => { st.setQuick(t.id, !st.S.tiles[t.id].q); return st.commit(); }],
  [T('Удалить'), () => drop('tiles', [t.id], T`Плитка «${t.name}» удалена`), 1]], e);
const groupMenu = (g, e) => openMenu([
  [T('Переименовать'), () => renameGroup(g)],
  ...(st.groups().length > 1 ? [[T('Удалить группу'), () => delGroup(g), 1]] : [])], e);
function toast(text, label, fn) {
  $('toast').replaceChildren(text, ...(label ? [h('button', { className: 'btn', onclick: () => { $('toast').hidden = true; fn(); } }, label)] : []));
  $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').hidden = true, 8000);
}
async function drop(part, ids, text, also = []) {
  const keep = [...ids.map(i => [part, i]), ...also.map(i => ['tiles', i])].map(([p, i]) => [p, i, { ...st.S[p][i] }]);
  keep.forEach(([p, i]) => st.set(p, i, null)); await st.commit();
  toast(text, T('Вернуть'), async () => { keep.forEach(([p, i, v]) => { const { u, ...rest } = v; st.set(p, i, rest); }); await st.commit(); });
}
function ask(title, value, ok, text) {
  const d = $('ask'), inp = value === null ? null : h('input', { type: 'text', value, maxLength: 80, required: true });
  d.replaceChildren(h('form', { className: 'form', onsubmit: e => { e.preventDefault(); if (inp && !inp.value.trim()) return; d.close(); ok(inp?.value.trim()); } },
    h('h2', {}, title), text ? h('p', { className: 'note' }, text) : null, inp,
    h('div', { className: 'row end' }, h('button', { type: 'button', className: 'btn', onclick: () => d.close() }, T('Отмена')), h('button', { className: 'btn main' }, T('Готово')))));
  d.showModal(); inp?.select();
}
const addGroup = () => ask(T('Новая группа'), '', async name => { const id = st.uid(); st.set('groups', id, { name, o: (st.groups().at(-1)?.o ?? 0) + 1 }); cur = id; await st.commit(); });
const renameGroup = g => ask(T('Название группы'), g.name, async name => { st.set('groups', g.id, { name }); await st.commit(); });
const delGroup = g => { const t = st.tiles(g.id); drop('groups', [g.id], T`Группа «${g.name}» удалена, плиток: ${t.length}`, t.map(x => x.id)); };
function edit(id) {
  const d = $('editor'); d.showModal();
  mountEditor(d, { id, group: cur, done: x => { d.close(); if (x && !st.S.tiles[x].del) { cur = st.S.tiles[x].g; draw(); } } });
}

// ---------- перетаскивание ----------
let drag = null;
const clear = () => document.querySelectorAll('.before,.after,.drop').forEach(e => e.classList.remove('before', 'after', 'drop'));
document.addEventListener('dragstart', e => {
  const k = e.target.closest?.('.q');
  if (k) { drag = { quick: k.dataset.q }; e.dataTransfer.effectAllowed = 'move'; k.classList.add('dragging'); return; }
  const t = e.target.closest?.('.tile'), g = e.target.closest?.('#groups button[data-g]');
  drag = t?.dataset.id ? { tile: t.dataset.id } : g ? { group: g.dataset.g } : null;
  if (drag) { e.dataTransfer.effectAllowed = 'move'; t?.classList.add('dragging'); if (t) e.dataTransfer.setDragImage(t.querySelector('.face'), 40, 30); }
});
document.addEventListener('dragend', () => { drag = null; clear(); document.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging')); });
document.addEventListener('dragover', e => {
  if (!drag) return;
  const bar = !drag.group && e.target.closest('#quick');
  if (bar) { clear(); e.preventDefault(); const k = e.target.closest('.q'); if (k && k.dataset.q !== (drag.quick ?? drag.tile)) { const r = k.getBoundingClientRect(); k.classList.add(e.clientX < r.left + r.width / 2 ? 'before' : 'after'); } else if (drag.tile) bar.classList.add('drop'); return; }
  if (drag.quick) return clear();
  const g = e.target.closest('#groups button[data-g]'), t = drag.tile && e.target.closest('.tile[data-id]');
  clear(); if (!g && !t) return; e.preventDefault();
  if (g) g.classList.add('drop'); else if (t.dataset.id !== drag.tile) { const r = t.getBoundingClientRect(); t.classList.add(e.clientX < r.left + r.width / 2 ? 'before' : 'after'); }
});
const quickBetween = (id, target, after) => between(st.quick().filter(x => x.id !== id).map(x => ({ id: x.id, o: x.qo })), target, after);
const between = (list, id, after) => { const l = list, i = l.findIndex(x => x.id === id), a = after ? l[i] : l[i - 1], b = after ? l[i + 1] : l[i]; return a && b ? (a.o + b.o) / 2 : a ? a.o + 1 : b.o - 1; };
document.addEventListener('drop', async e => {
  if (!drag) return;
  if (!drag.group && e.target.closest('#quick')) {
    e.preventDefault(); const id = drag.quick ?? drag.tile, k = e.target.closest('.q');
    if (k && k.dataset.q !== id) st.set('tiles', id, { q: 1, qo: quickBetween(id, k.dataset.q, k.classList.contains('after')) });
    else if (drag.tile && !st.S.tiles[id].q) st.setQuick(id, true); else return;
    return st.commit();
  }
  if (drag.quick) return;
  const d = drag, g = e.target.closest('#groups button[data-g]'), t = d.tile && e.target.closest('.tile[data-id]');
  if (!g && !t) return; e.preventDefault();
  if (d.group && g && g.dataset.g !== d.group) { const r = g.getBoundingClientRect(); st.set('groups', d.group, { o: between(st.groups().filter(x => x.id !== d.group), g.dataset.g, e.clientX > r.left + r.width / 2) }); }
  else if (d.tile && g) st.set('tiles', d.tile, { g: g.dataset.g, o: st.lastOrder(g.dataset.g) });
  else if (d.tile && t && t.dataset.id !== d.tile) st.set('tiles', d.tile, { g: st.S.tiles[t.dataset.id].g, o: between(st.tiles(st.S.tiles[t.dataset.id].g).filter(x => x.id !== d.tile), t.dataset.id, t.classList.contains('after')) });
  else return;
  await st.commit();
});

// ---------- настройки ----------
const sel = (k, label, opts) => h('label', { className: 'f' }, label, h('select', { onchange: e => st.setCfg(k, e.target.value) }, opts.map(([v, n]) => h('option', { value: v, selected: v === st.cfg(k) }, n))));
const range = (k, label, min, max) => h('label', { className: 'f' }, label, h('input', { type: 'range', min, max, value: st.cfg(k), onchange: e => st.setCfg(k, +e.target.value), oninput: e => { if (k === 'size') document.documentElement.style.setProperty('--tile', e.target.value + 'px'); if (k === 'quickSize') document.documentElement.style.setProperty('--quick', e.target.value + 'px'); if (k === 'fontSize') document.documentElement.style.setProperty('--fs', e.target.value + 'px'); if (k === 'bgDim') document.documentElement.style.setProperty('--dim', e.target.value / 100); } }));
const check = (k, label) => h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: st.cfg(k), onchange: e => st.setCfg(k, e.target.checked) }), h('span', {}, label));
const btn = (n, fn, cls = '') => h('button', { type: 'button', className: 'btn ' + cls, onclick: fn }, n);
const choose = (accept, fn, many = false) => { const f = $('file'); f.value = ''; f.accept = accept; f.multiple = many; f.onchange = () => f.files[0] && fn(many ? [...f.files] : f.files[0]); f.click(); };
const guard = fn => async (...a) => { try { await fn(...a); } catch (e) { if (e.name !== 'AbortError') toast(T('Не получилось: ') + e.message); } };

function drawSettings() {
  if (panel.hidden) return;
  const s = sync.status, name = sync.folderName(), top = panel.scrollTop, m = st.cfg('bgMode');
  panel.replaceChildren(
    h('div', { className: 'head' }, h('h2', {}, T('Настройки')), h('button', { className: 'ico', ariaLabel: T('Закрыть настройки'), onclick: () => panel.hidden = true }, '✕')),
    h('section', {}, h('h3', {}, T('Синхронизация')),
      name ? h('div', {}, T('Папка: '), h('b', {}, name)) : h('p', { className: 'note' }, T('Выбери папку внутри Google Диска или Nextcloud на этом компьютере. На другом компьютере укажи ту же папку.')),
      h('div', { className: 'state ' + s.code }, s.text),
      h('div', { className: 'row' }, s.code === 'need' ? btn(T('Дать доступ'), guard(sync.reconnect), 'main') : null, name && s.code !== 'need' ? btn(T('Синхронизировать'), () => sync.sync()) : null,
        btn(name ? T('Другая папка') : T('Выбрать папку'), guard(sync.pick), name ? '' : 'main'), name ? btn(T('Отключить'), sync.forget) : null)),
    h('section', {}, h('h3', {}, T('Фон')),
      sel('bgMode', T('Что показывать'), [['color', T('Цвет')], ['image', T('Одна картинка')], ['folder', T('Папка backgrounds, с автосменой')], ['web', T('Подбирать из интернета')], ['mix', T('Из интернета и из папки, вперемешку')]]),
      m === 'color' ? h('label', { className: 'f' }, T('Цвет'), h('input', { type: 'color', value: st.cfg('bgColor'), onchange: e => st.setCfg('bgColor', e.target.value) })) : null,
      m === 'image' ? h('div', { className: 'row' }, btn(T('Выбрать картинку'), () => choose('image/*', guard(async f => { const n = await st.saveImage(await shrink(f, 2560)); await st.setCfg('bgImage', n); })))) : null,
      usesFolder() ? [m === 'mix' ? null : sel('bgRotate', T('Менять'), [['tab', T('Каждую новую вкладку')], ['hour', T('Раз в час')], ['day', T('Раз в день')], ['off', T('Только вручную')]]),
        name ? h('div', {}, T('Картинки клади сюда:'), h('div', { className: 'path' }, `${name} \\ backgrounds`)) : null,
        h('p', { className: 'note' }, !name ? T('Сначала выбери папку синхронизации (раздел выше). Внутри неё появится папка backgrounds, туда и клади картинки.')
          : folderCount === null ? (s.code === 'need' ? T('Нужен доступ к папке: нажми «Дать доступ» в разделе «Синхронизация».') : T('Проверяю папку…'))
          : (folderCount ? T`Картинок в папке: ${folderCount}. ` : T('Папка пока пуста. ')) + T('Это папка внутри той, что выбрана для синхронизации. Новые картинки подхватятся сами в течение минуты. Лучше всего 2560×1440, jpg, png или webp.'))] : null,
      usesFolder() ? [check('bgRandom', T('В случайном порядке')), st.cfg('bgRandom') ? null : h('p', { className: 'note' }, m === 'mix' ? T('По очереди: картинка с сайта, картинка из папки. Файлы из папки идут по имени.') : T('По очереди: файлы идут по имени.'))] : null,
      usesWeb() ? webSettings() : null,
      usesFolder() || usesWeb() ? h('p', { className: 'note', id: 'origin' }, h('b', {}, T('Сейчас на экране: ')), ...(origin ? originLine(origin) : [T('прежняя картинка, новая ещё не загрузилась')])) : null,
      m !== 'color' ? [sel('bgFit', T('Размещение'), [['cover', T('Заполнить')], ['contain', T('Целиком')], ['tile', T('Замостить')]]), range('bgDim', T('Затемнение'), 0, 80)] : null),
    h('section', {}, h('h3', {}, T('Плитки')), range('size', T('Размер'), 110, 340), range('fontSize', T('Размер подписи'), 11, 20), check('titles', T('Показывать подписи')), sel('caption', T('Что в подписи'), [['name', T('Название')], ['url', T('Адрес')]]),
      sel('open', T('Открывать сайт'), [['cur', T('В этой вкладке')], ['new', T('В новой вкладке')], ['bg', T('В новой вкладке, в фоне')]]), sel('theme', T('Тема'), [['dark', T('Тёмная')], ['light', T('Светлая')]])),
    h('section', {}, h('h3', {}, T('Быстрый доступ')), check('quick', T('Показывать ряд над меню')),
      st.cfg('quick') ? [range('quickSize', T('Размер'), 36, 160), check('quickTitles', T('Подписи')), sel('quickAlign', T('Расположение'), [['left', T('Слева')], ['center', T('По центру')]]),
        h('p', { className: 'note' }, st.quick().length ? T`Плиток в ряду: ${st.quick().length}. Порядок меняется перетаскиванием.` : T('Пока пусто. Добавить плитку: правой кнопкой по ней → «В быстрый доступ», или галочкой в окне плитки.'))] : null),
    h('section', {}, h('h3', {}, T('Логотипы')), check('autoLogo', T('Искать логотип сразу, как вписан адрес')), check('autoShot', T('Логотипа нет: делать снимок сайта')),
      h('p', { className: 'note' }, SHOTS ? T('Для снимка сайт на несколько секунд открывается в отдельном окне. Chrome один раз спросит доступ ко всем сайтам; расширение берёт его только на время снимка и сразу возвращает.') : T('Снимок делается, когда добавляешь открытый сайт кнопкой Plitki на панели браузера.')),
      h('p', { className: 'note' }, GICONS ? T('При поиске логотипа имя сайта и название плитки уходят в Google (значки), Wikidata и jsDelivr. Больше ничего не отправляется.') : T('При поиске логотипа имя сайта и название плитки уходят в Wikidata и jsDelivr. Больше ничего не отправляется.')),
      h('div', { className: 'row' }, btn(filling ? T('Остановить') : T('Подобрать всем без картинки'), fillAll))),
    h('section', {}, h('h3', {}, T('Копия данных')), h('p', { className: 'note' }, T('Загрузка добавляет плитки к имеющимся, ничего не удаляя. Подходит копия из Plitki, файл закладок браузера (HTML) и экспорт Speed Dial [FVD]. Текст из окна экспорта FVD можно просто вставить сюда: Ctrl+V.')),
      h('div', { className: 'row' }, btn(T('Сохранить в файл'), guard(exportAll)), btn(T('Загрузить из файла'), () => choose('.json,.html,.htm,.txt', guard(importFiles), true))), fvdBlock()),
    h('section', {}, h('h3', {}, T('О расширении')),
      h('label', { className: 'f' }, 'Язык / Language', h('select', { onchange: e => setLang(e.target.value) }, [['auto', T('Как в браузере')], ['ru', 'Русский'], ['en', 'English']].map(([v, n]) => h('option', { value: v, selected: v === lang }, n)))),
      h('p', { className: 'note' }, `Plitki ${chrome.runtime.getManifest().version} · `, out(HOME, T('исходный код')), ' · ', out(HOME + '/blob/main/PRIVACY.md', T('конфиденциальность')), ' · ', out(HOME + '/blob/main/LICENSE', 'GPL-3.0'))));
  panel.scrollTop = top;
}
// Доступ к Wallhaven спрашиваем только здесь, по нажатию кнопки.
let lack = [], hasKey = false;
const recheck = async () => { ({ lack } = await sources()); hasKey = !!await getKey(); drawSettings(); };
const askWeb = guard(async () => { if (await chrome.permissions.request(WH)) refillWeb(true); await recheck(); });
const saveKey = guard(async v => {
  v = v.trim(); if (v && !/^[\w-]{20,120}$/.test(v)) return toast(T('Это не похоже на Access Key'));
  await setKey(v); await recheck(); if (v) { toast(T('Ключ сохранён в этом браузере')); refillWeb(true); }
});
function webSettings() {
  const on = topics(), known = TOPICS.map(t => t[1]);
  const save = list => st.setCfg('webTopics', [...new Set(list)].join(','));
  const src = st.cfg('webSource'), text = { need: src === 'unsplash' ? T('Нужен ключ Unsplash.') : src === 'both' ? T('Нужно разрешение для Wallhaven или ключ Unsplash.') : T('Нужно разрешение на сайт wallhaven.cc.'), busy: T('Подбираю картинки…'), empty: T('По этим темам подходящих картинок не нашлось. Добавь тему или сними «Только тёмные».'), ok: T('Картинки подобраны. Кнопки вверху справа: следующий фон и сохранить в папку.') };
  const err = webState.startsWith('error:');
  const key = h('input', { type: 'password', autocomplete: 'off', spellcheck: false, placeholder: hasKey ? T('Ключ сохранён') : 'Access Key', ariaLabel: 'Access Key Unsplash', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); saveKey(key.value); } } });
  return [h('label', { className: 'f' }, T('Откуда'), h('select', { onchange: async e => { await st.setCfg('webSource', e.target.value); recheck(); } }, [['wallhaven', 'Wallhaven'], ['unsplash', 'Unsplash'], ['both', T('Wallhaven и Unsplash')]].map(([v, n]) => h('option', { value: v, selected: v === src }, n)))),
    src !== 'wallhaven' ? h('div', { className: 'f' }, h('div', { className: 'note' }, T('Ключ Unsplash. Хранится только в этом браузере, в папку не попадает.')), h('div', { className: 'row', style: 'flex-wrap:nowrap' }, key, btn(T('Сохранить'), () => saveKey(key.value)), hasKey ? btn(T('Убрать'), () => saveKey('')) : h('a', { className: 'btn', href: 'https://unsplash.com/oauth/applications', target: '_blank', rel: 'noopener' }, T('Получить')))) : null,
    sel('bgRotate', T('Менять'), [['tab', T('Каждую новую вкладку')], ['hour', T('Раз в час')], ['day', T('Раз в день')], ['off', T('Только вручную')]]),
    h('div', { className: 'f' }, h('div', { className: 'note' }, T('Темы, можно несколько')), h('div', { className: 'row chips' }, TOPICS.map(([n, q]) => { const b = h('button', { type: 'button', className: 'chip', onclick: () => save(on.includes(q) ? on.filter(x => x !== q) : [...on, q]) }, n); b.setAttribute('aria-pressed', on.includes(q)); return b; }))),
    h('label', { className: 'f' }, T('Свои темы, по-английски, через запятую'), h('input', { type: 'text', value: on.filter(x => !known.includes(x)).join(', '), placeholder: 'lighthouse, northern lights', onchange: e => save([...on.filter(x => known.includes(x)), ...e.target.value.split(',').map(x => x.trim().slice(0, 60)).filter(Boolean)]) })),
    check('webDark', T('Только тёмные')),
    h('div', { className: 'state ' + (err ? 'error' : webState) }, err ? T('Не получилось: ') + webState.slice(6) : text[webState] ?? ''),
    lack.includes('wallhaven') ? h('div', { className: 'row' }, btn(T('Разрешить wallhaven.cc'), askWeb, 'main')) : null];
}
$('gear').onclick = () => { panel.hidden = !panel.hidden; drawSettings(); recheck(); };
new MutationObserver(() => {
  const root = document.documentElement, on = !panel.hidden; if (on === root.classList.contains('lock')) return;
  document.body.style.paddingRight = on ? innerWidth - root.clientWidth + 'px' : ''; // чтобы плитки не прыгали
  root.classList.toggle('lock', on);
}).observe(panel, { attributes: true, attributeFilter: ['hidden'] }); // одна полоса прокрутки, а не две
$('nextbg').onclick = guard(async () => { $('nextbg').disabled = true; try { await nextBg(); } finally { $('nextbg').disabled = false; } if (usesFolder()) sync.syncSoon(); drawSettings(); });
$('keepbg').onclick = guard(async () => {
  const b = await currentBg(); if (!b?.blob) return toast(T('Фон ещё не загрузился'));
  const uns = b.blob.url, file = uns ? await (await fetch(uns)).blob() : b.blob;
  if (!await sync.canSave()) return toast(T('Сначала подключи папку синхронизации в настройках'));
  toast(T('Сохранено в ') + await sync.saveBackground(`${uns ? 'unsplash-' + b.name.slice(6) : 'wallhaven-' + b.name.slice(4)}.${file.type.split('/')[1].replace('jpeg', 'jpg')}`, file));
});
onBg(async () => { lack = (await sources()).lack; drawSettings(); });
// Откуда текущий фон: подпись в углу и строка в настройках.
const ext = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
const originLine = b => b.url ? [T('Unsplash, автор '), ext(b.page, b.author), ', ', ext(b.photo, T('открыть фото'))] : b.wh ? ['Wallhaven, ', ext('https://wallhaven.cc/w/' + b.wh, T('открыть картинку'))] : [T`твоя папка, файл ${b.file}`];
onCredit(b => {
  const changed = JSON.stringify(b) !== JSON.stringify(origin); origin = b;
  $('keepbg').hidden = !usesWeb() || !!b?.file;
  if (changed && b) drawSettings();
  $('credit').hidden = !b || !!b.file; if (!b || b.file) return;
  if (b.wh) return $('credit').replaceChildren(T('Фон: '), ext('https://wallhaven.cc/w/' + b.wh, 'Wallhaven'));
  $('credit').replaceChildren(T('Фото: '), h('a', { href: b.page, target: '_blank', rel: 'noopener' }, b.author), ' / ', h('a', { href: unsplashHome, target: '_blank', rel: 'noopener' }, 'Unsplash'));
});

let filling = false;
async function fillAll() {
  if (filling) { filling = false; return; }
  if (!mayLook()) return toast(T('Искать логотипы в каталогах Wikidata и jsDelivr? Туда уйдут адреса сайтов без пути и названия плиток.'), T('Искать'), () => { localStorage.logoNet = 'yes'; fillAll(); });
  const list = st.tiles().filter(t => !t.img && /^https?:/.test(t.url)); if (!list.length) return toast(T('У всех плиток уже есть картинки'));
  filling = true; await askIcons(); drawSettings(); let ok = 0, n = 0;
  for (const t of list) {
    if (!filling) break; toast(T`Логотипы: ${++n} из ${list.length}`);
    try {
      const best = (await findLogos(t.url, t.name))[0];
      if (best?.score >= AUTO && st.S.tiles[t.id] && !st.S.tiles[t.id].del && !st.S.tiles[t.id].img) { const b = await shrink(best.blob); st.set('tiles', t.id, { img: await st.saveImage(b), fit: 'contain', back: await pickBacking(b) }); await st.commit(); ok++; }
    } catch (e) { console.warn(t.url, e); }
    await new Promise(r => setTimeout(r, 400));
  }
  filling = false; drawSettings(); toast(T`Готово: найдено ${ok} из ${n}`);
}

// ---------- копия ----------
const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
async function exportAll() {
  const db = await import('./db.js'), images = {};
  for (const n of st.usedImages()) { const b = await db.get('img', n); if (b) images[n] = await b64(b); }
  const url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'plitki', version: 1, ...st.S, images })], { type: 'application/json' }));
  h('a', { href: url, download: `plitki-${new Date().toLocaleDateString('sv')}.json` }).click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
}
// Перенос из Speed Dial [FVD]: сначала показываем, что нашлось, потом по кнопке переносим.
let moving = null;
function fvdBlock() {
  if (!moving) return null;
  const { data, pics } = moving, c = fvd.count(data, pics), line = (n, text) => n ? h('li', {}, text) : null;
  const web = h('input', { type: 'checkbox', checked: true });
  return h('div', { className: 'fvd', id: 'fvd' }, h('b', {}, T`Speed Dial [FVD]: плиток ${data.tiles.length}, групп ${data.groups.size}`),
    h('ul', {}, line(c.inside, T`превью в файле: ${c.inside}`), line(c.file, T`превью из второго файла: ${c.file}`), line(c.web, T`превью по адресу в интернете: ${c.web}`), line(c.lost, T`превью только внутри FVD, в файл не попали: ${c.lost}`)),
    c.web ? h('label', { className: 'c' }, web, T('Скачать превью из интернета. Chrome спросит доступ к сайтам, где они лежат; после переноса он снимается')) : null,
    h('p', { className: 'note' }, c.lost ? [T('Недостающие можно заменить логотипами сразу после переноса или '), out(HOME + '/blob/main/docs/' + (RU ? 'fvd.ru.md' : 'fvd.md'), T('перенести все превью')), '. '] : null, T('Не удаляй FVD, пока не проверишь результат.')),
    h('div', { className: 'row' }, h('button', { className: 'btn main', disabled: moving.busy, onclick: guard(async () => {
      moving.busy = true; drawSettings();
      try {
        const r = await fvd.run(data, { pics, web: !!c.web && web.checked, say: (i, n) => toast(T`Переношу превью: ${i} из ${n}`) });
        moving = null; if (!st.tiles(cur).length && r.first) { cur = r.first; draw(); }
        const text = T`Готово. Новых плиток: ${r.added}, картинок: ${r.pics}, без картинки: ${r.lost}`;
        r.lost ? toast(text, T('Найти логотипы'), fillAll) : toast(text);
      } finally { if (moving) moving.busy = false; drawSettings(); }
    }) }, T('Перенести')), h('button', { className: 'btn', disabled: moving.busy, onclick: () => { moving = null; drawSettings(); } }, T('Отмена'))));
}
const importFiles = async files => importTexts(await Promise.all(files.map(f => f.text())));
async function importTexts(texts) {
  let pics = null, rest = [], data = null;
  for (const text of texts) {
    let j = null; try { j = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { /* не JSON */ }
    if (fvd.isFvd(j)) data = fvd.parse(j); else if (fvd.isPictures(j)) pics = { ...pics, ...j }; else rest.push(text);
  }
  if (data || (pics && moving)) {
    moving = { data: data ?? moving.data, pics: { ...(data ? null : moving.pics), ...pics } };
    if (!moving.data.tiles.length) { moving = null; throw new Error(T('в файле FVD нет плиток')); }
    drawSettings(); $('fvd')?.scrollIntoView({ block: 'nearest' });
  } else if (pics) throw new Error(T('это файл с превью. Выбери его вместе с файлом экспорта FVD'));
  for (const text of rest) await importText(text);
}
// FVD отдаёт экспорт текстом в окне: его можно вставить прямо в Plitki, без файла
addEventListener('paste', guard(async e => {
  const text = e.clipboardData?.getData('text/plain') ?? '';
  if (e.target.closest?.('input, textarea, dialog') || !/^\s*\{/.test(text) || !text.includes('"dials"')) return;
  e.preventDefault(); panel.hidden = false; await importTexts([text]);
}));
async function importText(text) {
  toast(T('Загружаю…')); let n = 0;
  if (/^\s*</.test(text)) {
    const doc = new DOMParser().parseFromString(text, 'text/html'), made = new Map(), have = new Set(st.tiles().map(t => t.url));
    let o = st.groups().at(-1).o;
    for (const a of doc.querySelectorAll('a[href]')) {
      const url = st.fixUrl(a.getAttribute('href')); if (!url || have.has(url)) continue; have.add(url);
      const title = a.closest('dl')?.parentElement?.querySelector(':scope > h3')?.textContent.trim() || T('Закладки');
      if (!made.has(title)) { const id = st.groups().find(g => g.name === title)?.id ?? st.uid(); if (!st.S.groups[id]) st.set('groups', id, { name: title.slice(0, 80), o: ++o }); made.set(title, id); }
      const g = made.get(title); st.set('tiles', st.uid(), { url, name: a.textContent.trim() || hostOf(url), g, o: st.lastOrder(g), img: '', fit: 'contain', pad: 14, back: '#ffffff' }); n++;
    }
  } else {
    let j; try { j = JSON.parse(text); } catch { /* ниже */ }
    if (j?.app !== 'plitki') throw new Error(T('этот файл Plitki не понимает'));
    const c = st.clean(j);
    for (const [name, d] of Object.entries(j.images ?? {})) if (st.IMG_NAME.test(name) && String(d).startsWith('data:image/')) await st.saveImage(await (await fetch(d)).blob());
    for (const p of ['groups', 'tiles', 'settings']) for (const [id, v] of Object.entries(c[p])) { if (v.del) continue; const { u, ...rest } = v; st.set(p, id, rest); if (p === 'tiles') n++; }
  }
  await st.commit(); toast(T`Загружено плиток: ${n}`);
}

// ---------- запуск ----------
sync.onStatus((s, why) => { const p = $('syncpill'); p.hidden = !(s.code === 'need' || s.code === 'error'); p.textContent = s.code === 'need' ? T('Подключить папку') : T('Синхронизация не идёт'); p.title = s.text; drawSettings(); if (why === 'images') { draw(); applyBg(); } });
$('syncpill').onclick = guard(async () => { if (sync.status.code === 'need') await sync.reconnect(); else { panel.hidden = false; drawSettings(); sync.sync(); } });
st.onChange(why => { draw(); applyBg(); drawSettings(); if (why === 'local') sync.syncSoon(); });
await st.load(); await draw(); await applyBg(true);
sync.init(); tidy();
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync.sync(); });
setInterval(() => { if (!document.hidden) sync.sync(); }, 60000);
