import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {safeCoverUrl,normalizeItem} from '../assets/js/api.js';
import {toMatrix} from '../assets/js/dynamic-data.js';
import {selectMatrixPeriods,defaultPeriodSelection,sortPeriodOptions} from '../assets/js/periods.js';
const root=new URL('../',import.meta.url);
const file=x=>readFileSync(new URL(x,root),'utf8');
test('cover publikasi/infografis diambil dari data.cover',()=>{
 const pub=normalizeItem({pub_id:'pub1',title:'Buku Blora',cover:'https://blorakab.bps.go.id/cover.jpg'},'publication');
 const info=normalizeItem({inf_id:'inf1',title:'Infografis',cover:'https://blorakab.bps.go.id/info.png'},'infographic');
 assert.equal(safeCoverUrl(pub.image),'https://blorakab.bps.go.id/cover.jpg');
 assert.equal(safeCoverUrl(info.image),'https://blorakab.bps.go.id/info.png');
 assert.equal(safeCoverUrl('http://blorakab.bps.go.id/foo.jpg'),'https://blorakab.bps.go.id/foo.jpg');
 assert.equal(safeCoverUrl('javascript:alert(1)'),null);
 assert.match(file('assets/js/app.js'),/class="dataset-cover"/);
});
test('baris katalog dapat dibuka seluruhnya sebagai popup',()=>{
 const code=file('assets/js/app.js');
 assert.match(code,/class="dataset-card dataset-card-button" data-item-index/);
 assert.match(code,/el\('detailDialog'\)\.showModal\(\)/);
});
test('perbandingan dua tahun mempertahankan kolom dan nilai sesuai pilihan',()=>{
 const data={var:[{val:112,label:'Distribusi PDRB',unit:'Persen'}],vervar:[{val:1,label:'A'},{val:2,label:'B'}],
   turvar:[{val:0,label:'Tidak ada'}],tahun:[{val:2024,label:'2024'},{val:2025,label:'2025'}],turtahun:[{val:0,label:'Tahun'}],
   datacontent:{'1112020240':51,'1112020250':55,'2112020240':49,'2112020250':45}};
 const matrix=toMatrix(data);
 const sorted=sortPeriodOptions(matrix.years.map(y=>({key:y.val,label:y.label})));
 assert.deepEqual(sorted.map(x=>x.key),['2025','2024']);
 assert.deepEqual([...defaultPeriodSelection(sorted,3)],['2025','2024']);
 assert.equal(selectMatrixPeriods(matrix,new Set(['2025'])).totalColumns,1);
 const both=selectMatrixPeriods(matrix,new Set(['2025','2024']));
 assert.equal(both.totalColumns,2);assert.equal(both.matched,4);
 assert.deepEqual(both.rows[0].values,[51,55]);
});
test('tidak memunculkan debug respons mentah BPS, kartu filter tahun multi',()=>{
 assert.doesNotMatch(file('assets/js/csa-ui.js'),/Respons mentah BPS/);
 assert.match(file('index.html'),/id="yearFilterPopover"/);
 assert.match(file('index.html'),/id="csaDialog"/);
 assert.doesNotMatch(file('index.html'),/data-model="dynamic"/);
});
