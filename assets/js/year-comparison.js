/**
 * Gabungkan respons tabel BPS yang diminta dengan parameter year berbeda
 * menjadi SATU tabel perbandingan. Tidak menghitung ulang, menjumlah,
 * atau mengarang nilai; sel tanpa data selalu null (ditampilkan sebagai —).
 */
import {toMatrix} from './dynamic-data.js';

const str = value => String(value ?? '').trim();
const norm = value => str(value).replace(/\s+/g,' ').toLocaleLowerCase('id');
const missing = value => value === null || value === undefined || value === '';
const dimension = (val,label) => ({val:String(val),label:String(label)});
const BASE_SUB = {val:'0',label:'Tahunan'};
const BASE_DER = {val:'0',label:'Total'};

function objectRowsMatrix(rows, period, title){
  if(!Array.isArray(rows)||!rows.length||!rows.some(r=>r&&typeof r==='object'&&!Array.isArray(r)))return null;
  const data=rows.filter(r=>r&&typeof r==='object'&&!Array.isArray(r));
  const keys=[...new Set(data.flatMap(Object.keys))];
  const preferred=['kategori','category','lapangan_usaha','lapanganusaha','wilayah','nama_wilayah','kecamatan','desa','komoditas','indikator','uraian','label','nama','name','kelompok','jenis'];
  const dimKey=preferred.map(x=>keys.find(k=>norm(k).replace(/[\s-]+/g,'_')===x)).find(Boolean)
    ||keys.find(k=>data.some(r=>typeof r[k]==='string'&&!/^[-+]?\d+(?:[.,]\d+)?$/.test(r[k]))&&!/^(tahun|year|periode|unit|satuan|keterangan)$/i.test(k))
    ||null;
  const excluded=/^(id|id_tabel|kode|tahun|year|periode|unit|satuan|no|nomor|urutan)$/i;
  const metrics=keys.filter(k=>k!==dimKey&&!excluded.test(k) && data.some(r=>{
    const x=r[k];return typeof x==='number' || (typeof x==='string'&&/^[-+]?\d+(?:[.,]\d+)?$/.test(x.trim()));
  }));
  if(!metrics.length)return null;
  const columns=metrics.map(k=>({year:dimension(period.key,period.label),subYear:BASE_SUB,derived:dimension(k,k)}));
  const tableRows=data.map((r,i)=>{
    const label=dimKey?str(r[dimKey]):String(i+1);
    const rowKey=dimKey?`obj:${norm(label)}`:`obj:index:${i}`;
    return {key:rowKey,label,values:metrics.map(k=>r[k]??null)};
  });
  const matched=tableRows.reduce((n,r)=>n+r.values.filter(v=>!missing(v)).length,0);
  return {title,rowLabel:dimKey||'Kategori',unit:'',years:[dimension(period.key,period.label)],rows:tableRows,columns,
    multiSubYear:false,multiDerived:metrics.length>1,matched,totalRows:tableRows.length,totalColumns:columns.length,truncated:false};
}

function asMatrix(entry,title){
  if(entry.error || !entry.value)return null;
  if(Array.isArray(entry.value.rows))return objectRowsMatrix(entry.value.rows,entry.period,title);
  try{return toMatrix(entry.value,{fallbackTitle:title,maxRows:250,maxColumns:100});}
  catch{return null;}
}

function getPeriodColumns(matrix,period){
  if(!matrix)return [];
  const wanted=str(period.key),label=str(period.label);
  let selected=matrix.columns.map((c,index)=>({c,index})).filter(({c})=>str(c.year.val)===wanted||str(c.year.label)===label);
  if(!selected.length){
    // Beberapa endpoint `year=2025` mengembalikan kode internal 125,
    // namun hanya satu periode pada respons. Ambil kolom periode tunggal itu.
    const unique=new Set(matrix.columns.map(c=>`${c.year.val}\u0000${c.year.label}`));
    if(unique.size===1)selected=matrix.columns.map((c,index)=>({c,index}));
  }
  return selected;
}

function rowId(row,localCounts){
  const named=norm(row.label);
  // Nama kategori menjadi pengenal lintas tahun. Bila nama pada satu respons
  // berulang, gunakan kode gabungan untuk menghindari penggabungan keliru.
  return named && localCounts.get(named)===1 ? `label:${named}` : `code:${str(row.key)||named}`;
}

