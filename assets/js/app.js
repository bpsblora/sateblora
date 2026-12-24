import {MODELS,listContent,viewContent,getSessionKey,safeExternalUrl,safeCoverUrl} from './api.js';
import {renderIcons} from './icons.js';
import {createRouter} from './router.js';
import {setupCSAUI} from './csa-ui.js?v=20261113-9';
import {fetchIndicators,iconUrl} from './strategic-indicators.js';

const el=id=>document.getElementById(id);
const nf=new Intl.NumberFormat('id-ID');
const state={model:'publication',keyword:'',years:new Set(),subject:null,page:0,total:0,items:[],summary:{},firstPages:{},catalogRequest:0,loading:false,charts:{donut:null,line:null,vizDonut:null,vizBar:null},categories:[]};
const categoryIcons={Kependudukan:'users',Kemiskinan:'coins',Pendidikan:'graduation',Kesehatan:'heart',Pertanian:'sprout','Tanaman Pangan':'sprout','Indeks Pembangunan Manusia':'activity', 'Ekspor-Impor':'chart','Tenaga Kerja':'users',Geografi:'grid',Pemerintahan:'building'};
const typeIcons={publication:'book',statictable:'table',pressrelease:'file',news:'newspaper',infographic:'chart'};
let searchTimer,toastTimer,router,csaUI;
let strategicRows=[],strategicLoading=false;

function safeCover(value){return safeCoverUrl(value);}
function fmt(value){return Number.isFinite(Number(value))?nf.format(Number(value)):'—';}
function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
// Pertahankan format <strong> dari keterangan Google Sheets tanpa mengizinkan HTML lain.
function formatKeterangan(value){
  return escapeHtml(value).replace(/&lt;strong&gt;([\s\S]*?)&lt;\/strong&gt;/gi,'<strong>$1</strong>');
}
function status(text,type='pending'){
  const item=el('dataStatus');item.className=`data-status ${type==='pending'?'':type}`;
  item.innerHTML='<span class="status-pulse"></span>';
  item.append(document.createTextNode(text));
}
function toast(message){const t=el('toast');t.textContent=message;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,4700);}
function notice(message){const item=el('catalogNotice');item.textContent=message;item.hidden=!message;}
function emptyState(title,message,buttonText){
  const button='';
  return `<div class="empty-state"><i data-icon="info"></i><h3>${escapeHtml(title)}</h3><p>${escapeHtml(message)}</p>${button}</div>`;
}

