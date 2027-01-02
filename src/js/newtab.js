import * as db from './db.js';
import { T } from './i18n.js';
import * as st from './state.js';
import * as sync from './sync.js';
import { applyBg, nextBg, currentBg, usesWeb, usesFolder, refillWeb, onBg, onCredit, folderCount, webState } from './bg.js';
import { TOPICS, topics, sources, WH, getKey, unsplashHome } from './web.js';
import * as keys from './keys.js';
import { mountEditor } from './editor.js';
import { findLogos, hostOf, AUTO } from './logos.js';
import { shrink, pickBacking } from './image.js';
import { h, letterFace } from './ui.js';
import { tidy, askIcons, mayLook, SHOTS, GICONS } from './shot.js';
import { lang, setLang, RU } from './i18n.js';
import * as fvd from './fvd.js';
import * as wd from './widgets.js';
import * as up from './updates.js';
import { mountReport } from './report.js';

const $ = id => document.getElementById(id);
const grid = $('grid'), nav = $('groups'), menu = $('menu'), panel = $('settings');
let cur = localStorage.group;
const HOME = up.REPO;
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
  const list = st.bar().filter(x => x.kind ? !x.off : st.cfg('quick')), my = ++qturn, [pics] = await Promise.all([Promise.all(list.map(t => t.kind ? '' : st.imageUrl(t.img))), wd.prepare()]);
  if (my !== qturn) return;
  $('quick').hidden = !list.length; $('quick').dataset.align = st.cfg('quickAlign');
  $('quick').replaceChildren(...list.map((t, i) => {
    if (t.kind) return widget(t);
    const a = h('a', { className: 'q', href: t.url, title: t.name + '\n' + t.url, ariaLabel: t.name, draggable: true, rel: 'noopener', onclick: e => go(e, t.url), oncontextmenu: e => { if (e.shiftKey) return; e.preventDefault(); tileMenu(t, e); } }, faceOf(t, pics[i]), st.cfg('quickTitles') ? h('span', { className: 'qname' }, t.name) : null);
    if (st.cfg('open') === 'new') a.target = '_blank';
    a.dataset.q = t.id; return a;
  }));
}
function widget(w) {
  const e = h('div', { className: 'q w', tabIndex: 0, role: 'button', draggable: true, title: wd.label(w), ariaLabel: wd.label(w), onclick: () => openCard(w.id), onkeydown: x => { if (x.key === 'Enter' || x.key === ' ') { x.preventDefault(); openCard(w.id); } },
    oncontextmenu: x => { if (x.shiftKey) return; x.preventDefault(); openMenu([[T('Изменить'), () => editWidget(w.id)], [T('Обновить сейчас'), guard(() => wd.update(w.id, true))], [T('Скрыть'), () => { st.set('widgets', w.id, { off: 1 }); return st.commit(); }], [T('Удалить'), () => dropWidget(w), 1]], x); } }, wd.face(w), st.cfg('quickTitles') ? h('span', { className: 'qname' }, wd.caption(w)) : null);
  e.dataset.q = w.id; return e;
}
const card = $('card'); let carded = null;
function openCard(id) {
  const w = st.widgets().find(x => x.id === id), at = document.querySelector(`.q[data-q="${id}"]`); if (!w || !at) { card.hidden = true; return; }
  card.replaceChildren(h('div', {}, wd.card(w, () => { card.hidden = true; editWidget(id); }))); card.ariaLabel = wd.label(w); card.hidden = false; carded = id;
  const r = at.getBoundingClientRect(); card.style.left = Math.max(8, Math.min(r.left, innerWidth - card.offsetWidth - 8)) + 'px'; card.style.top = r.bottom + 8 + 'px';
}
const dropWidget = w => drop('widgets', [w.id], wd.name(w));
function editWidget(id, kind) {
  const d = $('ask'); wd.mount(d, kind, { id, done: async x => { d.close(); if (x) { await wd.update(x); wd.tidyUp(); } } }); d.showModal();
}
wd.onData(id => { drawQuick().then(() => { if (!card.hidden && carded === id) openCard(id); }); });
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
const CROSS = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12" aria-hidden="true"><path d="m1 1 10 10M11 1 1 11"/></svg>', 'image/svg+xml').documentElement, cross = () => document.importNode(CROSS, true);
function tile(t, src) {
  const face = faceOf(t, src);
  const a = h('a', { href: t.url, title: t.name + '\n' + t.url, draggable: true, rel: 'noopener', onclick: e => go(e, t.url) }, face, st.cfg('titles') ? h('span', { className: 'name' }, st.cfg('caption') === 'url' ? shortUrl(t.url) : t.name) : null);
  if (st.cfg('open') === 'new') a.target = '_blank';
  if (!st.cfg('titles')) a.ariaLabel = t.name;
  const d = h('div', { className: 'tile', oncontextmenu: e => { if (e.shiftKey) return; e.preventDefault(); tileMenu(t, e); } }, a, h('button', { className: 'more', title: T('Действия'), ariaLabel: T('Действия: ') + t.name, onclick: e => tileMenu(t, e) }, '⋯'),
    h('button', { className: 'del', title: T('Удалить плитку'), ariaLabel: T`Удалить: ${t.name}`, onclick: () => dropTile(t) }, cross()));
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
addEventListener('pointerdown', e => { if (!card.contains(e.target) && !e.target.closest('.w')) card.hidden = true; if (!menu.contains(e.target)) menu.hidden = true; if (!panel.hidden && !panel.contains(e.target) && !e.target.closest('dialog,#gear,#toast,#undo')) panel.hidden = true; });
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!menu.hidden) menu.hidden = true; else if (!card.hidden) card.hidden = true; else if (!document.querySelector('dialog[open]')) panel.hidden = true; }
  if (!menu.hidden && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); const l = [...menu.children]; l[(l.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus(); }
});
const tileMenu = (t, e) => openMenu([
  [T('Открыть в новой вкладке'), () => chrome.tabs.create({ url: t.url })],
  [T('Изменить'), () => edit(t.id)],
  [st.S.tiles[t.id].q ? T('Убрать из быстрого доступа') : T('В быстрый доступ'), () => { st.setQuick(t.id, !st.S.tiles[t.id].q); return st.commit(); }],
  [T('Удалить'), () => dropTile(t), 1]], e);
