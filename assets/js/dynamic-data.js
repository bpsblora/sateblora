/** BPS dynamic data: fetch adapter and universal table matrix builder.
 * Reference: https://webapi.bps.go.id/documentation/#/reference/tag/dynamic-data
 * Composite cell key = vervar + var + turvar + tahun + turtahun.
 */
import { API_BASE, DOMAIN, getSessionKey } from './api.js';

const nf = new Intl.NumberFormat('id-ID', {maximumFractionDigits:9});
const cache = new Map();
const string = value => String(value ?? '').trim();
const safeId = value => { const v = string(value); if (!/^\d+$/.test(v)) throw new Error('ID variabel/periode tidak valid.'); return v; };
const label = (entry, fallback) => string(entry?.label ?? entry?.title ?? entry?.name ?? entry?.nama ?? entry?.tahun ?? entry?.th ?? fallback);
const id = (entry, fallback) => string(entry?.val ?? entry?.var_id ?? entry?.th_id ?? entry?.id ?? entry?.kode ?? fallback);

export function dynamicUrl(model, {variableId,periodId,page} = {}) {
  const key = getSessionKey();
  if (!key) throw new Error('API key BPS dibutuhkan. Isi BPS_API_KEY di assets/js/config.js untuk memuat data.');
  if (!['var','th','data'].includes(model)) throw new Error('Model data dinamis tidak dikenal.');
  const path = ['list','model',model,'lang','ind','domain',DOMAIN];
  if(variableId !== undefined) path.push('var', safeId(variableId));
  if(periodId !== undefined) path.push('th',safeId(periodId));
  path.push('key', encodeURIComponent(key));
  const url = new URL(`${API_BASE}/${path.join('/')}/`);
  if(page)url.searchParams.set('page', String(page));
  return url;
}
async function getJSON(url){
  const cacheKey=url.toString();
  if(cache.has(cacheKey))return cache.get(cacheKey);
  const request=(async()=>{
    let res;
    try{res=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(20000)});}
    catch(error){throw new Error(error.name==='TimeoutError'?'API BPS tidak merespons dalam 20 detik.':'Koneksi BPS gagal. Periksa jaringan atau izin CORS.');}
    if(!res.ok)throw new Error(`Web API BPS mengembalikan HTTP ${res.status}. Periksa key, ID variabel, dan periode.`);
    let data;
    try{data=await res.json();}catch{throw new Error('Respons tabel dinamis bukan JSON valid.');}
    if(data?.status && String(data.status).toUpperCase()!=='OK')throw new Error(`Web API BPS: ${string(data.message || data.status).slice(0,160)}`);
    return data;
  })();
  cache.set(cacheKey,request);
  try{return await request;}catch(err){cache.delete(cacheKey);throw err;}
}
export function clearDynamicCache(){cache.clear();}

/** Handles both [pagination, rows] and raw list shapes returned by BPS. */
export function extractList(payload){
  const data=payload?.data;
  if(Array.isArray(data)){
    if(Array.isArray(data[1]))return {meta:data[0]||{},items:data[1]};
    if(data.length && data.every(e=>typeof e==='object' && e!==null && !Array.isArray(e)))return {meta:{},items:data};
  }
  if(Array.isArray(payload?.items))return {meta:payload,items:payload.items};
  if(data && typeof data==='object'){
    const rows=data.result||data.items||data.list||data.records;
    if(Array.isArray(rows))return {meta:data,items:rows};
  }
  return {meta:{},items:[]};
}
export function parseVariables(payload){
  const {meta,items}=extractList(payload);
  const variables=items.map(entry=>({id:id(entry),name:label(entry,'Variabel tanpa nama'),unit:string(entry?.unit || entry?.satuan),subject:string(entry?.subj || entry?.subject || entry?.subj_name)})).filter(e=>/^\d+$/.test(e.id));
  const total=Number(meta.total ?? meta.jml_data ?? meta.totalitem ?? variables.length);
  const pages=Number(meta.pages ?? meta.total_page ?? 0);
  return {items:variables,total:Number.isFinite(total)?total:variables.length,pages:Number.isFinite(pages)?pages:0};
}
export function parsePeriods(payload){
  const {items}=extractList(payload);
  return items.map(entry=>({id:id(entry),name:label(entry,id(entry))})).filter(e=>/^\d+$/.test(e.id));
}
export async function fetchVariables(page=1){return parseVariables(await getJSON(dynamicUrl('var',{page})));}
export async function fetchPeriods(variableId){return parsePeriods(await getJSON(dynamicUrl('th',{variableId})));}
export async function fetchTable(variableId,periodId){return getJSON(dynamicUrl('data',{variableId,periodId}));}

