// Луна (считаем сами) и магнитные бури (индекс Kp, NOAA SWPC, без ключа).
import { T } from './i18n.js';
import { json } from './feed.js';

const rad = Math.PI / 180, sin = d => Math.sin(d * rad), turn = x => ((x % 360) + 360) % 360;
// Угол фазы от новолуния, 0–360: 90 — первая четверть, 180 — полнолуние. Ряд из «Астрономических алгоритмов» Меёса, точность — минуты.
export function moon(at = Date.now()) {
  const t = (at / 864e5 + 2440587.5 - 2451545) / 36525, d = 297.8501921 + 445267.1114034 * t, m = 357.5291092 + 35999.0502909 * t, n = 134.9633964 + 477198.8675055 * t;
  const a = turn(d + 6.289 * sin(n) - 2.1 * sin(m) + 1.274 * sin(2 * d - n) + .658 * sin(2 * d) + .214 * sin(2 * n) + .11 * sin(d));
  const lit = (1 - Math.cos(a * rad)) / 2, near = x => Math.abs(((a - x + 540) % 360) - 180) < 6.5; // полсуток в обе стороны
  const name = near(0) ? T('новолуние') : near(90) ? T('первая четверть') : near(180) ? T('полнолуние') : near(270) ? T('последняя четверть') : a < 180 ? T('растущая') : T('убывающая');
  return { angle: a, lit, name };
}
export function moonIcon({ angle }, south) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), r = 9, k = Math.cos(angle * rad), wax = angle < 180;
  e.setAttribute('viewBox', '0 0 24 24'); e.setAttribute('class', 'wxi moon'); e.setAttribute('aria-hidden', 'true');
  // светлый край: справа у растущей, слева у убывающей; граница тени — половина эллипса
  e.innerHTML = `<circle class="dark" cx="12" cy="12" r="${r}"/><path class="lit" d="M12 3A${r} ${r} 0 0 ${wax ? 1 : 0} 12 21A${(Math.abs(k) * r).toFixed(2)} ${r} 0 0 ${(k > 0) === wax ? 0 : 1} 12 3z"/>`;
  if (south) e.style.transform = 'scaleX(-1)'; return e;
}
export const KP = 'kp:', KP_FRESH = 60 * 6e4;
export async function loadKp() {
  const j = await json('https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json');
  const list = (Array.isArray(j) ? j : []).map(x => ({ t: Date.parse(x?.time_tag + 'Z'), kp: +x?.kp, seen: x?.observed === 'observed' || x?.observed === 'estimated' })).filter(x => Number.isFinite(x.t) && Number.isFinite(x.kp));
  if (!list.length) throw new Error(T('нет данных о магнитном поле')); return { list };
}
export function field(d, now = Date.now()) { // сейчас и худшее за трое суток вперёд
  const cur = d.list.filter(x => x.t <= now).at(-1), next = d.list.filter(x => x.t > now && x.t < now + 3 * 864e5), top = next.reduce((a, x) => !a || x.kp > a.kp ? x : a, null);
  return cur && now - cur.t < 12 * 36e5 ? { kp: cur.kp, top } : null;
}
export const storm = kp => kp >= 9 ? 5 : kp >= 7.67 ? 4 : kp >= 6.67 ? 3 : kp >= 5.67 ? 2 : kp >= 4.67 ? 1 : 0; // шкала NOAA: 5− уже G1
export const calm = kp => storm(kp) ? T`буря G${storm(kp)}` : kp >= 3.67 ? T('возмущённое') : T('спокойное');