const dropTile = t => drop('tiles', [t.id], t.name || hostOf(t.url));
const groupMenu = (g, e) => openMenu([
  [T('Переименовать'), () => renameGroup(g)],
  ...(st.groups().length > 1 ? [[T('Удалить группу'), () => delGroup(g), 1]] : [])], e);
function toast(text, label, fn) {
  $('toast').replaceChildren(text, ...(label ? [h('button', { className: 'btn', onclick: () => { $('toast').hidden = true; fn(); } }, label)] : []));
  $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').hidden = true, 8000);
}
// Удаление сразу, без вопросов: ещё 10 минут рядом с настройками есть кнопка «Вернуть», и в других вкладках тоже
const KEEP = 6e5, trash = async () => (await db.get('kv', 'undo') ?? []).filter(x => Date.now() - x.at < KEEP);
async function drop(part, ids, name, also = []) {
  const keep = [...ids.map(i => [part, i]), ...also.map(i => ['tiles', i])].map(([p, i]) => [p, i, { ...st.S[p][i] }]);
  await db.put('kv', 'undo', [...await trash(), { at: Date.now(), name, keep }].slice(-10));
  keep.forEach(([p, i]) => st.set(p, i, null)); await st.commit(); await drawUndo();
}
async function drawUndo() {
  const list = await trash(), last = list.at(-1), b = $('undo'); clearTimeout(drawUndo.t);
  if (!last) { b.hidden = true; return (await db.get('kv', 'undo')) && db.del('kv', 'undo'); }
  b.title = b.ariaLabel = T`Вернуть «${last.name}»`; fitUndo();
  drawUndo.t = setTimeout(drawUndo, last.at + KEEP - Date.now() + 100);
}
// Кнопка не должна сдвигать плитки: не влезла в строку групп — встаёт над настройками, а если там занято, под ними
function fitUndo() {
  const b = $('undo'); b.hidden = true; b.className = 'pill'; const tall = nav.offsetHeight; b.hidden = false;
  if (nav.offsetHeight <= tall) return; b.classList.add('up');
  if ($('quick').hidden || [...$('quick').children].some(q => q.getBoundingClientRect().right > b.getBoundingClientRect().left - 8)) b.className = 'pill down';
}
addEventListener('resize', () => { if (!$('undo').hidden) fitUndo(); });
async function restore() {
  const list = await trash(), x = list.pop(); if (!x) return drawUndo();
  await db.put('kv', 'undo', list); x.keep.forEach(([p, i, { u, ...rest }]) => st.set(p, i, rest));
  const [p, i, v] = x.keep[0]; if (p === 'groups') cur = i; else if (p === 'tiles' && st.groups().some(g => g.id === v.g)) cur = v.g;
  await st.commit(); await drawUndo();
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
const delGroup = g => { const t = st.tiles(g.id); drop('groups', [g.id], g.name, t.map(x => x.id)); };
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
const quickBetween = (id, target, after) => between(st.bar().filter(x => x.id !== id).map(x => ({ id: x.id, o: x.qo })), target, after);
const between = (list, id, after) => { const l = list, i = l.findIndex(x => x.id === id), a = after ? l[i] : l[i - 1], b = after ? l[i + 1] : l[i]; return a && b ? (a.o + b.o) / 2 : a ? a.o + 1 : b.o - 1; };
document.addEventListener('drop', async e => {
  if (!drag) return;
  if (!drag.group && e.target.closest('#quick')) {
    e.preventDefault(); const id = drag.quick ?? drag.tile, k = e.target.closest('.q');
    const qo = k && k.dataset.q !== id ? quickBetween(id, k.dataset.q, k.classList.contains('after')) : null;
    if (drag.tile && !st.cfg('quick')) st.set('settings', 'quick', { v: true });
    if (qo !== null) st.S.widgets[id] ? st.set('widgets', id, { qo }) : st.set('tiles', id, { q: 1, qo });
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
// Одна строка — одна настройка: подпись слева, выбор справа. Пояснение раскрывается по «?».
const open = new Set();
const help = (id, text) => { const on = open.has(id), b = h('button', { type: 'button', className: 'q-help', ariaLabel: T('Пояснение'), onclick: e => { e.preventDefault(); on ? open.delete(id) : open.add(id); drawSettings(); } }, '?'); b.setAttribute('aria-expanded', on); b.dataset.f = 'help-' + id; return [b, on ? h('p', { className: 'note' }, text) : null]; };
const line = (label, ctl, hint) => { const [b, text] = hint ? help(label, hint) : []; return [h('div', { className: 'line' }, h('span', { className: 'lab' }, label, b ?? null), ctl), text ?? null]; };
const key = (e, k) => { e.dataset.f = k; return e; };
const pick = (k, label, opts, { hint, on } = {}) => line(label, key(h('select', { ariaLabel: label, onchange: async e => { await st.setCfg(k, e.target.value); on?.(); } }, opts.map(([v, n]) => h('option', { value: v, selected: v === st.cfg(k) }, n))), k), hint);
const seg = (k, label, opts) => line(label, h('div', { className: 'seg', role: 'group', ariaLabel: label }, opts.map(([v, n]) => { const b = key(h('button', { type: 'button', onclick: () => st.setCfg(k, v) }, n), k + v); b.setAttribute('aria-pressed', v === st.cfg(k)); return b; })));
const LIVE = { size: '--tile', quickSize: '--quick', fontSize: '--fs', bgDim: '--dim' };
const range = (k, label, min, max) => {
  const unit = k === 'bgDim' ? '%' : 'px', out = h('output', {}, `${st.cfg(k)} ${unit}`);
  return line(label, h('div', { className: 'slide' }, key(h('input', { type: 'range', ariaLabel: label, min, max, value: st.cfg(k), onchange: e => st.setCfg(k, +e.target.value), oninput: e => { const v = +e.target.value; out.textContent = `${v} ${unit}`; document.documentElement.style.setProperty(LIVE[k], k === 'bgDim' ? v / 100 : v + 'px'); } }), k), out));
};
const check = (k, label, hint) => line(label, key(h('input', { type: 'checkbox', className: 'switch', role: 'switch', ariaLabel: label, checked: st.cfg(k), onchange: e => st.setCfg(k, e.target.checked) }), k), hint);
const btn = (n, fn, cls = '') => key(h('button', { type: 'button', className: 'btn ' + cls, onclick: fn }, n), n);
const choose = (accept, fn, many = false) => { const f = $('file'); f.value = ''; f.accept = accept; f.multiple = many; f.onchange = () => f.files[0] && fn(many ? [...f.files] : f.files[0]); f.click(); };
const guard = fn => async (...a) => { try { await fn(...a); } catch (e) { if (e.name !== 'AbortError') toast(T('Не получилось: ') + e.message); } };
const sub = (title, ...rest) => h('section', {}, title ? h('h3', {}, title) : null, ...rest);
const EVERY = () => [['tab', T('Каждую новую вкладку')], ['hour', T('Раз в час')], ['day', T('Раз в день')], ['off', T('Только вручную')]];

const PART = {
  tiles: () => [range('size', T('Размер'), 110, 340), check('titles', T('Подписи')), st.cfg('titles') ? [seg('caption', T('Что в подписи'), [['name', T('Название')], ['url', T('Адрес')]]), range('fontSize', T('Размер подписи'), 11, 20)] : null,
    pick('open', T('Открывать сайт'), [['cur', T('В этой вкладке')], ['new', T('В новой вкладке')], ['bg', T('В новой, в фоне')]])],
  quick: () => [check('quick', T('Показывать ряд'), st.quick().length ? T`Плиток в ряду: ${st.quick().length}. Порядок меняется перетаскиванием.` : T('Пока пусто. Добавить плитку: правой кнопкой по ней → «В быстрый доступ», или галочкой в окне плитки.')),
    st.cfg('quick') ? [range('quickSize', T('Размер'), 36, 160), check('quickTitles', T('Подписи')), seg('quickAlign', T('Расположение'), [['left', T('Слева')], ['center', T('По центру')]])] : null],
  info: () => [st.widgets().map(w => line(wd.name(w), h('span', { className: 'val acts' }, key(h('button', { type: 'button', className: 'btn x', title: T('Изменить'), ariaLabel: T`Изменить: ${wd.name(w)}`, onclick: () => editWidget(w.id) }, '✎'), 'edit-' + w.id),
    key(h('button', { type: 'button', className: 'btn x', title: T('Удалить'), ariaLabel: T`Удалить: ${wd.name(w)}`, onclick: () => dropWidget(w) }, '✕'), 'del-' + w.id),
    key(h('input', { type: 'checkbox', className: 'switch', role: 'switch', ariaLabel: wd.name(w), checked: !w.off, onchange: async e => { st.set('widgets', w.id, { off: e.target.checked ? 0 : 1 }); await st.commit(); wd.update(w.id); } }), 'on-' + w.id)))),
    h('div', { className: 'row' }, h('span', { className: 'lab' }, T('Добавить:')), wd.kinds.map(([k, n]) => key(h('button', { type: 'button', className: 'btn', onclick: () => editWidget(null, k) }, n), 'add-' + k))), h('p', { className: 'note' }, T('Стоят в верхнем ряду, двигаются перетаскиванием. Каждого вида может быть несколько.'))],
  theme: () => seg('theme', T('Тема'), [['dark', T('Тёмная')], ['light', T('Светлая')]]),
  bg: () => {
    const m = st.cfg('bgMode'), name = sync.folderName(), s = sync.status;
    return [pick('bgMode', T('Что показывать'), [['color', T('Цвет')], ['image', T('Одна картинка')], ['folder', T('Моя папка')], ['web', T('Из интернета')], ['mix', T('Интернет и папка')]]),
      m === 'color' ? line(T('Цвет'), h('input', { type: 'color', ariaLabel: T('Цвет'), value: st.cfg('bgColor'), onchange: e => st.setCfg('bgColor', e.target.value) })) : null,
      m === 'image' ? line(T('Картинка'), btn(T('Выбрать'), () => choose('image/*', guard(async f => { const n = await st.saveImage(await shrink(f, 2560)); await st.setCfg('bgImage', n); })))) : null,
      usesFolder() || usesWeb() ? pick('bgRotate', T('Менять'), EVERY()) : null,
      usesFolder() ? check('bgRandom', T('В случайном порядке'), m === 'mix' ? T('Если выключить: по очереди картинка с сайта и картинка из папки. Файлы из папки идут по имени.') : T('Если выключить, файлы идут по имени.')) : null,
      usesWeb() ? webSettings() : null,
      usesFolder() ? [line(T('Папка с картинками'), h('span', { className: 'val' }, !name ? T('не выбрана') : folderCount === null ? (s.code === 'need' ? T('нужен доступ') : T('проверяю…')) : folderCount ? T`картинок: ${folderCount}` : T('пока пуста')), T('Это папка backgrounds внутри папки синхронизации. Новые картинки подхватятся сами в течение минуты. Лучше всего 2560×1440, jpg, png или webp.')),
        !name ? h('div', { className: 'row' }, btn(T('Выбрать папку'), guard(sync.pick), 'main')) : null] : null,
      m !== 'color' ? [pick('bgFit', T('Размещение'), [['cover', T('Заполнить')], ['contain', T('Целиком')], ['tile', T('Замостить')]]), range('bgDim', T('Затемнение'), 0, 80)] : null,
      usesFolder() || usesWeb() ? h('p', { className: 'note', id: 'origin' }, T('Сейчас на экране: '), ...(origin ? originLine(origin) : [T('прежняя картинка, новая ещё не загрузилась')])) : null];
  },
  button: () => [pick('button', T('По нажатию'), [['tiles', T('Открыть плитки')], ['add', T('Добавить сайт')]]), h('p', { className: 'note' }, T('Оба действия есть по правой кнопке на значке.'))],
  logos: () => [check('autoLogo', T('Искать логотип сразу'), GICONS ? T('При поиске логотипа имя сайта и название плитки уходят в Google (значки), Wikidata и jsDelivr. Больше ничего не отправляется.') : T('При поиске логотипа имя сайта и название плитки уходят в Wikidata и jsDelivr. Больше ничего не отправляется.')),
    check('autoShot', T('Нет логотипа: снимок сайта'), SHOTS ? T('Для снимка сайт на несколько секунд открывается в отдельном окне. Chrome один раз спросит доступ ко всем сайтам; расширение берёт его только на время снимка и сразу возвращает.') : T`Снимок делается, когда добавляешь открытый сайт: ${st.howToAdd()}.`),
    h('div', { className: 'row' }, btn(filling ? T('Остановить') : T('Подобрать всем без картинки'), fillAll))],
  sync: () => {
    const s = sync.status, name = sync.folderName();
    return [line(T('Папка'), h('span', { className: 'val' }, name || T('не выбрана')), T('Выбери папку внутри Google Диска или Nextcloud на этом компьютере. На другом компьютере укажи ту же папку.')),
      name ? h('div', { className: 'state ' + s.code }, s.text) : null,
      h('div', { className: 'row' }, s.code === 'need' ? btn(T('Дать доступ'), guard(sync.reconnect), 'main') : null, name && s.code !== 'need' ? btn(T('Синхронизировать'), () => sync.sync()) : null,
        btn(name ? T('Другая папка') : T('Выбрать папку'), guard(sync.pick), name ? '' : 'main'), name ? btn(T('Отключить'), sync.forget) : null)];
  },
  copy: () => [h('p', { className: 'note' }, T('Загрузка добавляет плитки, ничего не удаляя. Подходят копия Plitki, закладки браузера (HTML) и экспорт Speed Dial [FVD], его текст можно вставить прямо сюда: Ctrl+V.')),
    h('div', { className: 'row' }, btn(T('Сохранить в файл'), guard(exportAll)), btn(T('Загрузить из файла'), () => choose('.json,.html,.htm,.txt', guard(importFiles), true))), fvdBlock()],
  about: () => [line('Язык / Language', key(h('select', { ariaLabel: 'Язык / Language', onchange: e => setLang(e.target.value) }, [['auto', T('Как в браузере')], ['ru', 'Русский'], ['en', 'English']].map(([v, n]) => h('option', { value: v, selected: v === lang }, n))), 'lang')),
    line(T('Нашёл ошибку или есть идея'), btn(T('Сообщить'), () => { mountReport($('ask'), () => $('ask').close(), toast); $('ask').showModal(); $('ask').querySelector('textarea').focus(); })),
    line(T`Версия ${up.NOW}`, h('span', { className: 'val' }, fresh ? [fresh.file || !up.STORE ? T`вышла ${fresh.v}` : T`готова ${fresh.v}`, updateBtn('')] : out(up.notes(up.NOW), T('Что нового')))),
    up.STORE ? null : check('askVersion', T('Узнавать о новых версиях'), T('Раз в день расширение спрашивает у GitHub номер последней версии. О тебе ничего не отправляется, но GitHub видит IP-адрес, как при любом заходе на сайт.')),
    h('p', { className: 'note' }, `Plitki ${up.NOW} · `, out(HOME, T('исходный код')), ' · ', out(HOME + '/blob/main/PRIVACY.md', T('конфиденциальность')), ' · ', out(HOME + '/blob/main/LICENSE', 'GPL-3.0'))],
};
const TABS = { view: [T('Вид'), () => [sub(null, PART.theme()), sub(T('Плитки'), PART.tiles()), sub(T('Быстрый доступ'), PART.quick()), sub(T('Информационные плитки'), PART.info())]], bg: [T('Фон'), () => sub(null, PART.bg())],
  data: [T('Данные'), () => [sub(T('Синхронизация'), PART.sync()), sub(T('Копия и перенос'), PART.copy())]], more: [T('Ещё'), () => [sub(T('Значок Plitki на панели браузера'), PART.button()), sub(T('Логотипы'), PART.logos()), sub(T('О расширении'), PART.about())]] };
let tab = 'view';

function drawSettings() {
  if (panel.hidden) return;
  const top = panel.scrollTop, was = panel.contains(document.activeElement) ? document.activeElement.dataset.f : null, s = sync.status;
  const close = h('button', { className: 'ico', ariaLabel: T('Закрыть настройки'), onclick: () => panel.hidden = true }, '✕');
  const names = Object.keys(TABS), go = (t, focus) => { tab = t; panel.scrollTop = 0; drawSettings(); if (focus) panel.querySelector('[role=tab][aria-selected=true]').focus(); };
  const tabs = h('div', { className: 'tabs', role: 'tablist', onkeydown: e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); go(names[(names.indexOf(tab) + d + names.length) % names.length], true); } } },
    names.map(k => { const b = key(h('button', { type: 'button', role: 'tab', tabIndex: k === tab ? 0 : -1, onclick: () => go(k, true) }, TABS[k][0]), 'tab-' + k); b.setAttribute('aria-selected', k === tab); return b; }));
  panel.replaceChildren(h('div', { className: 'top' }, h('div', { className: 'head' }, h('h2', {}, T('Настройки')), close), tabs),
    tab !== 'data' && (s.code === 'need' || s.code === 'error') ? h('div', { className: 'alert' }, h('span', {}, s.text), s.code === 'need' ? btn(T('Дать доступ'), guard(sync.reconnect)) : null) : '', h('div', { role: 'tabpanel' }, TABS[tab][1]()));
  panel.scrollTop = top; if (was) panel.querySelector(`[data-f="${CSS.escape(was)}"]`)?.focus({ preventScroll: true });
}
// Окно настроек стоит по центру; чтобы увидеть плитки под ним, его двигают за заголовок
panel.addEventListener('pointerdown', e => {
  if (e.button || !e.target.closest('.head') || e.target.closest('button')) return;
  const r = panel.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, lim = (v, max) => Math.max(0, Math.min(v, max)); e.preventDefault(); panel.setPointerCapture(e.pointerId);
  panel.onpointermove = m => { panel.style.left = lim(m.clientX - dx, innerWidth - r.width) + 'px'; panel.style.top = lim(m.clientY - dy, innerHeight - 60) + 'px'; panel.style.transform = 'none'; };
  panel.onpointerup = panel.onpointercancel = () => { panel.onpointermove = null; };
});
addEventListener('resize', () => { panel.style.left = panel.style.top = panel.style.transform = ''; });
// Доступ к Wallhaven спрашиваем только здесь, по нажатию кнопки.
let lack = [], hasKey = false;
const recheck = async () => { ({ lack } = await sources()); hasKey = !!await getKey(); drawSettings(); };
const askWeb = guard(async () => { if (await chrome.permissions.request(WH)) refillWeb(true); await recheck(); });
const keyed = async say => { await recheck(); toast(say); refillWeb(true); };
function webSettings() {
  const on = topics(), known = TOPICS.map(t => t[1]);
  const save = list => st.setCfg('webTopics', [...new Set(list)].join(','));
  const src = st.cfg('webSource'), text = { need: src === 'unsplash' ? T('Нужен ключ Unsplash.') : src === 'both' ? T('Нужно разрешение для Wallhaven или ключ Unsplash.') : T('Нужно разрешение на сайт wallhaven.cc.'), busy: T('Подбираю картинки…'), empty: T('По этим темам подходящих картинок не нашлось. Добавь тему или сними «Только тёмные».') };
  const err = webState.startsWith('error:'), say = err ? T('Не получилось: ') + webState.slice(6) : text[webState];
  return [pick('webSource', T('Откуда'), [['wallhaven', 'Wallhaven'], ['unsplash', 'Unsplash'], ['both', T('Wallhaven и Unsplash')]], { on: recheck }),
    src === 'wallhaven' ? null : [line(T('Ключ Unsplash'), hasKey ? h('span', { className: 'val' }, T('сохранён'), btn(T('Убрать'), async () => { await keys.drop('unsplash'); await recheck(); })) : btn(T('Получить ключ'), () => keys.how('unsplash', keyed)), T('Хранится только в этом браузере, в папку не попадает.')),
      hasKey ? null : keys.field('unsplash', keyed)],
    say ? h('div', { className: 'state ' + (err ? 'error' : webState) }, say) : null,
    lack.includes('wallhaven') ? h('div', { className: 'row' }, btn(T('Разрешить wallhaven.cc'), askWeb, 'main')) : null,
    check('webDark', T('Только тёмные')),
    h('div', { className: 'f' }, h('span', {}, T('Темы, можно несколько')), h('div', { className: 'row chips' }, TOPICS.map(([n, q]) => { const b = key(h('button', { type: 'button', className: 'chip', onclick: () => save(on.includes(q) ? on.filter(x => x !== q) : [...on, q]) }, n), 'chip-' + q); b.setAttribute('aria-pressed', on.includes(q)); return b; })),
      h('input', { type: 'text', ariaLabel: T('Свои темы, по-английски, через запятую'), value: on.filter(x => !known.includes(x)).join(', '), placeholder: T('Свои, по-английски: lighthouse, aurora'), onchange: e => save([...on.filter(x => known.includes(x)), ...e.target.value.split(',').map(x => x.trim().slice(0, 60)).filter(Boolean)]) }))];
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
  const images = {};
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
    tab = 'data'; drawSettings(); $('fvd')?.scrollIntoView({ block: 'nearest' });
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
    for (const p of ['groups', 'tiles', 'settings', 'widgets']) for (const [id, v] of Object.entries(c[p])) { if (v.del) continue; const { u, ...rest } = v; st.set(p, id, rest); if (p === 'tiles') n++; }
  }
  await st.commit(); toast(T`Загружено плиток: ${n}`);
}

