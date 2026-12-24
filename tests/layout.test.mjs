import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const project = new URL('../', import.meta.url);
const read = filename => readFileSync(new URL(filename, project), 'utf8');
const html=read('index.html');
const css=read('assets/css/style.css');
const js=read('assets/js/app.js');
const router=read('assets/js/router.js');
const manifest=JSON.parse(read('manifest.webmanifest'));
const sw=read('sw.js');

const pages=['dashboard','katalog','sektor','rekap','tentang'];
test('sidebar, bottom navigation, dan panel SPA masing-masing berisi lima halaman',()=>{
 const portrait = html.match(/<nav class="bottom-nav"[\s\S]*?<\/nav>/)?.[0] || '';
 const sidebar = html.match(/<nav class="nav-items"[\s\S]*?<\/nav>/)?.[0] || '';
 for (const name of pages) {
  assert.match(portrait, new RegExp(`data-nav="${name}"`));
  assert.match(sidebar, new RegExp(`data-nav="${name}"`));
  assert.match(html, new RegExp(`id="${name}" class="spa-view" data-view="${name}"`));
 }
 assert.equal((portrait.match(/class="bottom-link/g)||[]).length, 5);
 assert.equal((html.match(/class="spa-view" data-view=/g)||[]).length, 5);
});
test('hanya satu panel yang terlihat, tanpa mengganti dokumen',()=>{
 assert.match(css, /\.spa-view\[hidden\]\{display:none!important\}/);
 assert.match(router,/panel\.hidden = key !== next/);
 assert.match(router,/history\.pushState/);
 assert.match(router,/popstate/);
 assert.match(router,/hashchange/);
 assert.match(router,/link\.setAttribute\('aria-current', 'page'\)/);
 assert.doesNotMatch(router,/location\.reload\(/);
});
test('pencarian dan kategori membuka katalog melalui router',()=>{
 assert.match(js,/router\.navigate\('katalog'\)/);
 assert.doesNotMatch(js,/scrollIntoView/);
});
test('portrait memakai bottom sticky; landscape mempertahankan sidebar',()=>{
 assert.match(css,/\.bottom-nav\s*\{display:none\}/);
 assert.match(css,/@media\s*\(orientation:portrait\)/);
 assert.match(css,/\.bottom-nav\{position:fixed/);
 assert.match(css,/env\(safe-area-inset-bottom/);
 assert.match(css,/\.content-grid\.focus-mode>\.right-column\{display:none!important\}/);
});
test('Rekap Konten mempunyai grafik dan kartu ringkasan, bukan target scroll di hero',()=>{
 assert.match(html,/id="recapTypes"/);
 assert.match(html,/id="recapTotal"/);
 assert.match(html,/id="vizDonutChart"/);
 assert.match(html,/id="vizBarChart"/);
 assert.match(js,/function renderContentRecap\(\)/);
 assert.doesNotMatch(html,/class="donut-frame" id="visualisasi"/);
});
test('PWA tetap dapat dipasang dan service worker mengikuti perubahan kode',()=>{
 assert.equal(manifest.display,'standalone');
 assert.equal(manifest.orientation,'any');
 assert.ok(manifest.icons.some(x=>x.sizes==='192x192'));
 assert.ok(manifest.icons.some(x=>x.sizes==='512x512'));
 assert.match(sw,/assets\/js\/router\.js/);
 assert.match(sw,/satudata-blora-shell-v13/);
 assert.match(sw,/url\.origin !== self\.location\.origin/);
});

test('Tabel Dinamis tidak muncul sebagai tab tersendiri, CSA tetap tersedia',()=>{
 assert.doesNotMatch(html,/data-model="dynamic"/);
 assert.match(html,/id="csaPanel"/);
 assert.match(html,/id="csaDialog"/);
 assert.match(sw,/assets\/js\/dynamic-data\.js/);
 assert.match(html,/satay-logo\.png/);
});
test('tahun dapat dipilih lebih dari satu dan popup tabel tersedia',()=>{
 assert.match(html,/id="yearFilterOptions"/);
 assert.match(html,/id="csaPeriodOptions"/);
 assert.match(html,/id="csaPeriodAll"/);
 assert.match(html,/id="csaPeriodLatest"/);
 assert.doesNotMatch(html,/Respons mentah BPS/);
 const ui=read('assets/js/csa-ui.js');
 assert.match(ui,/periodOptions\.addEventListener/);
 assert.match(ui,/dialog\.showModal\(\)/);
 assert.match(ui,/retry\.addEventListener\('click'/);
});
test('cache PWA tidak menyembunyikan perubahan SPA di Live Server',()=>{
 assert.match(html,/app\.js\?v=20261113-13/);
 assert.match(js,/r\.unregister\(\)/);
 assert.match(sw,/fetch\(req\)\.then/);
 assert.match(sw,/caches\.match\(req\)/);
});