async function init(){
  renderIcons();el('copyrightYear').textContent=String(new Date().getFullYear());
  csaUI=setupCSAUI({onError:message=>{if(message.includes('API key'))toast(message);}});
  installEvents();createYears();
  await Promise.all([loadCategories(),loadDashboard(),loadStrategicIndicators()]);
}
function installEvents(){
  el('mobileMenu').addEventListener('click',toggleMenu);
  el('mobileScrim').addEventListener('click',()=>toggleMenu(false));
  router=createRouter({onChange:view=>{
    // Grafik dibuat hanya ketika canvas sudah terlihat (penting untuk SPA dan PWA).
    if(view==='dashboard')requestAnimationFrame(renderCharts);
    if(view==='rekap')requestAnimationFrame(renderContentRecap);
  }});
  el('searchForm').addEventListener('submit',event=>{event.preventDefault();runSearch(true);});
  el('searchInput').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(runSearch,600);});
  el('yearFilterButton').addEventListener('click',event=>{event.stopPropagation();toggleYearPopover();});
  el('yearFilterOptions').addEventListener('change',event=>{
    const checkbox=event.target.closest('input[type="checkbox"][data-year]');if(!checkbox)return;
    if(checkbox.checked)state.years.add(checkbox.dataset.year);else state.years.delete(checkbox.dataset.year);
    updateYearLabel();if(state.model!=='statictable')renderCatalog();router.navigate('katalog');
  });
  el('clearYearFilter').addEventListener('click',()=>{state.years.clear();el('yearFilterOptions').querySelectorAll('input').forEach(input=>input.checked=false);updateYearLabel();if(state.model!=='statictable')renderCatalog();});
  document.addEventListener('click',event=>{if(!el('yearFilterControl').contains(event.target))toggleYearPopover(false);});
  document.addEventListener('keydown',event=>{if(event.key==='Escape')toggleYearPopover(false);});
  el('catalogTabs').addEventListener('click',event=>{const button=event.target.closest('[data-model]');if(button)selectModel(button.dataset.model);});
  el('loadMoreButton').addEventListener('click',()=>loadCatalog(true));
  el('recapTypes').addEventListener('click',event=>{
    const button=event.target.closest('[data-recap-model]');
    if(!button)return;
    router.navigate('katalog');selectModel(button.dataset.recapModel);
  });
  el('catalogList').addEventListener('click',event=>{
    const button=event.target.closest('[data-item-index]');if(button){const item=state.items[Number(button.dataset.itemIndex)];if(item)openDetail(item);}
  });
  el('quickCategories').addEventListener('click',categoryClick);
  el('sectorPills').addEventListener('click',categoryClick);
  el('closeDetailDialog').addEventListener('click',()=>el('detailDialog').close());
  el('strategicRetry').addEventListener('click',loadStrategicIndicators);
  el('strategicGrid').addEventListener('click',event=>{const card=event.target.closest('[data-indicator-index]');if(card){const record=strategicRows[Number(card.dataset.indicatorIndex)];if(record)openIndicator(record);}});
  el('indicatorClose').addEventListener('click',closeIndicator);
  el('indicatorDialogDone').addEventListener('click',closeIndicator);
  el('detailCloseButton').addEventListener('click',()=>el('detailDialog').close());
  // Rotasi portrait/landscape harus menutup drawer tanpa mengganggu bottom bar.
  window.addEventListener('orientationchange',()=>toggleMenu(false));
  window.addEventListener('resize',()=>{if(window.innerWidth>760)toggleMenu(false);});
}
function toggleMenu(force){
  const open=typeof force==='boolean'?force:!el('appShell').classList.contains('menu-open');
  el('appShell').classList.toggle('menu-open',open);el('mobileScrim').hidden=!open;
  el('mobileMenu').setAttribute('aria-expanded',String(open));
}
function runSearch(forceNavigate=false){
  const query=el('searchInput').value.trim();
  if(query!==state.keyword){
    state.keyword=query;state.subject=null;highlightCategories();if(state.model==='statictable')csaUI.filter(query);else loadCatalog(false);
  }
  // Hasil pencarian hanya muncul pada view katalog, bukan di bawah dashboard.
  if(forceNavigate || query.length)router.navigate('katalog',{focus:forceNavigate});
}
function createYears(){
  const container=el('yearFilterOptions');const now=new Date().getFullYear();
  for(let year=now;year>=2010;year--){
    const label=document.createElement('label');label.className='year-filter-option';
    const input=document.createElement('input');input.type='checkbox';input.dataset.year=String(year);input.value=String(year);
    const span=document.createElement('span');span.textContent=String(year);label.append(input,span);container.append(label);
  }
  updateYearLabel();
}
function updateYearLabel(){
  const years=[...state.years].sort((a,b)=>Number(b)-Number(a));
  el('yearFilterLabel').textContent=years.length===0?'Semua tahun':years.length===1?years[0]:`${years.length} tahun`;
  el('yearFilterButton').classList.toggle('has-selection',years.length>0);
}
function toggleYearPopover(force){
  const pop=el('yearFilterPopover');const open=typeof force==='boolean'?force:pop.hidden;
  pop.hidden=!open;el('yearFilterButton').setAttribute('aria-expanded',String(open));
}
// Sheet lama: indikator,tahun,nilai,satuan,icon,keterangan,linklooker.
// Tidak bergantung pada API key BPS; kegagalan Sheet tidak memblokir dashboard.
async function loadStrategicIndicators(){
  if(strategicLoading)return;
  strategicLoading=true;
  el('strategicRetryArea').hidden=true;
  el('strategicStatus').hidden=false;
  el('strategicStatus').textContent='Memuat indikator strategis dari Google Sheets...';
  el('strategicGrid').setAttribute('aria-busy','true');
  try{
    strategicRows=await fetchIndicators();
    renderStrategicIndicators();
    el('strategicStatus').textContent=strategicRows.length?`${strategicRows.length} indikator strategis • Klik kartu untuk detail`:'Belum ada indikator strategis yang diisi pada Google Sheets.';
  }catch(error){
    strategicRows=[];el('strategicGrid').replaceChildren();
    el('strategicStatus').textContent=error.message;
    el('strategicRetryArea').hidden=false;
  }finally{el('strategicGrid').setAttribute('aria-busy','false');strategicLoading=false;}
}
function renderStrategicIndicators(){
  const grid=el('strategicGrid');grid.replaceChildren();
  for(const [i,item] of strategicRows.entries()){
    const card=document.createElement('button');card.type='button';card.className='strategic-card';card.dataset.indicatorIndex=String(i);
    card.setAttribute('aria-label',`Lihat ${item.indikator} (${item.tahun||'tanpa tahun'})`);
    const row=document.createElement('span');row.className='strategic-card-top';
    const pic=document.createElement('span');pic.className='strategic-card-icon';
    const url=iconUrl(item.icon);
    if(url){const img=document.createElement('img');img.src=url;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>{pic.innerHTML='<i data-icon="activity"></i>';renderIcons(pic);},{once:true});pic.append(img);}
    else {pic.innerHTML='<i data-icon="activity"></i>';renderIcons(pic);}
    const year=document.createElement('span');year.className='strategic-card-year';year.textContent=item.tahun?`TAHUN ${item.tahun}`:'INDIKATOR';
    row.append(pic,year);
    const title=document.createElement('strong');title.className='strategic-card-title';title.textContent=item.indikator;
    const number=document.createElement('span');number.className='strategic-card-number';number.textContent=item.nilai||'—';
    const unit=document.createElement('span');unit.className='strategic-card-unit';unit.textContent=item.satuan||'';
    const descr=document.createElement('span');descr.className='strategic-card-desc';descr.innerHTML=formatKeterangan(item.keterangan||'Klik untuk melihat detail indikator.');
    card.append(row,title,number,unit,descr);grid.append(card);
  }
}
function closeIndicator(){if(el('indicatorDialog').open)el('indicatorDialog').close();}
function openIndicator(item){
  el('indicatorDialogHeading').textContent=item.indikator;
  el('indicatorDialogYear').textContent=item.tahun?`Tahun ${item.tahun}`:'Periode tidak disebutkan';
  el('indicatorDialogValue').textContent=[item.nilai||'—',item.satuan||''].filter(Boolean).join(' ');
  el('indicatorDialogDescription').innerHTML=formatKeterangan(item.keterangan||'Tidak ada keterangan tambahan.');
  const pic=el('indicatorDialogImage');pic.replaceChildren();
  const image=iconUrl(item.icon);
  if(image){const img=document.createElement('img');img.src=image;img.alt='';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>{pic.innerHTML='<i data-icon="activity"></i>';renderIcons(pic);},{once:true});pic.append(img);}
  else{pic.innerHTML='<i data-icon="activity"></i>';renderIcons(pic);}
  renderIcons(el('indicatorDialog'));
  el('indicatorDialog').showModal();
}

