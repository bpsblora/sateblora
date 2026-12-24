import test from 'node:test';
import assert from 'node:assert/strict';
import {mergeYearlyResults} from '../assets/js/year-comparison.js';
import {matrixCSV} from '../assets/js/dynamic-data.js';

const periods=['2025','2024','2023'].map(x=>({key:x,label:x}));
function dynamic(year, order=[1,2], metrics={1:20,2:10}, opts={}){
  const content={};
  for(const cat of order){
    if(metrics[cat]!==undefined)content[`${cat}1120${year}0`]=metrics[cat];
  }
  return {var:[{val:112,label:'Distribusi PDRB',unit:'Persen'}],labelvervar:'Lapangan Usaha',
    vervar:order.map(i=>({val:i,label:i===1?'Pertanian':'Industri'})),
    turvar:[{val:0,label:'Tidak ada'}],tahun:[{val:Number(year),label:year}],
    turtahun:[{val:0,label:'Tahun'}],datacontent:content};
}
test('memadukan 2025, 2024, 2023 menjadi 1 kategori dan 3 kolom tahun, CSV ikut digabung',()=>{
  const x=mergeYearlyResults([
    {period:periods[0],value:dynamic('2025',[1,2],{1:25,2:13})},
    {period:periods[1],value:dynamic('2024',[2,1],{1:24,2:12})},
    {period:periods[2],value:dynamic('2023',[1,2],{1:23,2:11})}
  ],{rowLabel:'Kategori'});
  assert.ok(x.matrix);
  assert.equal(x.matrix.columns.length,3);
  assert.deepEqual(x.matrix.columns.map(c=>c.year.label),['2025','2024','2023']);
  assert.deepEqual(x.matrix.rows.map(r=>r.label),['Pertanian','Industri']);
  assert.deepEqual(x.matrix.rows[0].values,[25,24,23]);
  assert.deepEqual(x.matrix.rows[1].values,[13,12,11]);
  assert.equal(x.matrix.matched,6);
  assert.equal(x.available,3);
  const csv=matrixCSV(x.matrix);
  assert.ok(csv.includes('"Kategori","2025","2024","2023"'));
  assert.ok(csv.includes('"Pertanian","25","24","23"'));
});

test('tahun tanpa data tetap jadi kolom tanda — dan tidak menggeser kategori',()=>{
  const x=mergeYearlyResults([
    {period:periods[0],value:dynamic('2025',[1,2],{1:25,2:13})},
    {period:periods[1],value:{tahun:[],datacontent:[]}},
    {period:periods[2],value:dynamic('2023',[1],{1:23})}
  ]);
  assert.deepEqual(x.matrix.rows.map(r=>r.values),[[25,null,23],[13,null,null]]);
  assert.equal(x.available,2);
  assert.deepEqual(x.missing,['2024']);
  assert.equal(x.matrix.rows.length,2);
});

test('dimensi turvar dua jenis disimpan sebagai subkolom, bukan mengambil kolom pertama saja',()=>{
  const mk=(y,n)=>({var:[{val:4,label:'Penduduk'}],vervar:[{val:1,label:'Blora'}],
    turvar:[{val:1,label:'Laki-laki'},{val:2,label:'Perempuan'}],tahun:[{val:Number(y),label:y}],
    turtahun:[{val:0,label:'Tahun'}],datacontent:{[`141${y}0`]:n,[`142${y}0`]:n+2}});
  const x=mergeYearlyResults([
    {period:periods[0],value:mk('2025',100)},
    {period:periods[1],value:mk('2024',90)}
  ]);
  assert.equal(x.matrix.columns.length,4);
  assert.equal(x.matrix.multiDerived,true);
  assert.deepEqual(x.matrix.rows[0].values,[100,102,90,92]);
});

test('menggabungkan SIMDASI rows berisi kategori dan nilai tanpa membuat tabel per tahun',()=>{
  const x=mergeYearlyResults([
    {period:periods[0],value:{rows:[{kategori:'Pertanian',nilai:30},{kategori:'Industri',nilai:5}]}},
    {period:periods[1],value:{rows:[{kategori:'Industri',nilai:4},{kategori:'Pertanian',nilai:29}]}}
  ],{rowLabel:'Kategori'});
  assert.equal(x.matrix.rows.length,2);
  assert.equal(x.matrix.columns.length,2);
  assert.deepEqual(x.matrix.rows[0].values,[30,29]);
  assert.deepEqual(x.matrix.rows[1].values,[5,4]);
});

test('tidak mengarang data ketika semua respons kosong/error',()=>{
  const x=mergeYearlyResults([{period:periods[0],value:{datacontent:[]}},{period:periods[1],error:'HTTP 500'}]);
  assert.equal(x.matrix,null);
  assert.deepEqual(x.missing,['2025','2024']);
});
