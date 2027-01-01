// Подготовка картинок: размер, уменьшение, подложка под светлый логотип.
export async function measure(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image(); img.src = url; await img.decode();
    return { img, w: img.naturalWidth, h: img.naturalHeight };
  } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}
export async function shrink(blob, max = 800) {
  const svg = blob.type.startsWith('image/svg');
  if ((svg && blob.size < 400e3) || blob.type === 'image/gif') return blob;
  const { img, w, h } = await measure(blob);
  const k = Math.min(1, max / Math.max(w || max, h || max));
  if (k === 1 && blob.size < 400e3 && !svg) return blob;
  const c = new OffscreenCanvas(Math.max(1, Math.round((w || max) * k)), Math.max(1, Math.round((h || max) * k)));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.convertToBlob({ type: 'image/webp', quality: .88 });
}
// Белый логотип на белой плитке не виден: такому нужна тёмная подложка.
export async function pickBacking(blob) {
  try {
    const { img } = await measure(blob);
    const c = new OffscreenCanvas(48, 48), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, 48, 48);
    const d = x.getImageData(0, 0, 48, 48).data;
    let light = 0, n = 0, clear = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 40) { clear++; continue; }
      n++; if (.299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2] > 215) light++;
    }
    return clear > 100 && n && light / n > .8 ? '#1e2a36' : '#ffffff';
  } catch { return '#ffffff'; }
}
