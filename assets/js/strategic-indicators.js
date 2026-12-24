// Sumber indikator strategis asli dari aplikasi Django SateBlora.
// Akses langsung CSV publik dari Google Sheets; tidak memerlukan Django atau API BPS.
export const SHEET_ID = '1MSafdFvvdyqJrRKwLFN0xqpNKIsMbBXZPz9tVjG-1-w';
export const SHEET_GID = '0';
export const SHEET_LINK = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit#gid=${SHEET_GID}`;
const SHEET_BASE = `https://docs.google.com/spreadsheets/d/${SHEET_ID}`;
export const CSV_ENDPOINTS = [
  `${SHEET_BASE}/export?gid=${SHEET_GID}&format=csv`,
  `${SHEET_BASE}/gviz/tq?tqx=out:csv&gid=${SHEET_GID}`
];

// Parse CSV RFC 4180: mendukung BOM, petik ganda, koma, dan baris baru di sel.
export function parseCSV(text) {
  const input = String(text ?? '').replace(/^\uFEFF/, '');
  const rows=[];let row=[],cell='',inQuotes=false;
  for(let i=0;i<input.length;i++){
    const ch=input[i];
    if(inQuotes){
      if(ch==='"' && input[i+1]==='"'){cell+='"';i++;}
      else if(ch==='"')inQuotes=false;
      else cell+=ch;
    }else if(ch==='"' && cell===''){inQuotes=true;}
    else if(ch===','){row.push(cell);cell='';}
    else if(ch==='\n' || ch==='\r'){
      if(ch==='\r' && input[i+1]==='\n')i++;
      row.push(cell);if(row.some(v=>v.trim()!==''))rows.push(row);
      row=[];cell='';
    }else cell+=ch;
  }
  if(inQuotes)throw new Error('Format CSV tidak lengkap (kutip tidak ditutup).');
  row.push(cell);if(row.some(v=>v.trim()!==''))rows.push(row);
  return rows;
}

const FIELDS=['indikator','tahun','nilai','satuan','icon','keterangan','linklooker'];
export function normalizeIndicators(csv){
  const rows=parseCSV(csv);
  if(!rows.length)throw new Error('Google Sheets tidak mengembalikan data CSV.');
  const headers=rows.shift().map(x=>String(x).trim().toLowerCase().replace(/^\uFEFF/,''));
  if(!FIELDS.every(field=>headers.includes(field))){
    throw new Error('Kolom Sheet tidak sesuai. Diperlukan: '+FIELDS.join(', ')+'.');
  }
  return rows.map((cells,index)=>{
    const record={};for(const field of FIELDS)record[field]=String(cells[headers.indexOf(field)]??'').trim();
    return {...record, row:index+2};
  }).filter(x=>x.indikator);
}

export function safeHttpUrl(value){
  try {const url=new URL(String(value||'').trim());
    return (url.protocol==='https:'||url.protocol==='http:')?url.href:null;
  }catch{return null;}
}
export function iconUrl(value){
  const url=safeHttpUrl(value);if(!url)return null;
  return url.replace(/^http:\/\/(docs\.google\.com|drive\.google\.com|\w+\.googleusercontent\.com)\//i,'https://$1/');
}
// Django lama mengirim linklooker sebagai markup iframe (bukan sekadar URL).
// Tidak pernah menyisipkan HTML mentah dari CSV ke DOM.
export function lookerLink(value){
  const input=String(value||'').trim();
  const match=input.match(/<iframe\b[^>]*\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
  const raw=match?(match[1]||match[2]||match[3]):input;
  const url=safeHttpUrl(raw.replace(/&amp;/gi,'&'));if(!url)return null;
  try {
    const parsed=new URL(url);
    const trusted=['lookerstudio.google.com','datastudio.google.com'].includes(parsed.hostname.toLowerCase());
    if(!trusted || parsed.protocol!=='https:')return null;
    // Direct reporting URL may be opened externally; embed only same official host.
    const embedUrl=new URL(parsed.href);
    if(/^\/reporting\//.test(embedUrl.pathname))embedUrl.pathname='/embed'+embedUrl.pathname;
    return {url:parsed.href,embed:embedUrl.href};
  }catch{return null;}
}

export async function fetchIndicators(fetchFn=fetch){
  let lastError=null;
  for(const endpoint of CSV_ENDPOINTS){
    try {
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),15000);
      let response;
      try {response=await fetchFn(endpoint,{signal:controller.signal,cache:'no-store'});}
      finally {clearTimeout(timeout);}
      if(!response.ok)throw new Error(`Google Sheets HTTP ${response.status}`);
      const text=await response.text();
      if(/^\s*<!doctype html|^\s*<html/i.test(text))throw new Error('Sheet meminta login atau belum dibagikan secara publik.');
      return normalizeIndicators(text);
    }catch(error){lastError=error;}
  }
  throw new Error(`Indikator Google Sheets tidak dapat dimuat. ${lastError?.message||'Periksa izin akses publik dan koneksi.'}`);
}