// ---------- новая версия ----------
let fresh = null;
const updateBtn = cls => up.STORE ? btn(T('Обновить'), guard(up.install), cls) : h('a', { className: 'btn ' + cls, href: fresh.file ?? up.notes(fresh.v), target: '_blank', rel: 'noopener' }, T('Скачать'));
new ResizeObserver(() => document.body.style.setProperty('--head', document.querySelector('header').offsetHeight + 'px')).observe(document.querySelector('header'));
async function news() {
  asks = st.cfg('askVersion');
  if (asks) await up.look().catch(() => {});
  fresh = await up.found(); if (!up.STORE && !asks) fresh = null;
  const box = $('news'), show = fresh && !await up.postponed(fresh.v); $('gear').classList.toggle('dot', !!fresh); $('gear').title = fresh ? T`Настройки. Есть новая версия ${fresh.v}` : T('Настройки'); box.hidden = !show; drawSettings(); if (!show) return;
  if (box.dataset.v === fresh.v) return; box.dataset.v = fresh.v;
  box.replaceChildren(h('b', {}, T`Новая версия ${fresh.v}`), h('p', { className: 'note' }, up.STORE ? T('Плитки и настройки останутся на месте.') : T('Скачай архив, распакуй поверх старой папки и перезапусти Chrome.')),
    h('div', { className: 'row' }, h('a', { className: 'btn', href: up.notes(fresh.v), target: '_blank', rel: 'noopener' }, T('Что нового')), btn(T('Позже'), async () => { await up.later(fresh.v); box.hidden = true; }), updateBtn('main')));
}
let asks = true;
st.onChange(() => { if (st.cfg('askVersion') !== asks) { asks = st.cfg('askVersion'); news(); } });
chrome.runtime.onUpdateAvailable.addListener(async d => { await up.ready(d.version); news(); });

