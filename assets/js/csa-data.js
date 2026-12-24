/** Klasifikasi CSA BPS, bukan request Next.js/RSC dari situs BPS.
 * https://webapi.bps.go.id/documentation/#/reference/
 */
import {API_BASE, DOMAIN, getSessionKey} from './api.js';
const cache=new Map();
const s=v=>String(v??'').trim();
const clean=v=>s(v).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const pick=(obj,keys)=>{for(const k of keys)if(obj?.[k]!==undefined&&obj[k]!==null&&s(obj[k])!=='')return obj[k];return '';};
export const GROUPS=Object.freeze([
  {key:'social',name:'Statistik Demografi dan Sosial',desc:'Kependudukan, pendidikan, kesehatan, ketenagakerjaan, dan sosial',icon:'♙'},
  {key:'economy',name:'Statistik Ekonomi',desc:'Neraca ekonomi, bisnis, pertanian, perdagangan, dan harga',icon:'▥'},
  {key:'environment',name:'Statistik Lingkungan Hidup dan Multidomain',desc:'Lingkungan hidup, wilayah, pembangunan berkelanjutan, dan multidomain',icon:'♧'}
]);
export function guessGroup(name){const n=s(name).toLowerCase();if(/demograf|sosial|social|demograph/.test(n))return 'social';if(/lingkungan|environment|multi.?domain|multidomain/.test(n))return 'environment';if(/ekonomi|economic/.test(n))return 'economy';return null;}
export function csaURL(model,{page,subcat,subject,id,perpage,year}={}){
  if(!['subcatcsa','subjectcsa','tablestatistic'].includes(model))throw new Error('Model CSA tidak didukung.');
  const key=getSessionKey();if(!key)throw new Error('Isi BPS_API_KEY pada assets/js/config.js sebelum memuat data.');
  const url=new URL(`${API_BASE}/${id===undefined?'list':'view'}`);
  const params={model,lang:'ind',domain:DOMAIN,key,page,subcat,subject,id,perpage,year};
  for(const [k,v] of Object.entries(params))if(v!==undefined&&v!==null&&v!=='')url.searchParams.set(k,String(v));
  return url;
}
export async function getCSA(model,query={}){return getJSONUrl(csaURL(model,query));}
async function getJSONUrl(url){
  const k=url.toString();
  if(cache.has(k))return cache.get(k);
  const promise=(async()=>{
    let response;
    try{response=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(22000)});}
    catch(e){throw new Error(e.name==='TimeoutError'?'Koneksi API BPS melebihi 22 detik.':'Tidak bisa menghubungi API BPS. Periksa jaringan dan CORS.');}
    if(!response.ok)throw new Error(`Web API BPS menolak request (${response.status}). Periksa API key atau coba lagi.`);
    let data;try{data=await response.json();}catch{throw new Error('Respons API BPS bukan JSON; layanan mungkin membatasi akses sementara.');}
    if(data?.status && !/^ok$/i.test(s(data.status)) && data['data-availability']!=='list-not-available')throw new Error(`BPS: ${s(data.message||data.status).slice(0,160)}`);
    return data;
  })();
  cache.set(k,promise);try{return await promise;}catch(e){cache.delete(k);throw e;}
}
export function clearCSA(){cache.clear();}
export function unpackList(payload){
  let meta={},items=[];
  if(Array.isArray(payload?.data)){
    meta=payload.data[0]||{};
    items=Array.isArray(payload.data[1])?payload.data[1]:[];
  }else if(Array.isArray(payload?.data?.data)){
    meta=payload.data;items=payload.data.data;
  }else if(Array.isArray(payload?.items))items=payload.items;
  return {meta,items, pages:Math.max(1,Number(meta.pages??meta.total_page??1)||1),total:Number(meta.total??meta.jml_data??items.length)||items.length};
}
export function csaCategory(item){
  const id=s(pick(item,['subcat_id','subcatcsa_id','id_subcatcsa','id_subcat_csa','id_subcat','id','subcat','kode','val']));
  const name=clean(pick(item,['subcat','subcatcsa','subcat_name','subcatcsa_name','name','nama','title','label','kategori']));
  return {id,name,key:guessGroup(name),raw:item};
}
export function csaSubject(item){
  // Real BPS subjectcsa response (2026) uses `sub_id` and `title`,
  // e.g. {sub_id:569,title:'Kewiraswastaan',subcat_id:516,ntabel:0}.
  // The previous parser omitted sub_id and inadvertently filtered out every subject.
  const id=s(pick(item,['sub_id','subject_id','subjectcsa_id','id_subjectcsa','id_subject_csa','id_subject','id','subject','val','kode']));
  const name=clean(pick(item,['title','subject','subjectcsa','subject_name','subjectcsa_name','name','nama','label','judul']));
  const desc=clean(pick(item,['description','desc','keterangan','definition']));
  const rawTableCount=item?.ntabel;
  const tableCount=rawTableCount===null||rawTableCount===undefined||rawTableCount===''?null:Number(rawTableCount);
  return {id,name,desc,tableCount:Number.isFinite(tableCount)&&tableCount>=0?tableCount:null,raw:item};
}
export function csaTable(item){
  const id=s(pick(item,['id','table_id','tableid','id_tabel','kode'])); // CSA ID encoded: don't convert to number.
  const title=clean(pick(item,['title','judul','table_title','name','nama','label']));
  const source=s(pick(item,['tablesource','table_source','source','type']));
  const updated=clean(pick(item,['updt_date','update_date','date','last_update','updated']));
  const excel=s(pick(item,['excel','download']));
  return {id,title:title||'Tabel tanpa judul',source,updated,excel,raw:item};
}
export function unwrapDetail(payload){
  if(payload&&typeof payload==='object'&&('datacontent'in payload||'table'in payload))return payload;
  const data=payload?.data;
  if(data&&typeof data==='object'&&!Array.isArray(data))return data;
  if(Array.isArray(data))return data.find(x=>x&&typeof x==='object'&&('datacontent'in x||'table'in x||'excel'in x))||data[1]||data[0]||{};
  return payload||{};
}
export const BPS_SUBJECT_LINK=id=>`https://blorakab.bps.go.id/id/statistics-table?subject=${encodeURIComponent(s(id))}`;
export async function getAllCategories(maxPages=6){
  const first=unpackList(await getCSA('subcatcsa',{page:1}));let all=[...first.items];
  for(let page=2;page<=Math.min(first.pages,maxPages);page++){const result=unpackList(await getCSA('subcatcsa',{page}));all.push(...result.items);}
  return all.map(csaCategory).filter(x=>x.id&&x.name);
}
export async function getAllSubjects(subcat,maxPages=12){
  const first=unpackList(await getCSA('subjectcsa',{subcat,page:1}));let all=[...first.items];
  for(let page=2;page<=Math.min(first.pages,maxPages);page++){const result=unpackList(await getCSA('subjectcsa',{subcat,page}));all.push(...result.items);}
  return all.map(csaSubject).filter(x=>x.id&&x.name);
}

