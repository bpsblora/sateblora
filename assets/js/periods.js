/** Period selection for a BPS matrix. Identifiers come from API values, not guessed calendar years. */
export function sortPeriodOptions(options){
  const seen=new Set();
  return options.map(p=>({key:String(p.key),label:String(p.label)}))
    .filter(p=>{if(!p.key||seen.has(p.key))return false;seen.add(p.key);return true;})
    .sort((a,b)=>{const an=Number(a.label),bn=Number(b.label);
      if(Number.isInteger(an)&&Number.isInteger(bn))return bn-an;
      return b.label.localeCompare(a.label,'id',{numeric:true});});
}
export function defaultPeriodSelection(options,max=3){return new Set(options.slice(0,max).map(p=>p.key));}
export function selectMatrixPeriods(matrix,chosen){
  const selected=new Set([...chosen].map(String));
  const indices=matrix.columns.map((column,i)=>({column,i})).filter(x=>selected.has(String(x.column.year.val))).map(x=>x.i);
  const columns=indices.map(i=>matrix.columns[i]);
  const rows=matrix.rows.map(row=>({...row,values:indices.map(i=>row.values[i])}));
  const matched=rows.reduce((sum,row)=>sum+row.values.filter(v=>v!==null&&v!==undefined).length,0);
  const years=matrix.years.filter(y=>selected.has(String(y.val)));
  return {...matrix,years,columns,rows,matched,totalColumns:columns.length};
}

/**
 * v8 compatibility: for some CSA dynamic tables BPS returns metadata only when
 * `year` is absent (tahun: [], datacontent: []). Those tables can still return
 * data when `year=2025`, etc. These are candidate calendar years to REQUEST,
 * not a claim that each period exists. The UI validates each request.
 */
export function fallbackYearCandidates(latest=new Date().getFullYear(), count=8){
  const n=Math.max(1,Math.min(15,Math.floor(Number(count)||8)));
  const y=Math.floor(Number(latest));
  if(!Number.isInteger(y)||y<1900||y>2200)throw new Error('Tahun referensi tidak valid.');
  return Array.from({length:n},(_,i)=>y-i);
}
/** Find the first year with actual numeric/tabular data, like the working v8. */
export async function probeFirstYear(years,fetchForYear,hasData,{isCancelled=()=>false,onResult=()=>{}}={}){
  for(const year of years){
    if(isCancelled())return {cancelled:true,year:null};
    try{
      const result=await fetchForYear(year);
      if(isCancelled())return {cancelled:true,year:null};
      const ok=Boolean(hasData(result));
      onResult(year,result,ok);
      if(ok)return {cancelled:false,year,result};
    }catch(error){
      if(isCancelled())return {cancelled:true,year:null};
      // Authentication failures are not a missing year; don't retry them 8 times.
      if(/\b(401|403)\b|API key|key tidak valid/i.test(String(error?.message||error)))throw error;
      onResult(year,null,false,error);
    }
  }
  return {cancelled:false,year:null};
}
