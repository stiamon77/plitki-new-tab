// Значок на панели браузера. Левая кнопка делает то, что выбрано в настройках, правая показывает оба действия.
import * as db from './db.js';
import * as up from './updates.js';

const POPUP = 'popup.html', here = tab => ({ windowId: tab?.incognito ? undefined : tab?.windowId, index: tab && !tab.incognito ? tab.index + 1 : undefined });
const tiles = tab => chrome.tabs.create({ url: chrome.runtime.getURL('newtab.html'), ...here(tab) });
const adds = async () => (await db.get('kv', 'state').catch(() => null))?.settings?.button?.v === 'add';
async function add(tab, keep) {
  await chrome.action.setPopup({ popup: POPUP });
  try { await chrome.action.openPopup(tab?.windowId ? { windowId: tab.windowId } : undefined); }
  catch (e) { console.warn('окошко', e.message); await tiles(tab); }
  finally { if (!keep) await chrome.action.setPopup({ popup: '' }); }
}
// Сюда щелчок приходит, только когда окошко не назначено. После перезапуска браузера назначаем его заново.
chrome.action.onClicked.addListener(async tab => await adds() ? add(tab, true) : tiles(tab));
chrome.contextMenus.onClicked.addListener(async (info, tab) => info.menuItemId === 'add' ? add(tab, await adds()) : tiles(tab));
chrome.runtime.onInstalled.addListener(async () => {
  await chrome.contextMenus.removeAll();
  for (const id of ['tiles', 'add']) chrome.contextMenus.create({ id, title: chrome.i18n.getMessage('menu_' + id), contexts: ['action'] });
  if (await adds()) chrome.action.setPopup({ popup: POPUP });
  await up.reopen();
});
// Новая версия скачана, но ждёт, пока закроют страницы расширения: запоминаем номер, его покажет новая вкладка
chrome.runtime.onUpdateAvailable.addListener(d => up.ready(d.version));
chrome.runtime.onMessage.addListener((m, from, answer) => { if (m?.do === 'reload' && from.id === chrome.runtime.id) { answer(true); setTimeout(() => chrome.runtime.reload(), 700); } });