/* ---- v8: SIMDASI (tablesource=3) lewat endpoint interoperabilitas resmi, dan deteksi periode ---- */
export const SIMDASI_WILAYAH='3316000'; // kode MFD 7 digit Kab. Blora (pola sama dengan 3171000 pada dokumentasi)
export async function getSimdasi(service,{tahun,idTabel,wilayah=SIMDASI_WILAYAH}={}){
  const key=getSessionKey();if(!key)throw new Error('Isi BPS_API_KEY pada assets/js/config.js sebelum memuat data.');
  const p=['interoperabilitas','datasource','simdasi','id',String(service)];
  if(service===23)p.push('wilayah',wilayah);
  if(service===25)p.push('wilayah',wilayah,'tahun',String(tahun),'id_tabel',encodeURIComponent(idTabel));
  p.push('key',encodeURIComponent(key));
  return getJSONUrl(new URL(`${API_BASE}/${p.join('/')}`));
}
export const simdasiRows=payload=>{const d=payload?.data;const o=Array.isArray(d)?d[1]:d;const r=o?.data;return Array.isArray(r)?r:[];};
/** Kumpulkan tahun 4 digit dari field tingkat atas respons detail (bukan dari datacontent), lalu isi rentang. */
export function yearsOf(detail){
  const out=new Set();
  const scan=x=>{if(Array.isArray(x))x.forEach(scan);else if(x&&typeof x==='object')scan(x.label);else if(/^(19|20)\d{2}$/.test(s(x)))out.add(Number(x));};
  for(const [k,v] of Object.entries(detail||{})){if(k==='datacontent'||k==='table')continue;scan(v);}
  if(!out.size)return [];
  const lo=Math.min(...out),hi=Math.min(Math.max(...out),new Date().getFullYear()+1);
  const all=[];for(let y=hi;y>=Math.max(lo,hi-39);y--)all.push(y);return all;
}
