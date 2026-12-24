/** Web API BPS client — fetch langsung dari browser, tanpa Django/proxy. */
import {BPS_API_KEY} from './config.js';
export const API_BASE = 'https://webapi.bps.go.id/v1/api';
export const DOMAIN = '3316'; // Kabupaten Blora
export const MODELS = Object.freeze({
  publication: {label:'Publikasi', icon:'book', idField:'pub_id'},
  statictable: {label:'Tabel Statistik', icon:'table', idField:'table_id'},
  pressrelease: {label:'Berita Resmi Statistik', icon:'file', idField:'brs_id'},
  news: {label:'Berita', icon:'newspaper', idField:'news_id'},
  infographic: {label:'Infografis', icon:'chart', idField:'inf_id'}
});
const inflightCache = new Map();

/** BPS API key diatur dari assets/js/config.js. */
export function getSessionKey(){return typeof BPS_API_KEY==='string'?BPS_API_KEY.trim():'';}
export function clearCache(){inflightCache.clear();}

// Mengikuti query parameter pada source Django lama. Browser tetap akses langsung ke BPS.
function buildUrl(action, model, {page,keyword,subject,id}={}){
  if(!Object.hasOwn(MODELS,model)) throw new Error('Jenis data tidak didukung.');
  const url = new URL(`${API_BASE}/${action}`);
  url.searchParams.set('model',model);
  url.searchParams.set('lang','ind');
  url.searchParams.set('domain',DOMAIN);
  const key = getSessionKey();
  if(key)url.searchParams.set('key',key);
  if(page)url.searchParams.set('page',String(page));
  if(keyword)url.searchParams.set('keyword',keyword);
  if(subject)url.searchParams.set('subject',String(subject));
  if(id)url.searchParams.set('id',String(id));
  return url;
}

async function request(action,model,params={}){
  // Semua endpoint BPS yang dipakai portal mensyaratkan kredensial.
  // Cegah request yang pasti ditolak (HTTP 400), agar Console tidak penuh error.
  if(!getSessionKey()){
    throw new Error('Web API BPS membutuhkan API key. Isi BPS_API_KEY di assets/js/config.js agar konten dapat dimuat.');
  }
  const url=buildUrl(action,model,params);
  const cacheKey=url.toString();
  if(inflightCache.has(cacheKey))return inflightCache.get(cacheKey);
  const promise=(async()=>{
    let response;
    try{response=await fetch(url,{method:'GET',mode:'cors',headers:{Accept:'application/json'},signal:AbortSignal.timeout(16000)});}
    catch(error){
      if(error.name==='TimeoutError')throw new Error('Permintaan ke BPS melewati batas waktu.');
      throw new Error('Tidak dapat menghubungi BPS. Periksa koneksi, CORS, atau ketersediaan API.');
    }
    if(!response.ok){
      if(response.status===400)throw new Error('HTTP 400 dari BPS: parameter permintaan ditolak. Pastikan API key dan parameter model/domain valid.');
      if(response.status===401||response.status===403)throw new Error('Akses API BPS ditolak. Periksa kembali API key yang digunakan.');
      if(response.status===429)throw new Error('Batas permintaan API BPS tercapai. Coba lagi nanti.');
      throw new Error(`Server BPS merespons HTTP ${response.status}.`);
    }
    let data;
    try{data=await response.json();}catch{throw new Error('Respons BPS bukan JSON yang valid.');}
    if(data?.status && String(data.status).toLowerCase()!=='ok' && data['data-availability']!=='list-not-available'){
      throw new Error(`API BPS: ${String(data.message||data.status).slice(0,140)}`);
    }
    return data;
  })();
  inflightCache.set(cacheKey,promise);
  try{return await promise;}catch(err){inflightCache.delete(cacheKey);throw err;}
}

/** Data list BPS umumnya [metadata, [baris...]]. */
export function parseList(data,model){
  const meta=Array.isArray(data?.data)?(data.data[0]||{}):{};
  const raw=Array.isArray(data?.data?.[1])?data.data[1]:[];
  const totalRaw=meta.total ?? meta.jml_data ?? meta.totalitem ?? raw.length;
  const total=Number(totalRaw);
  return {model,total:Number.isFinite(total)?Math.max(total,0):raw.length,
    page:Number(meta.page??1)||1,pages:Number(meta.pages??meta.total_page??0)||0,
    items:raw.map(item=>normalizeItem(item,model)),raw};
}
export async function listContent(model,{page=1,keyword='',subject}={}){
  const payload=await request('list',model,{page,keyword,subject});
  return parseList(payload,model);
}
export async function viewContent(model,id){
  const payload=await request('view',model,{id});
  return payload?.data??null;
}

function text(value){return String(value??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();}
export function itemYear(item){
  const candidates=[item.year,item.rl_date,item.pub_date,item.date,item.updt_date,item.release_date,item.tgl_rilis,item.title];
  for(const value of candidates){const match=String(value??'').match(/\b(19\d{2}|20\d{2})\b/);if(match)return Number(match[1]);}
  return null;
}
export function normalizeItem(item,model){
  const cfg=MODELS[model];
  const id=item?.[cfg.idField]??item?.id??item?.[model==='infographic'?'infographic_id':'_id']??'';
  const title=text(item?.title||item?.judul||item?.name||'Konten tanpa judul');
  const date=text(item?.rl_date||item?.pub_date||item?.updt_date||item?.date||item?.release_date||'');
  const file=item?.pdf||item?.excel||item?.dl||item?.download||null;
  const image=item?.cover||item?.img||null;
  const year=itemYear({...item,title,date});
  return {id:String(id),title,date,year,model,type:cfg.label,download:file,image,
    summary:text(item?.abstract||item?.description||item?.desc||''),raw:item};
}
export function safeExternalUrl(candidate){
  if(typeof candidate!=='string')return null;
  try{const url=new URL(candidate);if(url.protocol!=='https:')return null;return url.href;}catch{return null;}
}

/** Cover image: accept HTTPS, upgrade plain HTTP only on BPS domains. */
export function safeCoverUrl(candidate){
  if(typeof candidate!=='string'||!candidate.trim())return null;
  try{
    const url=new URL(candidate.trim());
    if(url.protocol==='http:' && (url.hostname==='bps.go.id'||url.hostname.endsWith('.bps.go.id')))url.protocol='https:';
    return url.protocol==='https:'?url.href:null;
  }catch{return null;}
}
