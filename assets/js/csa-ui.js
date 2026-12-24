/** SPA CSA browser: categories -> subjects -> tables -> actual detail. */
import {GROUPS,getSimdasi,simdasiRows,yearsOf,getCSA,getAllCategories,getAllSubjects,unpackList,csaTable,unwrapDetail,clearCSA,BPS_SUBJECT_LINK} from './csa-data.js?v=20261113-11';
import {toMatrix,buildTableElement,matrixCSV} from './dynamic-data.js';
import {mergeYearlyResults} from './year-comparison.js';
import {selectMatrixPeriods,sortPeriodOptions,defaultPeriodSelection,fallbackYearCandidates,probeFirstYear} from './periods.js';
import {safeExternalUrl} from './api.js';

const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sourceLabel=s=>s==='1'?'Tabel statis':s==='2'?'Tabel dinamis':s==='3'?'SIMDASI':'Tabel statistik';
const metadata=detail=>String(detail?.updt_date||detail?.date||detail?.last_update||'');
const docUrl=subjectId=>BPS_SUBJECT_LINK(subjectId);
function downloadCSV(matrix,name){const file=new Blob([matrixCSV(matrix)],{type:'text/csv;charset=utf-8'}),u=URL.createObjectURL(file),a=document.createElement('a');a.href=u;a.download=`satudata-blora-${String(name).replace(/[^a-z0-9_-]+/gi,'-').slice(0,52)}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(u),1800);}
function safeHTMLTable(html){
  const parsed=new DOMParser().parseFromString(String(html||''),'text/html');const source=parsed.querySelector('table');if(!source)return null;
  const table=document.createElement('table');table.className='bps-dynamic-table';
  for(const sourceRow of [...source.querySelectorAll('tr')].slice(0,250)){
    const tr=document.createElement('tr');
    for(const src of [...sourceRow.children].filter(c=>['TD','TH'].includes(c.tagName)).slice(0,100)){
      const cell=document.createElement(src.tagName.toLowerCase());cell.textContent=src.textContent?.trim()||'—';
      cell.colSpan=Math.max(1,Math.min(100,Number(src.getAttribute('colspan')||1)));cell.rowSpan=Math.max(1,Math.min(250,Number(src.getAttribute('rowspan')||1)));tr.append(cell);
    }table.append(tr);
  }
  return table;
}

export function setupCSAUI({onError}={}){
  const panel=$('csaPanel'), cards=$('csaCards'), crumbs=$('csaCrumbs'), heading=$('csaHeading'), count=$('csaCount'), msg=$('csaMessage');
  const tools=$('csaTools'),input=$('csaSearch'),more=$('csaMore'),retry=$('csaRetry');
  const detail=$('csaDetail'),detailTitle=$('csaDetailTitle'),detailMeta=$('csaDetailMeta'),detailBody=$('csaDetailBody'),detailNote=$('csaDetailNote'),csv=$('csaCSV');
  const catalog=$('catalogList'),footer=$('loadMoreButton').closest('.catalog-footer');
  const dialog=$('csaDialog'),periodPicker=$('csaPeriodPicker'),periodOptions=$('csaPeriodOptions'),periodCount=$('csaPeriodCount');
  const periodAll=$('csaPeriodAll'),periodLatest=$('csaPeriodLatest');
  let periodChoices=[], selectedPeriodKeys=new Set(), baseValue=null, baseMatrix=null, currentTable=null, periodResults=new Map(),periodRenderVersion=0,periodsAreCandidates=false;
  let step='groups',group=null,subject=null,items=[],categories=[],subjectsCache=new Map(),sourceFilter='all',page=0,pages=1,busy=false,query='',seq=0,matrix=null;
  function setMessage(value){msg.textContent=value;msg.hidden=!value;}
  function resetDetail(){
    periodRenderVersion++;matrix=null;baseMatrix=null;baseValue=null;currentTable=null;periodChoices=[];periodsAreCandidates=false;selectedPeriodKeys.clear();periodResults.clear();
    periodPicker.hidden=true;periodOptions.replaceChildren();detail.hidden=true;detailBody.replaceChildren();csv.hidden=true;
    if(dialog.open)dialog.close();
  }
  function clearActions(){retry.hidden=true;more.hidden=true;more.disabled=false;}
  function errorState(e){const m=e?.message||String(e);setMessage(m);retry.hidden=false;onError?.(m);}
  function reset(){seq++;step='groups';group=null;subject=null;items=[];categories=[];subjectsCache.clear();page=0;pages=1;busy=false;query='';clearCSA();resetDetail();input.value='';renderGroups();}
  function updateCrumbs(){
    const arr=['<button type="button" data-csa-home>Semua kategori</button>'];
    if(group)arr.push(`<span>›</span><button type="button" data-csa-group="${group.key}">${esc(group.name)}</button>`);
    if(subject)arr.push(`<span>›</span><button type="button" data-csa-subject="${esc(subject.id)}">${esc(subject.name)}</button>`);
    if(step==='detail')arr.push('<span>›</span><strong>Detail tabel</strong>');
    crumbs.innerHTML=arr.join('');
  }
  function renderGroups(){step='groups';group=null;subject=null;items=[];resetDetail();clearActions();tools.hidden=true;
    heading.textContent='Pilih kelompok statistik';count.textContent='3 kategori';cards.className='csa-cards';
    cards.innerHTML=GROUPS.map(g=>`<button class="csa-card" type="button" data-csa-group="${g.key}"><span class="csa-card-icon" aria-hidden="true">${esc(g.icon)}</span><strong>${esc(g.name)}</strong><span>${esc(g.desc)}</span><b aria-hidden="true">›</b></button>`).join('');
    setMessage(categories.length?'Pilih kategori untuk melihat daftar subjek resmi BPS.':'Pilih kategori. Daftar subjek akan diambil dari Web API BPS.');updateCrumbs();
  }
  async function ensureCategories(){
    if(categories.length)return categories;
    categories=await getAllCategories();return categories;
  }
  async function openGroup(key){
    const wanted=GROUPS.find(g=>g.key===key);if(!wanted)return;
    const token=++seq;busy=false;group=wanted;subject=null;step='subjects';items=[];resetDetail();clearActions();tools.hidden=false;query='';input.value='';
    heading.textContent=wanted.name;count.textContent='Subjek BPS';cards.className='csa-list';cards.innerHTML='<div class="list-skeleton"></div><div class="list-skeleton"></div>';setMessage('Memuat subjek berdasarkan klasifikasi CSA BPS…');updateCrumbs();
    try{
      const cat=await ensureCategories();if(token!==seq)return;
      const match=cat.find(c=>c.key===key);if(!match)throw new Error(`Kategori ${wanted.name} belum dapat dipetakan pada respons subcatcsa BPS. Periksa format API atau coba kembali.`);
      if(!subjectsCache.has(key))subjectsCache.set(key,await getAllSubjects(match.id));
      if(token!==seq)return;
      items=subjectsCache.get(key);renderSubjects();
    }catch(e){if(token!==seq)return;cards.replaceChildren();errorState(e);}
  }
  function renderSubjects(){
    const filtered=items.filter(s=>s.name.toLocaleLowerCase('id').includes(query.toLocaleLowerCase('id')));
    heading.textContent=group.name;count.textContent=`${filtered.length} dari ${items.length} subjek`;
    cards.className='csa-list';cards.innerHTML=filtered.map(s=>`<button class="csa-line" type="button" data-csa-subject="${esc(s.id)}"><span class="csa-line-mark">◈</span><span class="csa-line-text"><strong>${esc(s.name)}</strong>${s.desc?`<small>${esc(s.desc)}</small>`:''}${s.tableCount!==null?`<small>${s.tableCount} tabel tercatat oleh BPS</small>`:''}</span><span class="csa-line-chevron">›</span></button>`).join('');
    setMessage(filtered.length?'Pilih subjek untuk menampilkan daftar tabel.':query?'Tidak ada subjek yang cocok. Hapus kata kunci pencarian untuk melihat semua subjek.':'BPS belum mengembalikan subjek untuk kategori ini.');clearActions();
  }
  async function openSubject(id,append=false){
    const wanted=(subjectsCache.get(group?.key)||[]).find(x=>x.id===id);if(!wanted)return;
    const token=++seq;busy=false;subject=wanted;step='tables';resetDetail();clearActions();tools.hidden=false;query='';input.value='';
    if(!append){page=0;pages=1;items=[];cards.innerHTML='<div class="list-skeleton"></div>';}
    heading.textContent=wanted.name;cards.className='csa-list';count.textContent='Memuat tabel';setMessage('Memuat daftar tabel statistik menurut subjek…');updateCrumbs();
    await loadTables(false,token);
  }
  async function loadTables(append=false,token=++seq){
    if(busy)return;busy=true;more.disabled=true;
    const next=append?page+1:1;
    if(!append)items=[];
    try{
      const payload=await getCSA('tablestatistic',{subject:subject.id,page:next,perpage:20});if(token!==seq)return;
      const result=unpackList(payload);page=next;pages=result.pages;
      const nextItems=result.items.map(csaTable).filter(x=>x.id);
      const seen=new Set(items.map(x=>x.id));for(const item of nextItems)if(!seen.has(item.id)){seen.add(item.id);items.push(item);}
      renderTables();
    }catch(e){if(token===seq)errorState(e);}
    finally{if(token===seq){busy=false;more.disabled=false;}}
  }
  function renderTables(){
    const filtered=items.filter(x=>(sourceFilter==='all'||x.source===sourceFilter)&&x.title.toLocaleLowerCase('id').includes(query.toLocaleLowerCase('id')));
    heading.textContent=subject.name;count.textContent=`${filtered.length} tabel ditampilkan`;
    cards.className='csa-list';cards.innerHTML=filtered.map(x=>`<button class="csa-line" type="button" data-csa-table="${esc(x.id)}"><span class="csa-line-mark">▤</span><span class="csa-line-text"><strong>${esc(x.title)}</strong><small>${esc(sourceLabel(x.source))}${x.updated?' · '+esc(x.updated):''}</small></span><span class="csa-line-chevron">›</span></button>`).join('');
    more.hidden=page>=pages;retry.hidden=true;
    setMessage(filtered.length?'Pilih judul untuk melihat tabel atau mengunduh data sumber.':sourceFilter==='2'?'Belum ada tabel bersumber dinamis pada halaman ini. Gunakan Muat halaman berikutnya atau pilih subjek lain.':'Belum ada tabel untuk subjek/pencarian ini.');
  }
  const objTable=rows=>{const cols=[...new Set(rows.slice(0,250).flatMap(r=>Object.keys(r||{})))].slice(0,30);const table=document.createElement('table');table.className='bps-dynamic-table';
    const head=table.createTHead().insertRow();for(const c of cols){const th=document.createElement('th');th.scope='col';th.textContent=c;head.append(th);}
    const body=table.createTBody();for(const r of rows.slice(0,250)){const tr=body.insertRow();for(const c of cols){const v=r?.[c];tr.insertCell().textContent=v&&typeof v==='object'?JSON.stringify(v):String(v??'—');}}return table;};
  const wrap=el=>{const d=document.createElement('div');d.className='dynamic-scroll';d.tabIndex=0;d.append(el);return d;};
  const usable=v=>{if(v?.rows)return v.rows.length>0;const dc=v?.datacontent;if(dc&&typeof dc==='object'&&Object.keys(dc).length){try{return toMatrix(v,{}).matched>0;}catch{return false;}}return typeof v?.table==='string'&&v.table.includes('<table');};
  async function fetchValue(w,year){
    if(w.source==='3'){const p=await getSimdasi(25,{tahun:year,idTabel:w.id});return {value:{rows:simdasiRows(p)},raw:p};}
    const p=await getCSA('tablestatistic',{id:w.id,year});return {value:unwrapDetail(p),raw:p};
  }
  // Periode dari metadata API dipakai apa adanya. Jika metadata kosong, v8
  // mencoba request berdasarkan tahun kalender; ini adalah kandidat, bukan
  // deklarasi tahun tersedia sampai respons berisi nilai statistik.
  function setPeriodChoices(options,{initialYear=null,candidates=false}={}){
    periodChoices=sortPeriodOptions(options);
    periodsAreCandidates=candidates;
    selectedPeriodKeys=initialYear!==null?new Set([String(initialYear)]):defaultPeriodSelection(periodChoices,3);
    drawPeriods();
  }
  function drawPeriods(){
    periodPicker.hidden=periodChoices.length===0;
    periodOptions.replaceChildren();
    for(const period of periodChoices){
      const label=document.createElement('label');label.className='csa-period-chip';
      const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.value=period.key;
      checkbox.checked=selectedPeriodKeys.has(period.key);
      checkbox.dataset.period=period.key;
      const text=document.createElement('span');text.textContent=period.label;
      label.append(checkbox,text);periodOptions.append(label);
    }
    periodCount.textContent=periodChoices.length?`${selectedPeriodKeys.size} dari ${periodChoices.length} periode dipilih${periodsAreCandidates?' · Tahun dicoba ke API BPS saat dipilih':''}`:'';
  }
  function metaAndLinks(value,w){
    const meta=document.createElement('div');meta.className='csa-metadata-list';
    const row=(label,value)=>{if(value===undefined||value===null||String(value)==='')return;
      const box=document.createElement('div');const strong=document.createElement('strong');strong.textContent=label;
      const span=document.createElement('span');span.textContent=String(value);box.append(strong,span);meta.append(box);};
    row('Sumber',sourceLabel(w.source));row('Satuan',value?.var?.[0]?.unit||value?.unit);
    row('Indikator',value?.var?.[0]?.label);row('Kategori',value?.labelvervar);
    row('Banyak kategori',Array.isArray(value?.vervar)?`${value.vervar.length} kategori`:null);
    row('Terakhir diperbarui',metadata(value)||w.updated);
    if(meta.children.length)detailBody.append(meta);
    const related=Array.isArray(value?.related)?value.related:[];
    if(related.length){const block=document.createElement('div');block.className='csa-related';
      const h=document.createElement('h3');h.textContent='Tabel terkait dari BPS';block.append(h);
      for(const rel of related.slice(0,12)){
        const url=safeExternalUrl(rel.url);if(!url)continue;
        const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.textContent=rel.title||'Tabel terkait';block.append(a);
      }detailBody.append(block);
    }
    const excel=safeExternalUrl(value?.excel||w.excel);
    if(excel){const a=document.createElement('a');a.className='csa-source-link';a.href=excel;a.target='_blank';a.rel='noopener noreferrer';a.textContent='Buka / unduh Excel dari BPS';detailBody.append(a);}
    const src=document.createElement('a');src.className='csa-source-link subtle';
    src.href=docUrl(subject.id);src.target='_blank';src.rel='noopener noreferrer';src.textContent='Buka subjek di situs resmi BPS';detailBody.append(src);
  }
  function tableBlock(mat,label=''){
    const section=document.createElement('section');section.className='csa-matrix-section';
    if(label){const h=document.createElement('h3');h.textContent=`Periode ${label}`;section.append(h);}
    section.append(wrap(buildTableElement(document,mat)));return section;
  }
  function displayBasic(w,value){
    detailBody.replaceChildren();csv.hidden=true;matrix=null;let displayed=false;
    if(Array.isArray(value.rows)&&value.rows.length){detailBody.append(wrap(objTable(value.rows)));displayed=true;}
    else if(typeof value.table==='string'){const t=safeHTMLTable(value.table);if(t){detailBody.append(wrap(t));displayed=true;}}
    if(!displayed){const p=document.createElement('p');p.className='csa-empty-detail';p.textContent='BPS mengirim metadata tabel, tetapi tidak mengirim nilai statistik untuk ditampilkan pada respons ini.';detailBody.append(p);}
    metaAndLinks(value,w);
    detailNote.textContent='Layanan ini menggunakan API Badan Pusat Statistik (BPS).';
  }
  function displayMatrix(w){
    if(!baseMatrix)return displayBasic(w,baseValue||{});
    const filtered=selectMatrixPeriods(baseMatrix,selectedPeriodKeys);
    detailBody.replaceChildren();matrix=filtered;csv.hidden=!filtered.columns.length||!filtered.matched;
    if(!filtered.columns.length){const p=document.createElement('p');p.className='csa-empty-detail';p.textContent='Pilih minimal satu periode untuk menampilkan tabel.';detailBody.append(p);}
    else if(filtered.matched){detailBody.append(tableBlock(filtered));}
    else{const p=document.createElement('p');p.className='csa-empty-detail';p.textContent='Tidak ada angka untuk kombinasi periode yang dipilih pada respons BPS.';detailBody.append(p);}
    metaAndLinks(baseValue,w);
    detailMeta.textContent=`${sourceLabel(w.source)} · ${filtered.totalRows} kategori × ${filtered.columns.length} kolom${baseMatrix.unit?' · '+baseMatrix.unit:''}`;
    detailNote.textContent=filtered.truncated?'Pratinjau dibatasi 250 baris dan 100 kolom demi kinerja.':'';
  }
  async function displayPerYear(w,token,renderVersion){
    const periods=periodChoices.filter(x=>selectedPeriodKeys.has(x.key));
    detailBody.replaceChildren();csv.hidden=true;matrix=null;
    if(!periods.length){const p=document.createElement('p');p.className='csa-empty-detail';p.textContent='Pilih minimal satu periode.';detailBody.append(p);return;}
    const loading=document.createElement('p');loading.className='csa-empty-detail';loading.textContent='Mengambil data '+periods.length+' periode dari BPS…';detailBody.append(loading);
    const results=[];
    // Maksimal 6 periode/request dalam sekali tampilan; klik "Semua" tetap dapat menandai periode lain,
    // tetapi proses pemuatan dibatasi agar tidak membebani Web API BPS.
    for(const period of periods.slice(0,6)){
      try{
        if(!periodResults.has(period.key)){
          const value=(await fetchValue(w,Number(period.key))).value;
          if(token!==seq||renderVersion!==periodRenderVersion||!dialog.open)return;
          periodResults.set(period.key,value);
        }
        results.push({period,value:periodResults.get(period.key)});
      }catch(e){results.push({period,error:e.message});}
    }
    if(token!==seq||renderVersion!==periodRenderVersion||!dialog.open)return;
    detailBody.replaceChildren();
    const merged=mergeYearlyResults(results,{title:w.title,rowLabel:'Kategori',maxRows:250,maxColumns:100});
    matrix=merged.matrix;
    csv.hidden=!matrix||!matrix.matched;
    if(matrix?.matched){
      // Perbandingan langsung: SATU judul kategori dan N kolom tahun.
      detailBody.append(tableBlock(matrix));
      detailMeta.textContent=`${sourceLabel(w.source)} · ${matrix.totalRows} kategori × ${matrix.columns.length} kolom${matrix.unit?' · '+matrix.unit:''}`;
    }else{
      const p=document.createElement('p');p.className='csa-empty-detail';
      p.textContent='Belum ada nilai statistik pada periode yang dipilih. Coba tahun lain atau buka sumber resmi BPS.';
      detailBody.append(p);
    }
    if(merged.missing.length){
      const p=document.createElement('p');p.className='csa-empty-detail';
      p.textContent=`Data tidak tersedia untuk ${merged.missing.join(', ')}; selnya ditampilkan sebagai tanda —.`;
      detailBody.append(p);
    }
    if(periods.length>6){
      const p=document.createElement('p');p.className='csa-empty-detail';
      p.textContent='Agar akses API tetap ringan, maksimal enam periode ditampilkan sekaligus. Kurangi pilihan untuk melihat periode lainnya.';
      detailBody.append(p);
    }
    metaAndLinks(baseValue||{},w);
    detailNote.textContent=`${merged.available} dari ${results.length} periode memiliki nilai statistik.${matrix?.truncated?' Pratinjau dibatasi 250 kategori dan 100 kolom.':''}`;
  }
  async function refreshDetail(w,token){
    const renderVersion=++periodRenderVersion;
    drawPeriods();
    if(baseMatrix&&baseMatrix.matched){displayMatrix(w);return;}
    if(periodChoices.length&&selectedPeriodKeys.size){await displayPerYear(w,token,renderVersion);return;}
    displayBasic(w,baseValue||{});
    if(!periodChoices.length){
      const hint=document.createElement('p');hint.className='csa-empty-detail';
      hint.textContent='BPS belum menyediakan periode untuk tabel ini. Coba tabel terkait atau halaman resmi BPS.';
      detailBody.prepend(hint);
    }
  }
  async function openTable(id){
    const wanted=items.find(x=>x.id===id);if(!wanted)return;
    const token=++seq;resetDetail();currentTable=wanted;
    detail.hidden=false;detailTitle.textContent=wanted.title;
    detailMeta.textContent=`${sourceLabel(wanted.source)} · BPS Kabupaten Blora`;
    detailBody.textContent='Memuat detail tabel dari Web API BPS…';detailNote.textContent='';
    dialog.showModal();
    try{
      let result, periods=[];
      if(wanted.source==='3'){
        const metadataPayload=await getSimdasi(23);
        if(token!==seq||!dialog.open)return;
        const available=simdasiRows(metadataPayload).find(row=>String(row.id_tabel)===wanted.id);
        periods=(available?.ketersediaan_tahun||[]).map(x=>({key:String(x),label:String(x)}));
        baseValue={last_update:wanted.updated,related:[],unit:available?.satuan};
      }else{
        result=await fetchValue(wanted);
        if(token!==seq||!dialog.open)return;
        baseValue=result.value;
        if(baseValue?.datacontent && typeof baseValue.datacontent==='object'&&!Array.isArray(baseValue.datacontent)){
          try{baseMatrix=toMatrix(baseValue,{fallbackTitle:wanted.title});}catch{baseMatrix=null;}
        }
        if(baseMatrix?.matched)periods=baseMatrix.years.map(y=>({key:String(y.val),label:String(y.label)}));
        else periods=yearsOf(baseValue).map(y=>({key:String(y),label:String(y)}));
      }
      // REGRESI v9: tabel PDRB ADHB tidak memiliki tahun maupun datacontent
      // dalam respons pertama. v8 tetap bisa menampilkan nilainya karena
      // mencoba ulang dengan ?year=YYYY. Pulihkan perilaku itu untuk tabel
      // dinamis (source 2 atau source kosong) tanpa kehilangan multi-select.
      let firstValidYear=null,usingCandidateYears=false;
      if(!periods.length && (wanted.source==='2'||wanted.source==='') ){
        usingCandidateYears=true;
        const candidates=fallbackYearCandidates(new Date().getFullYear(),8);
        detailBody.textContent='Mencari periode yang memiliki data seperti versi sebelumnya…';
        const check=await probeFirstYear(
          candidates,
          async year=>(await fetchValue(wanted,year)).value,
          usable,
          {isCancelled:()=>token!==seq||!dialog.open,
           onResult:(year,value)=>{if(value)periodResults.set(String(year),value);}}
        );
        if(check.cancelled||token!==seq||!dialog.open)return;
        firstValidYear=check.year;
        // Daftar ini adalah kandidat tahun untuk request `year`, bukan klaim
        // bahwa semua tahun tersedia di BPS. Tahun tanpa data diberi pesan.
        periods=candidates.map(year=>({key:String(year),label:String(year)}));
      }
      setPeriodChoices(periods,{initialYear:firstValidYear,candidates:usingCandidateYears});
      // Bila tidak ditemukan dalam rentang awal, tetap sediakan kandidat untuk
      // dicoba sendiri tanpa menyatakan bahwa angka tersedia.
      if(usingCandidateYears && firstValidYear===null && periods.length){
        selectedPeriodKeys.clear();drawPeriods();
        detailBody.textContent='Belum ditemukan data dalam delapan tahun terakhir. Pilih tahun untuk mencoba request ke BPS, atau buka tabel resmi.';
        metaAndLinks(baseValue||{},wanted);
        return;
      }
      await refreshDetail(wanted,token);
    }catch(e){if(token!==seq||!dialog.open)return;detailBody.textContent=e.message;errorState(e);}
  }
  function activate(filter='all'){
    sourceFilter='all';panel.hidden=false;catalog.hidden=true;footer.hidden=true;
    $('catalogNotice').hidden=true;$('catalogCount').textContent='Tabel statistik';
    if(!categories.length&&step==='groups')renderGroups();
  }
  function deactivate(){seq++;resetDetail();panel.hidden=true;catalog.hidden=false;footer.hidden=false;}
  function filter(keyword){query=String(keyword||'').trim();input.value=query;if(step==='subjects')renderSubjects();if(step==='tables')renderTables();}
  function setYear(year){/* Periode tabel dipilih langsung di modal tabel; tidak mengikuti filter tahun publikasi. */}
  cards.addEventListener('click',event=>{
    const g=event.target.closest('[data-csa-group]');if(g){openGroup(g.dataset.csaGroup);return;}
    const s=event.target.closest('[data-csa-subject]');if(s){openSubject(s.dataset.csaSubject);return;}
    const t=event.target.closest('[data-csa-table]');if(t)openTable(t.dataset.csaTable);
  });
  crumbs.addEventListener('click',event=>{
    if(event.target.closest('[data-csa-home]')){seq++;renderGroups();return;}
    const g=event.target.closest('[data-csa-group]');if(g){openGroup(g.dataset.csaGroup);return;}
    const s=event.target.closest('[data-csa-subject]');if(s){step='tables';seq++;resetDetail();tools.hidden=false;renderTables();updateCrumbs();}
  });
  input.addEventListener('input',()=>filter(input.value));
  more.addEventListener('click',()=>loadTables(true));
  retry.addEventListener('click',()=>{if(step==='subjects')openGroup(group.key);else if(step==='tables')loadTables(false);else if(step==='detail'){step='tables';renderTables();}});
  periodOptions.addEventListener('change',event=>{
    const input=event.target.closest('input[data-period]');if(!input)return;
    if(input.checked)selectedPeriodKeys.add(input.dataset.period);else selectedPeriodKeys.delete(input.dataset.period);
    if(currentTable)refreshDetail(currentTable,seq);
  });
  periodAll.addEventListener('click',()=>{selectedPeriodKeys=new Set(periodChoices.map(x=>x.key));if(currentTable)refreshDetail(currentTable,seq);});
  periodLatest.addEventListener('click',()=>{selectedPeriodKeys=defaultPeriodSelection(periodChoices,3);if(currentTable)refreshDetail(currentTable,seq);});
  const closeDialog=()=>{seq++;resetDetail();};
  $('csaDialogClose').addEventListener('click',closeDialog);
  $('csaDialogDone').addEventListener('click',closeDialog);
  dialog.addEventListener('close',()=>{if(currentTable){seq++;resetDetail();}});
  dialog.addEventListener('click',event=>{if(event.target===dialog)closeDialog();});
  csv.addEventListener('click',()=>{if(matrix)downloadCSV(matrix,currentTable?.title||subject?.name||'tabel');});
  renderGroups();
  return {activate,deactivate,reset,filter,setYear,openGroup,openSubject,get state(){return {step,group,subject,sourceFilter,page,pages};}};
}
