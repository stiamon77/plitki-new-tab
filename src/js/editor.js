// Форма плитки: общая для новой вкладки и для кнопки на панели браузера.
import { T } from './i18n.js';
import { S, groups, tiles, set, setQuick, commit, uid, fixUrl, saveImage, imageUrl, lastOrder, firstOrder, cfg, howToAdd } from './state.js';
import { findLogos, findOnSite, askSite, fromUrl, hostOf, isIp, AUTO } from './logos.js';
import { shrink, pickBacking } from './image.js';
import { shoot, askIcons, mayLook, noShot, SHOTS } from './shot.js';
import { letterFace, h } from './ui.js';

// opt: { id, url, name, group, extra(addCandidates), done(), popup }
export function mountEditor(root, opt = {}) {
  const old = opt.id ? S.tiles[opt.id] : null;
  const t = { url: old?.url ?? opt.url ?? '', name: old?.name ?? opt.name ?? '', g: old?.g ?? opt.group ?? groups()[0].id,
    img: old?.img ?? '', fit: old?.fit ?? 'contain', pad: old?.pad ?? 14, back: old?.back ?? '#ffffff' };
  let blob = null, blobUrl = '', chosenByHand = !!old?.img, found = [], run = 0, dead = false, searching = null, busy = false;

  const url = h('input', { type: 'text', value: t.url, placeholder: 'example.com', spellcheck: false, required: true });
  const name = h('input', { type: 'text', value: t.name, placeholder: T('Как подписать плитку') });
  // Группа: выбрать из списка или тут же назвать новую. Новая создаётся только вместе с плиткой.
  const NEW = '+new';
  const group = h('select', { ariaLabel: T('Группа'), onchange: () => { if (group.value === NEW) naming(true); else before = group.value; } }, groups().map(g => h('option', { value: g.id, selected: g.id === t.g }, g.name)), h('option', { value: NEW }, T('+ Новая группа…')));
  let before = group.value;
  const newName = h('input', { type: 'text', maxLength: 80, placeholder: T('Название группы'), ariaLabel: T('Название группы'), onkeydown: e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); naming(false); group.focus(); } }, onblur: () => { if (!newName.value.trim()) naming(false); } });
  const newGroup = h('span', { className: 'newg', hidden: true }, newName, h('button', { type: 'button', title: T('Вернуться к списку'), ariaLabel: T('Вернуться к списку'), onclick: () => { naming(false); group.focus(); } }, '✕'));
  // Куда в группе: выбор запоминается
  let place = cfg('place');
  const where = old ? null : h('span', { className: 'seg', role: 'group', ariaLabel: T('Место в группе') }, [['start', T('в начало')], ['end', T('в конец')]].map(([v, n]) => { const b = h('button', { type: 'button', onclick: e => { e.preventDefault(); place = v; for (const x of where.children) x.setAttribute('aria-pressed', x === b); } }, n); b.setAttribute('aria-pressed', v === place); return b; }));
  const naming = on => { group.hidden = on; newGroup.hidden = !on; if (on) newName.focus(); else { newName.value = ''; group.value = before; } };
  const groupId = () => {
    const n = newName.value.trim(); if (newGroup.hidden || !n) return before;
    const same = groups().find(g => g.name.toLowerCase() === n.toLowerCase()); if (same) return same.id;
    const id = uid(); set('groups', id, { name: n, o: (groups().at(-1)?.o ?? 0) + 1 }); return id;
  };
  const face = h('div', { className: 'face' });
  const list = h('div', { className: 'cands' });
  const note = h('p', { className: 'note' });
  const say = (s, bad) => { note.textContent = s; note.classList.toggle('err', !!bad); };

  async function draw() {
    const src = blob ? blobUrl : await imageUrl(t.img);
    face.replaceChildren(src ? h('img', { src, alt: '' }) : letterFace(name.value || hostOf(fixUrl(url.value)) || '?', face));
    face.classList.toggle('cover', t.fit === 'cover');
    if (src) { face.style.background = t.back; face.firstChild.style.padding = t.fit === 'cover' ? 0 : t.pad + '%'; }
    for (const b of swatches.querySelectorAll("button")) b.setAttribute('aria-pressed', b.value.toLowerCase() === t.back.toLowerCase());
    for (const b of list.children) b.setAttribute('aria-pressed', b.cand.blob === blob);
  }
  async function use(b, fit) {
    b = await shrink(b);
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blob = b; blobUrl = URL.createObjectURL(b);
    if (fit) t.fit = fit;
    t.back = await pickBacking(b); fitSel.value = t.fit; draw();
  }
  function show(all) {
    if (dead) return;
    list.replaceChildren(...all.map(c => {
      c.url ??= URL.createObjectURL(c.blob);
      const b = h('button', { type: 'button', className: 'cand', title: c.vec ? T('Вектор') : `${c.w}×${c.h}`, onclick: async () => { chosenByHand = true; await use(c.blob, c.fit ?? 'contain'); c.blob = blob; draw(); } },
        h('span', { className: 'pic' }, h('img', { src: c.url, alt: '' })), c.src);
      b.cand = c; b.setAttribute('aria-pressed', c.blob === blob);
      if (c.back) b.firstChild.style.background = c.back; else pickBacking(c.blob).then(x => { c.back = x; b.firstChild.style.background = x; });
      return b;
    }));
  }
  const addFound = more => { found = [...new Set([...more, ...found])].sort((a, b) => b.score - a.score); show(found); };
  const search = () => searching = lookup().finally(() => { searching = null; });
  const auto = () => { if (mayLook() || isIp(hostOf(fixUrl(url.value)))) search(); else if (localStorage.logoNet !== 'no') consent(); };
  function consent() {
    const answer = (v, text) => h('button', { type: 'button', className: 'btn', onclick: () => { localStorage.logoNet = v; say(''); if (v === 'yes') search(); } }, text);
    note.classList.remove('err');
    note.replaceChildren(T('Искать логотипы в каталогах Wikidata и jsDelivr? Туда уйдут адрес сайта без пути, например example.com, и название плитки.'), h('span', { className: 'row', style: 'margin-top:8px' }, answer('yes', T('Искать')), answer('no', T('Не искать'))));
  }
  const willShoot = () => SHOTS && !noShot(hostOf(fixUrl(url.value)) ?? '') && !old && !opt.popup && cfg('autoShot') && !blob && !chosenByHand;
  async function lookup() {
    const u = fixUrl(url.value); if (!u) return say(T('Сначала впиши адрес сайта'), true);
    const my = ++run; found = found.filter(c => c.keep); say(T('Ищу логотип…')); if (!isIp(hostOf(u))) await askIcons(!opt.popup); // из окошка на панели не спросить: диалог его закрывает
    const res = await findLogos(u, name.value, x => { if (my === run) addFound(x); });
    if (my !== run || dead) return;
    if (!chosenByHand && res[0]?.score >= AUTO) { await use(res[0].blob, 'contain'); res[0].blob = blob; draw(); }
    // снять такую страницу нельзя, поэтому берём хотя бы её значок
    const mark = noShot(hostOf(u)) && res.find(c => c.src === T('Значок сайта'));
    if (mark && !chosenByHand && !blob) { await use(mark.blob, 'contain'); mark.blob = blob; draw(); }
    say(res.length || opt.popup ? T('Нажми на вариант, чтобы выбрать') : T('В каталогах не нашлось. ') + (willShoot() ? T('Если картинку не выбрать, при добавлении сделаю снимок сайта сам') : T('Попробуй «Снимок сайта» или «На самом сайте»')));
  }
  async function site() {
    const u = fixUrl(url.value); if (!u) return say(T('Сначала впиши адрес сайта'), true);
    const o = await askSite(u).catch(() => null); if (!o) return say(T('Без разрешения заглянуть на сайт нельзя'));
    say(T('Смотрю на сайте…'));
    try { const r = await findOnSite(u, o, addFound); if (r[0] && !chosenByHand && !blob && !dead) { await use(r[0].blob, 'contain'); r[0].blob = blob; draw(); }
      say(r.length ? T`На сайте найдено: ${r.length}. Доступ к сайту снова закрыт` : T('На сайте логотип не нашёлся')); }
    catch { say(T`Сайт не ответил. Открой его и ${howToAdd()}`, true); }
  }
  // Сборка для магазина: снимок делает кнопка на панели, ей доступ ко всем сайтам не нужен.
  async function visit() {
    const u = fixUrl(url.value); if (!/^https?:/.test(u)) return say(T('Сначала впиши адрес сайта'), true);
    if (noShot(hostOf(u))) return say(T('Chrome не разрешает снимать страницы своего магазина') + T('. Выбери логотип или вставь картинку'), true);
    localStorage.group = groupId(); await commit(); dead = true; opt.done?.(null); chrome.tabs.create({ url: u });
  }
  // Снимок сайта: по кнопке или сам при добавлении, если картинки нет.
  async function snap(byHand) {
    const u = fixUrl(url.value); if (!u) { say(T('Сначала впиши адрес сайта'), true); return false; }
    if (!/^https?:/.test(u)) { say(T('Снимок можно сделать только для сайта'), true); return false; }
    if (noShot(hostOf(u))) { say(T('Chrome не разрешает снимать страницы своего магазина') + T('. Выбери логотип или вставь картинку'), true); return false; }
    busy = true; form.inert = true; say(T('Открываю сайт на несколько секунд и делаю снимок…'));
    try {
      const p = await shoot(u); if (!p) { say(T('Без разрешения Chrome снимок сделать нельзя'), true); return false; }
      if (byHand) chosenByHand = true;
      await use(p.blob, 'cover'); addFound([{ ...p, blob, src: T('Снимок'), score: 20, fit: 'cover', keep: 1 }]); draw(); say(T('Снимок готов')); return true;
    } catch (e) { console.warn('снимок', e); say(T('Снимок не вышел: ') + (e.known ? e.message : e.message || String(e)), true); return false; }
    finally { busy = false; form.inert = false; }
  }
  async function takeBlob(b) {
    try { chosenByHand = true; await use(b, 'contain'); say(T('Картинка вставлена')); } catch { say(T('Это не картинка или файл повреждён'), true); }
  }
  const pickFile = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: e => e.target.files[0] && takeBlob(e.target.files[0]) });
  const imgUrl = h('input', { type: 'text', placeholder: T('Адрес картинки или Ctrl+V'), ariaLabel: T('Адрес картинки'), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); byUrl(); } }, onchange: () => byUrl() });
  async function byUrl() {
    const u = fixUrl(imgUrl.value); if (!u) return; imgUrl.value = '';
    say(T('Загружаю…')); try { const c = await fromUrl(u); await takeBlob(c.blob); } catch (e) { say(e.message, true); }
  }
  const swatches = h('div', { className: 'row' }, ['#ffffff', '#1e2a36', '#000000', '#e9edf0'].map(c => {
    const b = h('button', { type: 'button', className: 'sw', value: c, title: T('Подложка ') + c, onclick: () => { t.back = c; draw(); } }); b.style.background = c; return b;
  }), h('input', { type: 'color', className: 'sw', value: t.back, title: T('Свой цвет подложки'), oninput: e => { t.back = e.target.value; draw(); } }));
  const fitSel = h('select', { onchange: e => { t.fit = e.target.value; draw(); } }, [['contain', T('Вписать целиком')], ['cover', T('Заполнить плитку')]].map(([v, n]) => h('option', { value: v, selected: v === t.fit }, n)));
  const pad = h('input', { type: 'range', min: 0, max: 34, value: t.pad, oninput: e => { t.pad = +e.target.value; draw(); } });

  async function save(e) {
    e.preventDefault(); if (busy) return;
    const u = fixUrl(url.value); if (!u) { say(T('Адрес не похож на сайт'), true); return url.focus(); }
    const twin = !opt.id && tiles().find(x => x.url === u);
    if (twin && !form.sure) { form.sure = true; return say(T`Такая плитка уже есть: «${twin.name || hostOf(u)}». Нажми ещё раз, чтобы добавить вторую`, true); }
    if (searching && !blob) await Promise.race([searching, new Promise(r => setTimeout(r, 3500))]);
    if (opt.popup && !blob && !chosenByHand && !old && cfg('autoShot')) { const p = found.find(c => c.src === T('Снимок')); if (p) await use(p.blob, 'cover'); }
    if (willShoot() && /^https?:/.test(u) && !form.tried) {
      form.tried = true;
      if (!await snap()) { note.textContent += T('. Нажми «Добавить» ещё раз, и плитка будет с буквой'); return; }
    }
    const id = opt.id ?? uid(), g = groupId();
    const patch = { url: u, name: name.value.trim() || hostOf(u), g, fit: t.fit, pad: t.pad, back: t.back, img: blob ? await saveImage(blob) : t.img };
    if (!old || old.g !== g) patch.o = !old && place === 'start' ? firstOrder(g) : lastOrder(g);
    if (!old && place !== cfg('place')) set('settings', 'place', { v: place });
    set('tiles', id, patch); if (inBar.checked !== !!old?.q) setQuick(id, inBar.checked);
    await commit(); dead = true; opt.done?.(id);
  }
  const inBar = h('input', { type: 'checkbox', checked: !!old?.q });
  const noImg = h('button', { type: 'button', className: 'btn', onclick: () => { blob = null; t.img = ''; chosenByHand = true; draw(); } }, T('Без картинки'));
  const form = h('form', { className: 'form', onsubmit: save },
    h('h2', {}, old ? T('Изменить плитку') : T('Добавить сайт')),
    h('div', { className: 'edit' },
      h('div', { className: 'form', style: 'padding:0;align-content:start' }, face,
        h('label', { className: 'f' }, T('Картинка'), fitSel), h('label', { className: 'f' }, T('Отступ'), pad),
        h('div', { className: 'f' }, swatches)),
      h('div', { className: 'form', style: 'padding:0;align-content:start' },
        h('label', { className: 'f' }, T('Адрес'), url),
        h('div', { className: 'two', style: 'padding:0' }, h('label', { className: 'f' }, T('Название'), name), h('label', { className: 'f' }, h('span', { className: 'cap' }, T('Группа'), where), group, newGroup)),
        h('div', { className: 'row' },
          h('button', { type: 'button', className: 'btn', onclick: () => mayLook() ? search() : consent() }, T('Найти логотип')),
          opt.popup ? null : h('button', { type: 'button', className: 'btn', onclick: site, title: T('Браузер спросит доступ к этому сайту, после поиска он снимается') }, T('На самом сайте')),
          opt.popup || (!SHOTS && old) ? null : h('button', { type: 'button', className: 'btn', onclick: () => SHOTS ? snap(true) : visit(), title: SHOTS ? T('Сайт откроется в отдельном окне на несколько секунд') : T`Сайт откроется в новой вкладке. Там ${howToAdd()}` }, T('Снимок сайта')),
          h('button', { type: 'button', className: 'btn', onclick: () => pickFile.click() }, T('Файл')), noImg),
        list, note,
        h('div', { className: 'row', style: 'flex-wrap:nowrap' }, imgUrl,
          h('button', { type: 'button', className: 'btn', title: T('Скопируй там картинку и нажми здесь Ctrl+V'), onclick: () => chrome.tabs.create({ url: 'https://www.google.com/search?udm=2&q=' + encodeURIComponent((name.value || hostOf(fixUrl(url.value))) + ' logo') }) }, T('Искать картинку'))))),
    h('div', { className: 'row end' },
      h('label', { className: 'check inbar' }, inBar, h('span', {}, T('В быстром доступе'))),
      h('button', { type: 'button', className: 'btn', onclick: () => { dead = true; opt.done?.(null); } }, T('Отмена')),
      h('button', { className: 'btn main' }, old ? T('Сохранить') : T('Добавить'))), pickFile);

  url.addEventListener('change', () => { form.sure = form.tried = false; const u = fixUrl(url.value); if (!u) return; if (!name.value) { name.value = hostOf(u); draw(); } if (cfg('autoLogo') && !chosenByHand) auto(); });
  name.addEventListener('input', () => { if (!blob && !t.img) draw(); });
  form.addEventListener('paste', e => { const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (f) { e.preventDefault(); takeBlob(f); } });
  form.addEventListener('dragover', e => e.preventDefault());
  form.addEventListener('drop', e => { e.preventDefault(); const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/')); if (f) takeBlob(f); });
  root.replaceChildren(form); draw();
  const more = opt.extra?.(addFound);
  if (cfg('autoLogo') && t.url && !old) auto(); else if (!t.url) url.focus();
  // Кнопка на панели: лучший логотип, а если его нет — снимок, сразу на плитку.
  if (opt.popup) Promise.allSettled([searching, more]).then(async () => {
    if (dead || old || blob || chosenByHand) return;
    const best = found.find(c => c.score >= AUTO) ?? (cfg('autoShot') ? found.find(c => c.src === T('Снимок')) : null);
    if (best) { await use(best.blob, best.fit ?? 'contain'); best.blob = blob; draw(); }
  });
}