// ---------- запуск ----------
sync.onStatus((s, why) => { const p = $('syncpill'); p.hidden = !(s.code === 'need' || s.code === 'error'); p.textContent = s.code === 'need' ? T('Подключить папку') : T('Синхронизация не идёт'); p.title = s.text; drawSettings(); if (why === 'images') { draw(); applyBg(); } });
$('syncpill').onclick = guard(async () => { if (sync.status.code === 'need') await sync.reconnect(); else { tab = 'data'; panel.hidden = false; drawSettings(); sync.sync(); } });
// Значок на панели: окошко назначено, только если выбрано «Добавить сайт» (см. sw.js)
const toolbar = () => chrome.action.setPopup({ popup: st.cfg('button') === 'add' ? 'popup.html' : '' });
st.onChange(why => { toolbar(); draw(); if (why !== 'local') wd.update(); applyBg(); drawSettings(); drawUndo(); if (why === 'local') sync.syncSoon(); });
await st.load(); toolbar(); for (const [id, title] of [['tiles', T('Открыть плитки')], ['add', T('Добавить этот сайт')]]) chrome.contextMenus.update(id, { title }).catch(() => {}); await draw(); await applyBg(true);
$('undo').onclick = guard(restore); drawUndo(); sync.init(); tidy(); wd.update().then(wd.tidyUp); news();
document.addEventListener('visibilitychange', () => { if (!document.hidden) { sync.sync(); wd.update(); news(); } });
setInterval(() => { if (!document.hidden) { sync.sync(); wd.update(); } }, 60000);
