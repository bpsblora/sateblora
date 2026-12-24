import test from 'node:test';
import assert from 'node:assert/strict';
import {guessGroup,csaCategory,csaSubject,csaTable,unpackList,unwrapDetail,GROUPS} from '../assets/js/csa-data.js';
test('Tiga kategori CSA seperti situs resmi BPS',()=>{
 assert.equal(GROUPS.length,3);
 assert.deepEqual(GROUPS.map(x=>x.key),['social','economy','environment']);
 assert.equal(guessGroup('Statistik Ekonomi'),'economy');
 assert.equal(guessGroup('Statistik Demografi dan Sosial'),'social');
 assert.equal(guessGroup('Statistik Lingkungan Hidup dan Multidomain'),'environment');
});
test('Subjek dan tabel mengikuti ID CSA tanpa menebak kode dari nama',()=>{
 assert.deepEqual(csaCategory({subcat_id:'2',subcat:'Statistik Ekonomi'}).key,'economy');
 assert.equal(csaSubject({subject_id:531,subject:'Neraca Ekonomi'}).id,'531');
 const real=csaSubject({sub_id:569,title:'Kewiraswastaan',subcat_id:516,subcat:'Statistik Lingkungan Hidup dan Multi-domain',ntabel:0,desc:'pengukuran determinan, kinerja dan dampak kegiatan kewirausahaan orang dan organisasi.'});
 assert.equal(real.id,'569');assert.equal(real.name,'Kewiraswastaan');assert.equal(real.tableCount,0);
 assert.equal(real.desc.startsWith('pengukuran determinan'),true);
 assert.equal(csaTable({id:'dGFiIzE=',title:'PDRB',tablesource:2}).id,'dGFiIzE=');
 assert.equal(csaTable({id:'dGFiIzE=',title:'PDRB',tablesource:2}).source,'2');
});
test('Pagination and detail CSA mendukung respons BPS',()=>{
 const page=unpackList({status:'OK',data:[{page:1,pages:3,total:22},[{id:'a'},{id:'b'}]]});
 assert.equal(page.pages,3);assert.equal(page.total,22);assert.equal(page.items.length,2);
 assert.equal(unwrapDetail({status:'OK',data:{table:'<table></table>'}}).table,'<table></table>');
 assert.deepEqual(unwrapDetail({status:'OK',data:{datacontent:{x:0}}}).datacontent,{x:0});
});

// Regression: response asli BPS: halaman 2 dari 2, count 1, total 11.
// Pastikan seluruh item tampil (termasuk `sub_id`, yang v6 tidak membaca).
test('subjectcsa BPS memuat seluruh 11 subjek pada dua halaman, termasuk sub_id=569', async () => {
 const {getAllSubjects,clearCSA}=await import('../assets/js/csa-data.js');
 const previousStorage=globalThis.sessionStorage;
 const previousFetch=globalThis.fetch;
 const calls=[];
 const {BPS_API_KEY}=await import('../assets/js/config.js');
 if(!BPS_API_KEY.trim())return; // Tanpa key konfigurasi tidak mengirim request

 globalThis.fetch=async (url)=>{
   const u=new URL(String(url));const page=Number(u.searchParams.get('page'));
   calls.push({model:u.searchParams.get('model'),subcat:u.searchParams.get('subcat'),page});
   const data=page===1
      ? Array.from({length:10},(_,i)=>({sub_id:559+i,title:`Subjek ${559+i}`,subcat_id:516,ntabel:i}))
      : [{sub_id:569,title:'Kewiraswastaan',subcat_id:516,subcat:'Statistik Lingkungan Hidup dan Multi-domain',ntabel:0,desc:'pengukuran determinan, kinerja dan dampak kegiatan kewirausahaan orang dan organisasi.'}];
   return {ok:true,status:200,json:async()=>({status:'OK','data-availability':'available',data:[{page,pages:2,per_page:10,count:data.length,total:11},data]})};
 };
 try {
   clearCSA();
   const subjects=await getAllSubjects('516');
   assert.equal(subjects.length,11);
   assert.equal(subjects[10].id,'569');
   assert.equal(subjects[10].name,'Kewiraswastaan');
   assert.equal(subjects[10].tableCount,0);
   assert.deepEqual(calls.map(c=>c.page),[1,2]);
   assert.ok(calls.every(c=>c.model==='subjectcsa'&&c.subcat==='516'));
 } finally {clearCSA();globalThis.sessionStorage=previousStorage;globalThis.fetch=previousFetch;}
});

test('v8: yearsOf mengisi rentang periode dan simdasiRows membaca data[1].data', async () => {
 const {yearsOf,simdasiRows}=await import('../assets/js/csa-data.js');
 assert.deepEqual(yearsOf({oldest:'2019',latest:2022,datacontent:{'1':2030}}),[2022,2021,2020,2019]);
 assert.deepEqual(yearsOf({title:'x',datacontent:{}}),[]);
 assert.equal(simdasiRows({data:[{page:1},{status:200,data:[{id_tabel:'a'}]}]})[0].id_tabel,'a');
});
