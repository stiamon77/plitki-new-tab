// node tools/build.mjs — собирает dist/plitki (полная) и dist/store (Chrome Web Store), плюс zip-архивы.
// Builds dist/plitki (full, load unpacked) and dist/store (Chrome Web Store), plus zip archives.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const root = new URL('..', import.meta.url).pathname, dist = root + 'dist/';
fs.rmSync(dist, { recursive: true, force: true });
const make = (name, change) => {
  fs.cpSync(root + 'src', dist + name, { recursive: true }); fs.copyFileSync(root + 'LICENSE', dist + name + '/LICENSE');
  const f = dist + name + '/manifest.json', m = JSON.parse(fs.readFileSync(f, 'utf8')); change?.(m);
  fs.writeFileSync(f, JSON.stringify(m, null, 2) + '\n'); return m.version;
};
const v = make('plitki');
make('store', m => {
  delete m.key; // магазин назначает ID сам
  m.optional_host_permissions = m.optional_host_permissions.filter(p => p !== '<all_urls>' && !p.includes('gstatic'));
});
execFileSync('zip', ['-qr', `plitki-${v}.zip`, 'plitki'], { cwd: dist });
execFileSync('zip', ['-qr', `../plitki-store-${v}.zip`, '.'], { cwd: dist + 'store' }); // manifest.json — в корне архива
console.log('dist:', fs.readdirSync(dist).join(', '));