function extractTable(payload){
  const shape=object=>object && typeof object==='object' && !Array.isArray(object) && ('datacontent' in object || 'tahun' in object && 'vervar' in object);
  if(shape(payload))return payload;
  if(shape(payload?.data))return payload.data;
  if(Array.isArray(payload?.data)){
    for (const item of payload.data){if(shape(item))return item;if(Array.isArray(item)){for(const sub of item){if(shape(sub))return sub;}}}
  }
  throw new Error('Format respons BPS tidak memiliki dimensi tabel dinamis (vervar/tahun/datacontent).');
}
function entries(raw, defaultLabel){
  if(!Array.isArray(raw) || !raw.length)return [{val:'0',label:defaultLabel,unit:''}];
  return raw.filter(e=>e && typeof e==='object').map(e=>({val:id(e,'0'),label:label(e,defaultLabel),unit:string(e.unit||e.satuan),decimal:e.decimal}));
}
/** Pure transformation; never infer data missing from the API. */
export function toMatrix(payload,{fallbackTitle='Tabel Dinamis',maxRows=250,maxColumns=100}={}){
  const data=extractTable(payload);
  const regions=entries(data.vervar,data.labelvervar || 'Kategori');
  const variables=entries(data.var,'Indikator');
  const derivatives=entries(data.turvar,'Total');
  const years=entries(data.tahun,'Periode');
  const subYears=entries(data.turtahun,'Tahunan');
  const content=data.datacontent;
  if(!content || typeof content!=='object' || Array.isArray(content))throw new Error('Datacontent tidak tersedia atau bukan objek pasangan kunci-nilai.');
  const rawRows=regions.flatMap(region=>variables.map(variable=>({region,variable,label:regions.length===1 && variables.length>1?variable.label:regions.length>1 && variables.length>1?`${region.label} — ${variable.label}`:region.label})));
  const rawColumns=years.flatMap(year=>subYears.flatMap(subYear=>derivatives.map(derived=>({year,subYear,derived}))));
  const rows=rawRows.slice(0,maxRows);
  const columns=rawColumns.slice(0,maxColumns);
  const key = (r,v,d,y,s) => `${r.val}${v.val}${d.val}${y.val}${s.val}`;
  const lookup=(row,col)=>{
    const k=key(row.region,row.variable,col.derived,col.year,col.subYear);
    return Object.hasOwn(content,k)?content[k]:null;
  };
  const tableRows=rows.map(row=>({key:`${row.region.val}\u0000${row.variable.val}`,label:row.label,values:columns.map(column=>lookup(row,column))}));
  const matched=tableRows.reduce((n,r)=>n+r.values.filter(v=>v!==null).length,0);
  const title=string(data.var?.[0]?.label || data.title || fallbackTitle);
  const unit=string(data.var?.[0]?.unit||data.var?.[0]?.satuan);
  return {title,unit,rowLabel:string(data.labelvervar || (variables.length>1 && regions.length===1?'Indikator':'Wilayah / kategori')),
    years,subYears,derivatives,rows:tableRows,columns,
    multiSubYear:subYears.length>1,multiDerived:derivatives.length>1,
    matched,totalRows:rawRows.length,totalColumns:rawColumns.length,
    truncated:rawRows.length>maxRows||rawColumns.length>maxColumns,
    note:string(data.var?.[0]?.note||data.metadata?.note||''),
    updatedAt:string(data.last_update||data.lastupdate||''),
    codes:{years:years.map(e=>e.val)} };
}
export function displayValue(value){
  if(value===null || value===undefined || value==='')return '—';
  if(typeof value==='number' && Number.isFinite(value))return nf.format(value);
  if(typeof value==='string'){
    const v=value.trim();
    // Some BPS values are flags such as '-' or '...'. Keep verbatim.
    if(/^-?\d+(?:\.\d+)?$/.test(v))return nf.format(Number(v));
    return v||'—';
  }
  return string(value) || '—';
}
/** Create a safe DOM table with semantic hierarchical headers and sticky first column. */
export function buildTableElement(doc,matrix){
  const table=doc.createElement('table');table.className='bps-dynamic-table';
  const caption=doc.createElement('caption');caption.className='sr-only';caption.textContent=matrix.title;table.append(caption);
  const header=doc.createElement('thead');
  const levels=1+Number(matrix.multiSubYear)+Number(matrix.multiDerived);
  const rows=Array.from({length:levels},()=>doc.createElement('tr'));
  const first=doc.createElement('th');first.scope='col';first.rowSpan=levels;first.className='dynamic-label-head';first.textContent=matrix.rowLabel;rows[0].append(first);
  // Header colspan based on displayed columns (correct when maxColumns truncates a group).
  const groupBy=(getKey,getText,targetRow)=>{
    let offset=0;
    while(offset<matrix.columns.length){
      const key=getKey(matrix.columns[offset]);let end=offset+1;
      while(end<matrix.columns.length && getKey(matrix.columns[end])===key)end++;
      const th=doc.createElement('th');th.scope=(end-offset>1?'colgroup':'col');th.colSpan=end-offset;th.textContent=getText(matrix.columns[offset]);rows[targetRow].append(th);offset=end;
    }
  };
  groupBy(c=>c.year.val,c=>c.year.label,0);
  let rowIndex=1;
  if(matrix.multiSubYear){groupBy(c=>`${c.year.val}\u0000${c.subYear.val}`,c=>c.subYear.label,rowIndex++);}
  if(matrix.multiDerived){groupBy(c=>`${c.year.val}\u0000${c.subYear.val}\u0000${c.derived.val}`,c=>c.derived.label,rowIndex++);}
  for(const r of rows)header.append(r);table.append(header);
  const body=doc.createElement('tbody');
  for(const record of matrix.rows){
    const tr=doc.createElement('tr');const labelCell=doc.createElement('th');labelCell.scope='row';labelCell.textContent=record.label;tr.append(labelCell);
    for(const value of record.values){const td=doc.createElement('td');td.textContent=displayValue(value);if(value===null||value===undefined||value==='')td.className='dynamic-missing';tr.append(td);}
    body.append(tr);
  }
  table.append(body);return table;
}
export function matrixCSV(matrix){
  const quote=value=>{
    let s=string(value).replace(/\r?\n/g,' ');
    if(/^[=+@-]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  };
  const head=[matrix.rowLabel,...matrix.columns.map(c=>[c.year.label,matrix.multiSubYear?c.subYear.label:null,matrix.multiDerived?c.derived.label:null].filter(Boolean).join(' / '))];
  const lines=[head.map(quote).join(',')];
  for(const row of matrix.rows)lines.push([row.label,...row.values.map(v=>v===null||v===undefined?'':v)].map(quote).join(','));
  return '\uFEFF'+lines.join('\r\n');
}
