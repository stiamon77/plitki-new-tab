// Синхронизация через обычную папку (Google Диск, Nextcloud и т. п.).
//   data/<устройство>.json — каждое устройство пишет только свой файл, читает все
//   images/                — картинки плиток
//   backgrounds/           — сюда пользователь кладёт фоны
import { T } from './i18n.js';
import * as db from './db.js';
import { S, merge, clean, absorb, usedImages, IMG_NAME, MIME } from './state.js';
import { listBackgrounds, refillBackgrounds } from './bg.js';

export let status = { code: 'none', text: T('Папка не выбрана') };
const listeners = new Set();
export const onStatus = fn => listeners.add(fn);
const say = (code, text) => { status = { code, text }; listeners.forEach(f => f(status)); };

let dir = null;
export const folderName = () => dir?.name ?? '';
async function deviceId() {
  let id = await db.get('kv', 'device');
  if (!id) { id = 'pc-' + crypto.randomUUID().slice(0, 8); await db.put('kv', 'device', id); }
  return id;
}
export async function init() {
  dir = await db.get('kv', 'dir') ?? null;
  return dir ? sync() : say('none', T('Папка не выбрана'));
}
export async function pick() {
  dir = await showDirectoryPicker({ id: 'plitki', mode: 'readwrite' });
  await db.put('kv', 'dir', dir);
  return sync();
}
export async function reconnect() {
  if (!dir) return;
  if (await dir.requestPermission({ mode: 'readwrite' }) === 'granted') return sync();
  say('need', T('Доступ к папке не дан'));
}
export const canSave = async () => !!dir && await dir.queryPermission({ mode: 'readwrite' }) === 'granted';
export async function saveBackground(name, blob) {
  await writeFile(await dir.getDirectoryHandle('backgrounds', { create: true }), name, blob);
  return `${dir.name} \\ backgrounds`;
}
export async function forget() { dir = null; await db.del('kv', 'dir'); say('none', T('Папка не выбрана')); }

const readJson = async h => JSON.parse(await (await h.getFile()).text());
async function writeFile(folder, name, data) {
  const w = await (await folder.getFileHandle(name, { create: true })).createWritable();
  try { await w.write(data); await w.close(); } catch (e) { await w.abort().catch(() => {}); throw e; }
}
const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canon(v[k])])) : v;

let again = false, running = null;
export function sync() {
  if (!dir) return;
  if (running) { again = true; return running; }
  return running = navigator.locks.request('plitki-sync', run)
    .catch(e => { console.warn('sync', e); say('error', e.name === 'NotFoundError' ? T('Папка не найдена. Запущен ли клиент облака?') : T('Ошибка: ') + e.message); })
    .finally(() => { running = null; if (again) { again = false; sync(); } });
}
async function run() {
  if (await dir.queryPermission({ mode: 'readwrite' }) !== 'granted') return say('need', T('Нужно подтвердить доступ к папке'));
  say('busy', T('Синхронизация…'));
  const [data, images, backs] = await Promise.all(['data', 'images', 'backgrounds'].map(n => dir.getDirectoryHandle(n, { create: true })));
  await refillBackgrounds(await listBackgrounds(backs)); // фоны первыми: отправка картинок может быть долгой
  say('busy', T('Синхронизация…'));
  const mine = await deviceId() + '.json';

  let all = null, own = null, bad = 0;
  for await (const [name, h] of data.entries()) {
    if (h.kind !== 'file' || !name.endsWith('.json')) continue;
    try { const j = await readJson(h); if (name === mine) own = j; all = merge(all, clean(j)); } catch { bad++; }
  }
  if (all) await absorb(all);
  const body = JSON.stringify(canon({ groups: S.groups, tiles: S.tiles, settings: S.settings, widgets: S.widgets }));
  if (!own || JSON.stringify(canon({ groups: own.groups, tiles: own.tiles, settings: own.settings, widgets: own.widgets })) !== body)
    await writeFile(data, mine, body);

  const there = new Set(), here = new Set(await db.keys('img'));
  for await (const [name, h] of images.entries()) if (h.kind === 'file') there.add(name);
  let got = 0, wait = 0, sent = 0;
  const send = [];
  for (const name of usedImages()) {
    if (!here.has(name)) {
      if (!there.has(name)) { wait++; continue; }
      const f = await (await images.getFileHandle(name)).getFile();
      if (!f.size) { wait++; continue; }
      await db.put('img', name, new Blob([await f.arrayBuffer()], { type: MIME[name.split('.').pop()] })); got++;
      if (got % 20 === 0) say('busy', T`Получаю картинки: ${got}`);
    } else if (!there.has(name) && IMG_NAME.test(name)) send.push(name);
  }
  const total = send.length;
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let name; (name = send.pop());) {
      await writeFile(images, name, await db.get('img', name));
      if (++sent % 10 === 0 || sent === total) say('busy', T`Отправляю картинки в папку: ${sent} из ${total}. Не закрывай вкладку`);
    }
  }));
  const t = new Date().toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' });
  say('ok', T`Синхронизировано в ${t}` + (wait ? T`, ждём картинок: ${wait}` : '') + (bad ? T`, не прочитано файлов: ${bad}` : ''));
  if (got) listeners.forEach(f => f(status, 'images'));
}
let timer;
export const syncSoon = () => { clearTimeout(timer); timer = setTimeout(sync, 700); };
