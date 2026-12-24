import test from 'node:test';
import assert from 'node:assert/strict';
import {listContent,viewContent,parseList,normalizeItem,getSessionKey,DOMAIN} from '../assets/js/api.js';

const originalFetch=globalThis.fetch;
const originalSession=globalThis.sessionStorage;
function mockSession(){const map=new Map();globalThis.sessionStorage={getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};}

test('domain Kabupaten Blora adalah 3316',()=>{assert.equal(DOMAIN,'3316')});
test('respons daftar BPS dipetakan menjadi katalog',()=>{
  const result=parseList({'status':'OK','data':[{'total':'43','page':'2'},[{pub_id:'abc',title:'Kabupaten Blora Dalam Angka 2025',rl_date:'2025-04-01',pdf:'https://example.com/example.pdf'}]]},'publication');
  assert.equal(result.total,43);assert.equal(result.page,2);assert.equal(result.items[0].year,2025);assert.equal(result.items[0].id,'abc');
});
test('API key dibaca dari berkas konfigurasi kode, bukan sessionStorage', async()=>{
  const {BPS_API_KEY}=await import('../assets/js/config.js');
  assert.equal(typeof BPS_API_KEY,'string');
  assert.equal(getSessionKey(),BPS_API_KEY.trim());
});
test('tanpa key tidak memanggil endpoint BPS dan menampilkan petunjuk config.js',async()=>{
  const {BPS_API_KEY}=await import('../assets/js/config.js');
  if(BPS_API_KEY.trim())return;
  let called=false;globalThis.fetch=async()=>{called=true;throw Error('Should not fetch');};
  await assert.rejects(listContent('statictable',{page:1}),/config.js/);
  assert.equal(called,false);
});

test('konten berisiko tidak dijadikan HTML oleh normalizer',()=>{
  assert.equal(normalizeItem({title:'<script>alert(1)</script>Publikasi'},'publication').title,'alert(1) Publikasi');
});
test.after(()=>{globalThis.fetch=originalFetch;globalThis.sessionStorage=originalSession;});