async function loadDashboard(){
  status('Menghubungkan ke BPS','pending');
  const modelNames=Object.keys(MODELS);
  const results=await Promise.allSettled(modelNames.map(model=>listContent(model,{page:1})));
  const current={};let failures=0;let firstError='';
  results.forEach((result,i)=>{
    const model=modelNames[i];
    if(result.status==='fulfilled'){
      current[model]=result.value;state.firstPages[model]=result.value;
    }else{failures++;firstError ||= result.reason?.message||'Tidak diketahui';}
  });
  state.summary=current;
  renderDashboard();
  if(failures===0)status('Data BPS terhubung','online');
  else if(failures===modelNames.length){status('API belum terhubung','offline');toast(firstError);}
  else status(`${modelNames.length-failures}/${modelNames.length} kategori terhubung`,'online');
  if(failures===modelNames.length && !getSessionKey()){
    notice('Konfigurasi API BPS belum diisi. Buka assets/js/config.js dan isi BPS_API_KEY untuk memuat data. Perhatian: key di JavaScript publik dapat dilihat pengunjung.');
  }else if(failures){notice(`${failures} kategori tidak dapat dimuat. ${firstError}`);}
  else notice('');
  loadCatalog(false);
}
function renderDashboard(){
  const get=model=>state.summary[model]?.total??null;
  const publication=get('publication'),tables=get('statictable'),brs=get('pressrelease');
  const valid=Object.values(state.summary).map(r=>r.total).filter(x=>Number.isFinite(x));
  const total=valid.length?valid.reduce((sum,n)=>sum+n,0):null;
  el('heroPublications').textContent=publication===null?'—':fmt(publication);
  el('heroTables').textContent=tables===null?'—':fmt(tables);
  el('heroTotal').textContent=total===null?'—':fmt(total);
  el('sideTotal').textContent=total===null?'—':fmt(total);
  el('sidePublications').textContent=`${publication===null?'—':fmt(publication)} publikasi`;
  el('sidePress').textContent=`${brs===null?'—':fmt(brs)} BRS`;
  renderCharts();
  renderContentRecap();
}
function renderCharts(){
  if(router?.current!=='dashboard')return;
  const names=Object.keys(MODELS).filter(model=>Boolean(state.summary[model]));
  if(!names.length||!window.Chart)return;
  const values=names.map(model=>state.summary[model].total);
  if(!values.some(Boolean))return;
  const labels=names.map(model=>MODELS[model].label);
  const palette=['#F5C4A6','#FFE1C3','#E09F3E','#72806A','#F7ECE0'];
  state.charts.donut?.destroy();state.charts.line?.destroy();
  el('donutPlaceholder').hidden=true;el('linePlaceholder').hidden=true;
  state.charts.donut=new window.Chart(el('donutChart'),{
    type:'doughnut',data:{labels,datasets:[{data:values,backgroundColor:palette.slice(0,names.length),borderWidth:0,hoverOffset:3}]},
    options:{responsive:true,maintainAspectRatio:false,cutout:'77%',plugins:{legend:{display:false},tooltip:{callbacks:{label:context=>`${context.label}: ${fmt(context.raw)}`}}},animation:{duration:350}}
  });
  state.charts.line=new window.Chart(el('lineChart'),{
    type:'line',data:{labels,datasets:[{data:values,borderColor:'#C85A32',borderWidth:2,pointRadius:2.4,pointBackgroundColor:'#C85A32',pointBorderWidth:0,tension:.4,fill:false}]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:ctx=>`${fmt(ctx.raw)} konten`}}},scales:{x:{display:false},y:{display:false,beginAtZero:true}},layout:{padding:{top:8,bottom:9}},animation:{duration:400}}
  });
}
/** Halaman Grafik khusus: menampilkan perbandingan kategori, bukan seri waktu fiktif. */
function renderContentRecap(){
  const models=Object.keys(MODELS).filter(model=>Number.isFinite(state.summary[model]?.total));
  const labels=models.map(model=>MODELS[model].label);
  const values=models.map(model=>state.summary[model].total);
  const color=['#C85A32','#E09F3E','#6B705C','#D0B397','#A47562'];
  el('vizLegend').innerHTML=models.length
    ? models.map((model,i)=>`<div class="viz-stat"><span class="viz-stat-dot" style="background:${color[i]}"></span><span>${escapeHtml(labels[i])}</span><strong>${fmt(values[i])}</strong></div>`).join('')
    : '<p class="viz-legend-empty">Ringkasan belum tersedia. Pastikan BPS_API_KEY telah diisi di assets/js/config.js dan jaringan terhubung.</p>';
  const grandTotal=values.length?values.reduce((sum,n)=>sum+n,0):null;
  el('recapTotal').textContent=grandTotal===null?'—':fmt(grandTotal);
  el('recapTypes').innerHTML=Object.keys(MODELS).map(model=>{
    const amount=state.summary[model]?.total;
    const known=Number.isFinite(amount);
    return `<button type="button" class="recap-type-card" data-recap-model="${model}" aria-label="Buka katalog ${escapeHtml(MODELS[model].label)}"><span class="recap-type-label">${escapeHtml(MODELS[model].label)}</span><strong>${known?fmt(amount):'—'}</strong><small>${known?'Konten terindeks':'Belum tersedia'} · Lihat katalog ↗</small></button>`;
  }).join('');
  if(router?.current!=='rekap')return;
  if(!window.Chart || !values.length || !values.some(value=>value>0)){
    el('vizDonutEmpty').hidden=false;el('vizBarEmpty').hidden=false;return;
  }
  state.charts.vizDonut?.destroy();state.charts.vizBar?.destroy();
  el('vizDonutEmpty').hidden=true;el('vizBarEmpty').hidden=true;
  state.charts.vizDonut=new window.Chart(el('vizDonutChart'),{
    type:'doughnut',
    data:{labels,datasets:[{data:values,backgroundColor:color.slice(0,models.length),borderWidth:0,hoverOffset:4}]},
    options:{responsive:true,maintainAspectRatio:false,cutout:'69%',plugins:{legend:{display:false},tooltip:{callbacks:{label:ctx=>`${ctx.label}: ${fmt(ctx.raw)} item`}}},animation:{duration:300}}
  });
  state.charts.vizBar=new window.Chart(el('vizBarChart'),{
    type:'bar',
    data:{labels,datasets:[{data:values,backgroundColor:color.slice(0,models.length),borderRadius:7,barThickness:25}]},
    options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:ctx=>`${fmt(ctx.raw)} item`}}},scales:{x:{beginAtZero:true,grid:{color:'#EEE6DE'},ticks:{color:'#7A7067',precision:0}},y:{grid:{display:false},ticks:{color:'#635A51',font:{size:11}}}},animation:{duration:300}}
  });
}
async function loadCategories(){
  try{
    const response=await fetch('./data/categories.json');
    if(!response.ok)throw new Error('Gagal membaca kategori lokal');
    state.categories=await response.json();
    if(!Array.isArray(state.categories))throw new Error('Format kategori salah');
    renderCategories();
  }catch{
    el('quickCategories').innerHTML=emptyState('Kategori tidak tersedia','Jalankan proyek melalui server HTTP, bukan membuka file HTML langsung.');
    el('sectorPills').textContent='Topik belum tersedia.';
  }
}
function renderCategories(){
  const featured=['Kependudukan','Kemiskinan','Pendidikan'];
  let picks=featured.map(name=>state.categories.find(item=>item.title===name)).filter(Boolean);
  if(picks.length<3)picks=picks.concat(state.categories.filter(item=>!picks.includes(item)).slice(0,3-picks.length));
  el('quickCategories').innerHTML=picks.map(category=>`<button type="button" class="quick-category" data-subject="${Number(category.id)}"><span class="category-icon"><i data-icon="${categoryIcons[category.title]||'grid'}"></i></span><strong>${escapeHtml(category.title)}</strong><small>Lihat tabel statistik<br/>BPS Blora</small></button>`).join('');
  const titles=['Kependudukan','Kemiskinan','Pendidikan','Kesehatan','Pertanian','Tanaman Pangan','Tenaga Kerja','Pemerintahan','Ekspor-Impor','Geografi','Indeks Pembangunan Manusia'];
  const available=titles.map(name=>state.categories.find(item=>item.title===name)).filter(Boolean);
  el('sectorPills').innerHTML=available.map(category=>`<button type="button" class="sector-pill" data-subject="${Number(category.id)}"><span>◌</span>${escapeHtml(category.title)}</button>`).join('');
  renderIcons(el('quickCategories'));renderIcons(el('sectorPills'));
}
function categoryClick(event){
  const button=event.target.closest('[data-subject]');if(!button)return;
  state.subject=Number(button.dataset.subject);state.keyword='';el('searchInput').value='';
  router.navigate('katalog');selectModel('statictable');csaUI.filter('');
  const category=state.categories.find(c=>Number(c.id)===state.subject);
  const name=(category?.title||'').toLowerCase();
  const group=/(ekonomi|pertanian|perdagangan|tenaga kerja|ekspor|industri)/.test(name)?'economy':/(lingkungan|geografi|iklim)/.test(name)?'environment':'social';
  csaUI.openGroup(group);highlightCategories();
}
function highlightCategories(){document.querySelectorAll('[data-subject]').forEach(button=>button.classList.toggle('selected',Number(button.dataset.subject)===state.subject));}
function selectModel(model){
  if(!Object.hasOwn(MODELS,model))return;
  if(model!=='statictable')state.subject=null;
  state.model=model;
  document.querySelectorAll('.catalog-tab').forEach(button=>{const selected=button.dataset.model===model;button.classList.toggle('selected',selected);button.setAttribute('aria-selected',String(selected));});
  highlightCategories();
  el('yearFilterControl').hidden=model==='statictable';
  if(model==='statictable')csaUI.activate('all');
  else {csaUI.deactivate();loadCatalog(false);}
}
async function loadCatalog(append=false){
  if(state.model==='statictable'){csaUI.activate('all');return;}
  const requestNumber=++state.catalogRequest;
  const selectedModel=state.model;
  const nextPage=append?state.page+1:1;
  const q=state.keyword.length>=3?state.keyword:'';
  if(!append){state.items=[];state.page=0;state.total=0;el('catalogList').innerHTML='<div class="list-skeleton"></div><div class="list-skeleton"></div><div class="list-skeleton"></div>';}
  state.loading=true;el('loadMoreButton').hidden=true;
  const button=el('loadMoreButton');button.disabled=true;
  try{
    let result;
    if(nextPage===1&&!q&&!state.subject&&state.firstPages[selectedModel])result=state.firstPages[selectedModel];
    else result=await listContent(selectedModel,{page:nextPage,keyword:q,subject:state.subject});
    if(requestNumber!==state.catalogRequest)return;
    state.page=nextPage;state.total=result.total;
    state.items=append?state.items.concat(result.items):result.items;
    renderCatalog();
  }catch(error){
    if(requestNumber!==state.catalogRequest)return;
    if(!append)el('catalogList').innerHTML=emptyState('Data tidak berhasil dimuat',error.message);
    else toast(`Tidak bisa memuat halaman berikut: ${error.message}`);
    el('catalogCount').textContent='—';el('paginationInfo').textContent='Koneksi API belum tersedia';
  }finally{if(requestNumber===state.catalogRequest){state.loading=false;button.disabled=false;}}
}
function renderCatalog(){
  if(state.model==='statictable')return;
  const filtered=state.years.size?state.items.filter(item=>state.years.has(String(item.year))):state.items;
  el('catalogCount').textContent=state.total?`${fmt(state.total)} item`:'0 item';
  if(!filtered.length){
    let message=state.years.size?'Belum ada item untuk tahun yang dipilih pada halaman ini. Coba tahun lain atau muat halaman berikutnya.':'Belum ada konten untuk kombinasi pencarian ini.';
    el('catalogList').innerHTML=emptyState('Tidak ada hasil',message);
  }else{
    const html=filtered.map(item=>{
      const index=state.items.indexOf(item);
      const cover=(item.model==='publication'||item.model==='infographic')?safeCover(item.image):null;
      const thumbnail=cover
        ? `<span class="dataset-cover"><img src="${escapeHtml(cover)}" alt="${escapeHtml('Sampul '+item.title)}" loading="lazy" decoding="async" /></span>`
        : (item.model==='publication'||item.model==='infographic')
          ? `<span class="dataset-cover dataset-cover-empty" aria-label="Sampul belum tersedia"><span>Gambar belum tersedia</span></span>`
          : `<span class="dataset-type-icon"><i data-icon="${typeIcons[item.model]||'file'}"></i></span>`;
      return `<button type="button" class="dataset-card dataset-card-button" data-item-index="${index}" aria-label="Lihat detail ${escapeHtml(item.title)}">${thumbnail}<span class="dataset-info"><strong class="dataset-title">${escapeHtml(item.title)}</strong><span class="dataset-meta"><span>${escapeHtml(item.type)}</span>${item.date?`<span>• ${escapeHtml(item.date)}</span>`:''}${item.year&&!item.date?`<span>• ${item.year}</span>`:''}</span></span><span class="dataset-action" aria-hidden="true"><i data-icon="arrow-up-right"></i></span></button>`;
    }).join('');
    el('catalogList').innerHTML=html;
    renderIcons(el('catalogList'));
    el('catalogList').querySelectorAll('.dataset-cover img').forEach(img=>img.addEventListener('error',()=>{
      const parent=img.parentElement;parent.classList.add('dataset-cover-empty');parent.setAttribute('aria-label','Sampul belum tersedia');
      img.remove();const placeholder=document.createElement('span');placeholder.textContent='Gambar belum tersedia';parent.append(placeholder);
    },{once:true}));
  }
  const loaded=state.items.length;
  el('paginationInfo').textContent=`${fmt(loaded)} dimuat dari ${fmt(state.total)} item${state.years.size?' · filter tahun berlaku pada hasil yang sudah dimuat':''}`;
  const more=state.total>loaded && loaded>0;
  el('loadMoreButton').hidden=!more;
  if(state.keyword&&state.keyword.length<3)notice('Pencarian API BPS memerlukan minimal 3 karakter. Hapus atau tambah kata kunci untuk mencari.');
  else if(Object.keys(state.summary).length===Object.keys(MODELS).length)notice('');
}
async function openDetail(item){
  el('detailType').textContent=item.type.toUpperCase();
  el('detailDialogHeading').textContent=item.title;
  const content=el('detailContent');content.replaceChildren();
  const initial=document.createElement('p');initial.textContent='Sedang mengambil detail langsung dari BPS...';content.append(initial);
  const link=el('detailDownload');let download=safeExternalUrl(item.download);
  link.hidden=!download;if(download)link.href=download;
  el('detailDialog').showModal();
  if(!item.id){showDetailFallback(content,item,'ID detail tidak tersedia pada respons daftar.');return;}
  try{
    const response=await viewContent(item.model,item.id);
    if(!el('detailDialog').open)return;
    const detail=Array.isArray(response)?(response[1]||response[0]||{}):(response||{});
    const desc=detail.abstract||detail.description||detail.desc||'';
    download=safeExternalUrl(detail.pdf||detail.excel||detail.dl)||download;
    link.hidden=!download;if(download)link.href=download;
    content.replaceChildren();
    appendMeta(content,item,detail);
    if(item.model==='statictable' && typeof detail.table==='string' && detail.table.trim()){
      const table=extractSafeTable(detail.table);
      if(table)content.append(table);else appendParagraph(content,'Tabel tidak dapat dipratinjau; unduh file dari BPS jika tersedia.');
    }else if(desc){appendParagraph(content,stripHtml(desc));}
    else appendParagraph(content,item.summary||'Deskripsi detail belum tersedia di API BPS.');
    const cover=safeCover(detail.cover||detail.img||item.image);
    if(cover && item.model!=='statictable'){
      const img=document.createElement('img');img.loading='lazy';img.src=cover;img.alt=`Gambar ${item.title}`;content.prepend(img);
    }
  }catch(error){showDetailFallback(content,item,error.message);}
}
function appendMeta(container,item,detail={}){
  const row=document.createElement('div');row.className='detail-meta';
  [item.type,detail.rl_date||item.date,detail.size].filter(Boolean).forEach(value=>{const span=document.createElement('span');span.textContent=String(value);row.append(span);});
  container.append(row);
}
function appendParagraph(container,message){const p=document.createElement('p');p.textContent=message;container.append(p);}
function showDetailFallback(container,item,message){container.replaceChildren();appendMeta(container,item);appendParagraph(container,item.summary||'Detail belum tersedia.');appendParagraph(container,message);}
function stripHtml(markup){const doc=new DOMParser().parseFromString(String(markup),'text/html');return(doc.body.textContent||'').replace(/\s+/g,' ').trim();}
function extractSafeTable(markup){
  const doc=new DOMParser().parseFromString(markup,'text/html');const source=doc.querySelector('table');if(!source)return null;
  const result=document.createElement('table');
  Array.from(source.querySelectorAll('tr')).slice(0,80).forEach(tr=>{
    const row=document.createElement('tr');
    Array.from(tr.querySelectorAll('td,th')).slice(0,25).forEach(td=>{
      const cell=document.createElement(td.tagName.toLowerCase());cell.textContent=td.textContent;row.append(cell);
    });result.append(row);
  });return result;
}
// Live Server tidak memerlukan PWA cache. Bersihkan cache/scope proyek lama di localhost,
// karena versi service worker sebelumnya bisa menyajikan app.js lama yang tak mengenal tab baru.
// Untuk hosting HTTPS sesungguhnya, service worker tetap terdaftar.
if('serviceWorker' in navigator && window.isSecureContext){
  window.addEventListener('load',async()=>{
    const development=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
    if(development){
      try{
        const ownScope=new URL('./',location.href).href;
        const registrations=await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.filter(r=>r.scope===ownScope).map(r=>r.unregister()));
        const keys=await caches.keys();
        await Promise.all(keys.filter(k=>k.startsWith('satudata-blora-shell-')).map(k=>caches.delete(k)));
      }catch(error){console.warn('Tidak dapat membersihkan cache PWA lokal:',error);}
      return;
    }
    navigator.serviceWorker.register('./sw.js').catch(()=>{});
  });
}
init();