/**
 * @param {Array<{period:{key:string,label:string},value?:object,error?:string}>} entries
 * @returns {{matrix:object|null,available:number,missing:string[],errors:Array}}
 */
export function mergeYearlyResults(entries,{title='Tabel statistik',rowLabel='',maxRows=250,maxColumns=100}={}){
  const attempts=entries.map(entry=>({...entry,matrix:asMatrix(entry,title)}));
  const valid=attempts.filter(x=>x.matrix&&x.matrix.matched>0&&getPeriodColumns(x.matrix,x.period).length>0);
  if(!valid.length)return {matrix:null,available:0,missing:entries.map(e=>e.period.label),errors:entries.filter(e=>e.error).map(e=>({period:e.period.label,message:e.error}))};

  const reference=valid[0].matrix;
  // Gabung semua kategori: urutan dari periode pertama yang punya nilai,
  // disusul kategori tambahan dari periode lain jika ada.
  const rowMap=new Map();
  const periodData=new Map();
  const templateCols=getPeriodColumns(reference,valid[0].period);
  const fallbackShapes=templateCols.map(x=>x.c);
  for(const attempt of attempts){
    const m=attempt.matrix;
    const cols=getPeriodColumns(m,attempt.period);
    const local=new Map();
    for(const row of m?.rows||[])local.set(norm(row.label),(local.get(norm(row.label))||0)+1);
    const valueByRow=new Map();
    for(const row of m?.rows||[]){
      const id=rowId(row,local);
      if(!rowMap.has(id))rowMap.set(id,{key:id,label:row.label});
      valueByRow.set(id,row);
    }
    periodData.set(str(attempt.period.key),{m,cols,valueByRow});
  }

  const allRows=[...rowMap.values()].slice(0,maxRows);
  const allColumns=[];const extractors=[];
  for(const attempt of attempts){
    const period=attempt.period;
    const data=periodData.get(str(period.key));
    const requested=data?.cols||[];
    const source=requested.length?requested:fallbackShapes.map(c=>({c,index:-1}));
    for(const {c,index} of source){
      if(allColumns.length>=maxColumns)break;
      allColumns.push({
        year:dimension(period.key,period.label),
        subYear:c.subYear||BASE_SUB,
        derived:c.derived||BASE_DER
      });
      extractors.push({periodKey:str(period.key),colIndex:index});
    }
  }

  const rows=allRows.map(row=>({
    key:row.key,label:row.label,
    values:extractors.map(extractor=>{
      const period=periodData.get(extractor.periodKey);
      const record=period?.valueByRow.get(row.key);
      if(!record||extractor.colIndex<0)return null;
      return record.values[extractor.colIndex]??null;
    })
  }));
  const matched=rows.reduce((n,r)=>n+r.values.filter(v=>!missing(v)).length,0);
  const available=attempts.filter(attempt=>{
    const data=periodData.get(str(attempt.period.key));
    return Boolean(data?.m && data.cols.some(({index})=>data.m.rows.some(row=>!missing(row.values[index]))));
  }).length;
  const missingYears=attempts.filter(attempt=>{
    const data=periodData.get(str(attempt.period.key));
    return !data?.m || !data.cols.some(({index})=>data.m.rows.some(row=>!missing(row.values[index])));
  }).map(x=>x.period.label);
  const subYears=new Set(allColumns.map(c=>str(c.subYear.val)));
  const derivs=new Set(allColumns.map(c=>str(c.derived.val)));
  const multiSubYear=subYears.size>1;
  const multiDerived=derivs.size>1;
  const years=entries.map(e=>dimension(e.period.key,e.period.label));
  return {
    matrix:{title:reference.title||title,rowLabel:rowLabel||reference.rowLabel||'Kategori',unit:reference.unit||'',
      rows,columns:allColumns,years,subYears:reference.subYears||[],derivatives:reference.derivatives||[],
      multiSubYear,multiDerived,matched,totalRows:rowMap.size,totalColumns:allColumns.length,
      truncated:rowMap.size>maxRows||extractors.length>=maxColumns},
    available,missing:missingYears,
    errors:entries.filter(e=>e.error).map(e=>({period:e.period.label,message:e.error}))
  };
}
