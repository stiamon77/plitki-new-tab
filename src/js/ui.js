export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'style') e.style.cssText = v; else if (k.startsWith('data-')) e.setAttribute(k, v); else e[k] = v;
  }
  e.append(...kids.flat(Infinity).filter(k => k !== null && k !== undefined && k !== false));
  return e;
}
export function letterFace(text, face) {
  let n = 0; for (const c of text) n = (n * 31 + c.codePointAt(0)) >>> 0;
  face.style.background = `hsl(${n % 360} 38% 38%)`;
  return h('span', { className: 'letter' }, ([...text.trim()][0] ?? '?').toUpperCase());
}
