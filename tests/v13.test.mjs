import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url);const read=p=>readFileSync(new URL(p,root),'utf8');
const html=read('index.html'),app=read('assets/js/app.js'),api=read('assets/js/api.js'),router=read('assets/js/router.js'),css=read('assets/css/style.css');
test('pengaturan API tidak muncul di UI',()=>{
 for(const name of ['id="apiDialog"','id="apiSettingsButton"','id="csaSettings"','id="keyForm"','id="apiKeyInput"']) assert.equal(html.includes(name),false);
 assert.doesNotMatch(app,/openSettings|setSessionKey|apiSettingsButton|keyForm/);
 assert.match(api,/import \{BPS_API_KEY\}/);
 assert.match(read('assets/js/config.js'),/export const BPS_API_KEY/);
});
test('indikator tidak memuat visualisasi Looker tetapi tetap punya popup detail',()=>{
 assert.doesNotMatch(html,/indicatorLooker|indicatorVisual/);
 assert.doesNotMatch(app,/Lihat visualisasi|lookerLink|indicatorLooker/);
 assert.match(html,/id="indicatorDialog"/);
 assert.match(app,/function openIndicator\(item\)/);
});
test('Rekap Konten tersedia di sidebar/bottom-nav dan menampilkan semua kategori',()=>{
 assert.match(router,/rekap: 'Rekap Konten'/);
 assert.match(html,/data-nav="rekap"/);
 assert.match(html,/id="recapTypes"/);
 assert.match(html,/id="recapTotal"/);
 assert.match(app,/data-recap-model/);
 assert.match(css,/\.recap-type-grid/);
});
