import test from 'node:test';
import assert from 'node:assert/strict';
import { toMatrix, parseVariables, parsePeriods, displayValue, matrixCSV, dynamicUrl } from '../assets/js/dynamic-data.js';

const dims=(derivatives,subyears)=>({
  status:'OK',var:[{val:31,label:'Jumlah Penduduk',unit:'Jiwa'}],
  vervar:[{val:7315,label:'Blora'},{val:7316,label:'Cepu'}],
  turvar:derivatives.map((val,i)=>({val,label:['Laki-laki','Perempuan'][i]})),
  tahun:[{val:124,label:'2024'},{val:125,label:'2025'}],
  turtahun:subyears.map((val,i)=>({val,label:['Semester I','Semester II'][i]})),datacontent:{}
});
function payload(ds,ss){
 const obj=dims(ds,ss);
 for(const row of obj.vervar) for(const col of obj.tahun) for(const sub of ss) for(const part of ds){
   const key=`${row.val}31${part}${col.val}${sub}`;
   obj.datacontent[key] = (row.val-7300)*1000+(col.val-120)*100+part*10+sub;
 }
 return obj;
}
test('BPS list API dimodelkan secara aman',()=>{
 const x=parseVariables({data:[{total:24,pages:3,page:1},[{var_id:321,title:'Penduduk',unit:'jiwa'},{var_id:322,title:'Luas wilayah'}]]});
 assert.equal(x.items.length,2);assert.equal(x.total,24);assert.equal(x.pages,3);assert.equal(x.items[0].name,'Penduduk');
 assert.deepEqual(parsePeriods({data:[{},[{val:124,label:'2024'}]]}),[{id:'124',name:'2024'}]);
});
test('Kasus A: satu turvar dan turtahun, 2 kolom per baris',()=>{
 const m=toMatrix(payload([0],[0]));assert.equal(m.columns.length,2);assert.equal(m.rows.length,2);
 assert.deepEqual(m.rows[0].values,[15400,15500]);
 assert.equal(m.multiDerived,false);assert.equal(m.multiSubYear,false);
});
test('Kasus B: dua turvar membuat 4 subkolom',()=>{
 const m=toMatrix(payload([1,2],[0]));assert.equal(m.columns.length,4);assert.equal(m.multiDerived,true);assert.equal(m.multiSubYear,false);
 assert.equal(m.rows[0].values[1],15420);
});
test('Kasus C: dua turtahun membuat 4 kolom',()=>{
 const m=toMatrix(payload([0],[61,62]));assert.equal(m.columns.length,4);assert.equal(m.multiDerived,false);assert.equal(m.multiSubYear,true);
 assert.equal(m.rows[0].values[1],15462);
});
test('Kasus D: kedua dimensi membuat 8 kolom dan kunci komposit tepat',()=>{
 const m=toMatrix(payload([1,2],[61,62]));assert.equal(m.columns.length,8);assert.equal(m.rows.length,2);
 assert.equal(m.rows[0].values[0],15471);assert.equal(m.rows[0].values[3],15482);
 assert.equal(m.rows[1].values[7],16582);
});
test('Nilai kosong tetap null, tidak diubah menjadi nol',()=>{
 const p=payload([0],[0]);delete p.datacontent['73153101240'];
 const m=toMatrix(p);assert.equal(m.rows[0].values[0],null);assert.equal(displayValue(null),'—');
 assert.equal(displayValue('...'),'...');assert.equal(displayValue(1234.25),'1.234,25');
});
test('Panjang kunci dimensi bervariasi dan tidak dipotong ke fixed width',()=>{
 const p={var:[{val:1901,label:'Indikator'}],vervar:[{val:1,label:'A'}],turvar:[{val:0,label:'Total'}],tahun:[{val:99,label:'1999'}],turtahun:[{val:0,label:'Tahunan'}],datacontent:{'119010990':777}};
 assert.equal(toMatrix(p).rows[0].values[0],777);
});
test('Potongan tabel diberi label, eksport aman dari formula spreadsheet',()=>{
 const m=toMatrix(payload([1,2],[61,62]),{maxRows:1,maxColumns:2});assert.equal(m.truncated,true);
 const csv=matrixCSV({...m,rows:[{label:'=1+2',values:['@abc',4]}]});
 assert.ok(csv.includes("'"+'=1+2'));assert.ok(csv.includes("'@abc"));
});
test('API URLs membutuhkan key konfigurasi dan periode bukan tebakan', async()=>{
 const {getSessionKey}=await import('../assets/js/api.js');
 const key=getSessionKey();
 if(!key){
   assert.throws(()=>dynamicUrl('data',{variableId:31,periodId:125}),/BPS_API_KEY/);
 }else{
   const url=dynamicUrl('data',{variableId:31,periodId:125});
   assert.equal(url.searchParams.get('key'),key);
   assert.throws(()=>dynamicUrl('data',{variableId:'31;32',periodId:125}),/tidak valid/);
 }
});
