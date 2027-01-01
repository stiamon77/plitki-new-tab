// Speed Dial [FVD] → Plitki: saves every preview FVD keeps inside the browser to one file, fvd-previews.json.
// Paste the whole text into the console of an open FVD page. Guide: docs/fvd.md, по-русски: docs/fvd.ru.md
// It only reads: nothing in FVD is changed or deleted, nothing is sent anywhere.
(async () => {
  if (location.protocol !== 'chrome-extension:') return console.log('Open the console on the FVD page itself. / Открой консоль на самой странице FVD.');
  const fs = await new Promise((ok, no) => webkitRequestFileSystem(PERSISTENT, 0, ok, no));
  const out = {}, bad = [];
  const list = dir => new Promise((ok, no) => { const r = dir.createReader(), all = []; (function next() { r.readEntries(p => p.length ? (all.push(...p), next()) : ok(all), no); })(); });
  const toUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
  const walk = async dir => {
    for (const e of await list(dir)) {
      if (e.isDirectory) { await walk(e); continue; }
      try {
        let b = await new Promise((ok, no) => e.file(ok, no));
        const m = await createImageBitmap(b), k = Math.min(1, 800 / Math.max(m.width, m.height));
        if (k < 1 || b.size > 60000 || !b.type.startsWith('image/')) {
          const c = new OffscreenCanvas(Math.max(1, Math.round(m.width * k)), Math.max(1, Math.round(m.height * k)));
          c.getContext('2d').drawImage(m, 0, 0, c.width, c.height);
          b = await c.convertToBlob({ type: 'image/webp', quality: 0.9 });
        }
        out[e.name] = await toUrl(b);
      } catch { bad.push(e.fullPath); }
    }
  };
  await walk(fs.root);
  const n = Object.keys(out).length;
  if (!n) return console.log('No previews found. / Превью не нашлось.');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: 'application/json' }));
  a.download = 'fvd-previews.json'; a.click();
  console.log(`Done. Previews: ${n}, unreadable: ${bad.length}. / Готово. Картинок: ${n}, не прочитано: ${bad.length}.`);
})().catch(e => console.log(`Failed / Не получилось: ${e.name} ${e.message}`));
