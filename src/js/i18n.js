// Язык интерфейса. Тексты в коде — русские, английские берутся из словаря en.js.
import { EN } from './en.js';

const pick = localStorage.lang || 'auto';
export const RU = pick === 'auto' ? /^(ru|be|uk|kk)\b/i.test(chrome.i18n.getUILanguage()) : pick === 'ru';
// T('текст') или T`текст ${значение}`: в словаре это «текст {0}».
export const T = (s, ...v) => {
  const key = Array.isArray(s) ? s.reduce((a, x, i) => a + (i ? `{${i - 1}}` : '') + x, '') : s;
  const out = RU ? key : EN[key] ?? key;
  return Array.isArray(s) ? out.replace(/\{(\d)\}/g, (_, i) => v[i]) : out;
};
export const lang = pick;
export const setLang = v => { localStorage.lang = v; location.reload(); };

document.documentElement.lang = RU ? 'ru' : 'en';
if (!RU) {
  document.title = T(document.title);
  for (const a of ['title', 'aria-label']) for (const e of document.querySelectorAll(`[${a}]`)) e.setAttribute(a, T(e.getAttribute(a)));
}
