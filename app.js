{
'use strict';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const num=v=>{const n=parseFloat(String(v??'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/,/g,''));return isFinite(n)?n:0};

/* ================= language =================
   القيم المتخزنة (التصنيف، الدفع، الحالة) بتفضل بالعربي زي ما هي عشان البيانات القديمة؛ اللي بيتغير هو العرض بس. */
let LANG=(()=>{try{return localStorage.getItem('pl.lang')||'ar'}catch(e){return 'ar'}})();
const T=(ar,en)=>LANG==='en'?en:ar;
const MONTHS={ar:['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'],en:['January','February','March','April','May','June','July','August','September','October','November','December']};
const mName=m=>MONTHS[LANG][m-1];
const mLabel=k=>{const[y,m]=k.split('-');return mName(+m)+' '+y};
const CATS=['فيلامنت','قطع غيار','أدوات وإكسسوارات','طابعة ومعدات','كهرباء','شحن وتوصيل','تغليف','برامج واشتراكات','أخرى'];
const PAY=['كاش','فيزا / كارت','إنستاباي','محفظة موبايل','تحويل بنكي','آجل'];
const MATS=['PLA','PLA Matte','PLA Silk','PLA+','PETG','ABS','ASA','TPU','PLA-CF','PETG-CF','أخرى'];
const STAT=['مباع','قيد التنفيذ','شخصي','فاشل'];
const EN={'فيلامنت':'Filament','قطع غيار':'Spare parts','أدوات وإكسسوارات':'Tools & accessories','طابعة ومعدات':'Printer & equipment','كهرباء':'Electricity','شحن وتوصيل':'Shipping','تغليف':'Packaging','برامج واشتراكات':'Software & subscriptions','أخرى':'Other',
 'كاش':'Cash','فيزا / كارت':'Card','إنستاباي':'InstaPay','محفظة موبايل':'Mobile wallet','تحويل بنكي':'Bank transfer','آجل':'On credit',
 'مباع':'Sold','قيد التنفيذ':'In progress','شخصي':'Personal','فاشل':'Failed'};
const V=v=>LANG==='en'?(EN[v]||v):v;
// أكواد الذكاء الاصطناعي ← القيم المتخزنة
const AI_CAT={filament:'فيلامنت',parts:'قطع غيار',tools:'أدوات وإكسسوارات',equipment:'طابعة ومعدات',electricity:'كهرباء',shipping:'شحن وتوصيل',packaging:'تغليف',software:'برامج واشتراكات',other:'أخرى'};
const AI_PAY={cash:'كاش',card:'فيزا / كارت',instapay:'إنستاباي',wallet:'محفظة موبايل',bank:'تحويل بنكي',credit:'آجل',unknown:'كاش'};
const AI_STAT={sold:'مباع',in_progress:'قيد التنفيذ',personal:'شخصي',failed:'فاشل'};

const KINDS=['expenses','spools','jobs'];
const DEF={cur:'ج.م',kwh:2,watts:100,margin:60,low:150};
let P={...DEF};
let S={expenses:[],spools:[],jobs:[]};
let F={q:'',month:'',cat:'',mat:'',hideEmpty:true,jq:'',jmonth:''};
let SB=null,USER=null,INSTALL=null,CFG=null;
const fmt=n=>(Math.round(num(n)*100)/100).toLocaleString('en-US',{maximumFractionDigits:2});
const cur=()=>LANG==='en'&&P.cur==='ج.م'?'EGP':P.cur;
const money=n=>fmt(n)+' '+cur();
const G=()=>T('جم','g');
const hexOk=h=>/^#[0-9a-f]{6}$/i.test(h||'')?h:'#888888';
const byDate=(a,b)=>(b.date||'').localeCompare(a.date||'')||(b.id>a.id?1:-1);
const spoolName=s=>s?[s.brand,V(s.material),s.color].filter(Boolean).join(' '):'—';
const cpg=s=>s&&num(s.totalG)>0?num(s.price)/num(s.totalG):0;
const pct=s=>num(s.totalG)>0?Math.max(0,Math.min(1,num(s.remainingG)/num(s.totalG))):0;
const isLow=s=>num(s.remainingG)<=num(s.low??P.low);

/* ================= icons ================= */
const I={
 home:'<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
 receipt:'<path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
 spool:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.8"/>',
 printer:'<path d="M4 4h16v4H4z"/><path d="M6 8v9h12V8"/><path d="M9 20h6"/><path d="M12 11v3"/><path d="M10 14h4"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
 spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
 camera:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
 mic:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
 link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 sheet:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/>',
};
const ico=(n,s=22)=>`<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;
const TABS=[['overview','home',()=>T('الرئيسية','Home')],['expenses','receipt',()=>T('الفواتير','Invoices')],['stock','spool',()=>T('المخزون','Stock')],['jobs','printer',()=>T('الطباعات','Prints')],['prefs','gear',()=>T('الإعدادات','Settings')]];
function applyLang(){
 document.documentElement.lang=LANG;document.documentElement.dir=LANG==='en'?'ltr':'rtl';
 document.title=T('دفتر ورشة الطباعة','Print Shop Ledger');
}
function chrome(){
 $('#appTitle').textContent=T('دفتر ورشة الطباعة','Print Shop Ledger');
 $('#langBtn').textContent=LANG==='en'?'عربي':'EN';
 $('#addTxt').textContent=T('إضافة','Add');
 $('#tabs').innerHTML=TABS.map(([v,ic,l])=>`<a href="#${v}" data-v="${v}">${ico(ic)}<span>${esc(l())}</span></a>`).join('');
 $('#fab').setAttribute('aria-label',T('إضافة','Add'));
}
function setLang(l){
 LANG=l==='en'?'en':'ar';try{localStorage.setItem('pl.lang',LANG)}catch(e){}
 applyLang();if(USER){chrome();render();setSync()}else if(!$('#gate').hidden)showLogin($('#lf')?.dataset.mode);
}

/* ================= local cache + sync engine =================
   كل تعديل بيتحفظ على الجهاز فورًا ويتحط في "صندوق صادر"، وبيترفع لـ Supabase أول ما يكون فيه نت. */
const CK=uid=>'pl.cache.'+uid, OK=uid=>'pl.outbox.'+uid;
let OUT={},CURSOR='1970-01-01T00:00:00Z',syncing=false,syncErr=false,pullAgain=false;
function lsGet(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){toast(T('مساحة التخزين على الجهاز مليانة','Device storage is full'));return false}}
function loadCache(){
 const c=lsGet(CK(USER.id));
 if(c){KINDS.forEach(k=>S[k]=Array.isArray(c[k])?c[k]:[]);P={...DEF,...(c.prefs||{})};CURSOR=c.cursor||CURSOR}
 OUT=lsGet(OK(USER.id))||{};
}
function saveCache(){lsSet(CK(USER.id),{...S,prefs:P,cursor:CURSOR})}
function saveOut(){lsSet(OK(USER.id),OUT)}
function queue(kind,id,data,deleted){OUT[kind+'|'+id]={kind,id,data,deleted:!!deleted,ts:Date.now()};saveOut()}
async function put(kind,item){
 item={...item,updated:Date.now()};
 const arr=S[kind],i=arr.findIndex(x=>x.id===item.id);
 if(i>=0)arr[i]=item;else arr.push(item);
 saveCache();queue(kind,item.id,item,false);render();sync();
}
async function del(kind,id){
 const it=S[kind].find(x=>x.id===id);
 S[kind]=S[kind].filter(x=>x.id!==id);saveCache();queue(kind,id,it||{},true);render();sync();
}
async function savePrefs(){saveCache();queue('prefs','prefs',P,false);render();sync()}
function setSync(){
 if(!$('#dot'))return;
 const n=Object.keys(OUT).length,on=navigator.onLine;
 const [cls,txt]=!on?['loc',n?T(`أوفلاين — ${n} تعديل مستني النت`,`Offline — ${n} change(s) waiting`):T('أوفلاين','Offline')]:syncErr?['err',T('مشكلة في المزامنة — اضغط','Sync problem — tap')]:(syncing||n)?['',T('بيزامن…','Syncing…')]:['ok',T('متزامن','Synced')];
 $('#dot').className='dot '+cls;$('#syncTxt').textContent=txt;
}
let syncTimer;
function sync(){clearTimeout(syncTimer);syncTimer=setTimeout(doSync,250)}
async function doSync(){
 if(!SB||!USER)return;
 if(syncing){pullAgain=true;return}
 if(!navigator.onLine){setSync();return}
 syncing=true;syncErr=false;setSync();
 try{
  const entries=Object.entries(OUT);
  for(let i=0;i<entries.length;i+=200){
   const part=entries.slice(i,i+200);
   const rows=part.map(([,e])=>({user_id:USER.id,id:e.id,kind:e.kind,data:e.data,deleted:e.deleted}));
   const {error}=await SB.from('items').upsert(rows,{onConflict:'user_id,id'});
   if(error)throw error;
   part.forEach(([k,e])=>{if(OUT[k]&&OUT[k].ts===e.ts)delete OUT[k]});saveOut();
  }
  let since=new Date(new Date(CURSOR).getTime()-15000).toISOString(),changed=false;
  for(let page=0;page<50;page++){
   const {data,error}=await SB.from('items').select('id,kind,data,deleted,server_at').gte('server_at',since).order('server_at',{ascending:true}).limit(1000);
   if(error)throw error;
   for(const r of data){
    if(r.server_at>CURSOR)CURSOR=r.server_at;
    if(OUT[r.kind+'|'+r.id])continue;
    if(r.kind==='prefs'){if(!r.deleted&&r.data){const before=JSON.stringify(P);P={...DEF,...r.data};if(JSON.stringify(P)!==before)changed=true}continue}
    if(!S[r.kind])continue;
    const i=S[r.kind].findIndex(x=>x.id===r.id);
    if(r.deleted){if(i>=0){S[r.kind].splice(i,1);changed=true}}
    else{const it={...r.data,id:r.id};if(i>=0){if(JSON.stringify(S[r.kind][i])!==JSON.stringify(it)){S[r.kind][i]=it;changed=true}}else{S[r.kind].push(it);changed=true}}
   }
   if(data.length<1000)break;
   since=data[data.length-1].server_at;
  }
  saveCache();
  if(P.lang&&P.lang!==LANG){setLang(P.lang);changed=false}
  if(changed)render();
 }catch(e){console.error(e);syncErr=true;if(e&&(e.status===401||/JWT/i.test(e.message||'')))SB.auth.refreshSession().catch(()=>{})}
 syncing=false;setSync();badge();
 if(pullAgain){pullAgain=false;sync()}
}
function badge(){try{const n=S.spools.filter(s=>isLow(s)).length;if(navigator.setAppBadge)n?navigator.setAppBadge(n):navigator.clearAppBadge()}catch(e){}}

/* ================= pictures ================= */
function ring(s){
 const c=2*Math.PI*33,p=pct(s),h=hexOk(s.hex);
 return `<svg viewBox="0 0 100 100" aria-hidden="true">
 <circle cx="50" cy="50" r="47" fill="#2b2e35"/><circle cx="50" cy="50" r="47" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1.5"/>
 <circle cx="50" cy="50" r="33" fill="none" stroke="#3a3e47" stroke-width="22"/>
 <circle cx="50" cy="50" r="33" fill="none" stroke="${h}" stroke-width="22" stroke-dasharray="${(c*p).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 50 50)"/>
 <circle cx="50" cy="50" r="22" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="1"/>
 <circle cx="50" cy="50" r="13" fill="#15171b"/><circle cx="50" cy="50" r="5" fill="#2b2e35"/></svg>`;
}

/* ================= views ================= */
const views={overview,expenses,stock,jobs,prefs};
let view='overview';
function render(){
 if(!USER)return;
 view=views[location.hash.slice(1)]?location.hash.slice(1):'overview';
 document.querySelectorAll('#tabs a').forEach(a=>{const on=a.dataset.v===view;a.classList.toggle('on',on);on?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')});
 const y=scrollY;$('#view').innerHTML=views[view]();scrollTo(0,y);
}
const monthKey=()=>today().slice(0,7);
const sold=j=>j.status==='مباع';
function lastMonths(n){const d=new Date(),r=[];for(let i=n-1;i>=0;i--){const x=new Date(d.getFullYear(),d.getMonth()-i,1);r.push(x.getFullYear()+'-'+pad(x.getMonth()+1))}return r}
function overview(){
 const mk=monthKey(),E=S.expenses,J=S.jobs,SP=S.spools;
 const expM=E.filter(e=>(e.date||'').startsWith(mk)).reduce((a,e)=>a+num(e.amount),0);
 const revM=J.filter(j=>sold(j)&&(j.date||'').startsWith(mk)).reduce((a,j)=>a+num(j.sale),0);
 const net=revM-expM;
 const stockVal=SP.reduce((a,s)=>a+num(s.remainingG)*cpg(s),0);
 const kg=SP.reduce((a,s)=>a+num(s.remainingG),0)/1000;
 const active=SP.filter(s=>num(s.remainingG)>0).sort((a,b)=>(a.material||'').localeCompare(b.material||'')||pct(a)-pct(b));
 const nothing=!E.length&&!SP.length&&!J.length;
 let h=`<section class="hero band"><div class="wrap">
 <h2>${esc(mLabel(mk))}</h2><p class="sub">${nothing?T('ابدأ بالإدخال الذكي: صوّر فاتورة، أو اتكلم، أو حط لينك.','Start with Smart add: snap an invoice, speak, or paste a link.'):T(`${active.length} بكرة على الرف · ${fmt(kg)} كجم فيلامنت متاح`,`${active.length} spools on the rack · ${fmt(kg)} kg filament available`)}</p>
 <button class="smartcta" type="button" data-smart>${ico('spark',24)}<span><b>${T('إدخال ذكي','Smart add')}</b><small>${T('صورة فاتورة · PDF · كلام · لينك','Invoice photo · PDF · voice · link')}</small></span></button>
 <div class="kpis">
 <div class="kpi"><span>${T('مصاريف الشهر','Spent this month')}</span><b>${money(expM)}</b></div>
 <div class="kpi"><span>${T('مبيعات الشهر','Sales this month')}</span><b>${money(revM)}</b></div>
 <div class="kpi"><span>${T('صافي الشهر','Net this month')}</span><b class="${net<0?'neg':'pos'}">${money(net)}</b></div>
 <div class="kpi"><span>${T('قيمة المخزون','Stock value')}</span><b>${money(stockVal)}</b></div></div>
 <div class="rack">${active.length?active.slice(0,18).map(s=>`<button class="sp" type="button" data-edit="spools:${esc(s.id)}">${ring(s)}${esc(V(s.material)||'')} · ${esc(s.color||'')}<small>${fmt(s.remainingG)} ${G()}</small></button>`).join(''):`<p class="empty" style="grid-column:1/-1">${T('الرف فاضي','The rack is empty')} — <button class="btn s" data-new="spools" type="button">${T('أضف بكرة','Add spool')}</button> <button class="btn s" data-new="expenses" type="button">${T('سجّل فاتورة','Log invoice')}</button></p>`}</div>
 </div></section>`;
 const ms=lastMonths(6),rows=ms.map(m=>({m,e:E.filter(x=>(x.date||'').startsWith(m)).reduce((a,x)=>a+num(x.amount),0),r:J.filter(j=>sold(j)&&(j.date||'').startsWith(m)).reduce((a,j)=>a+num(j.sale),0)}));
 const mx=Math.max(1,...rows.map(r=>Math.max(r.e,r.r))),anyM=rows.some(r=>r.e||r.r);
 const cats={};E.filter(e=>(e.date||'').startsWith(mk)).forEach(e=>cats[e.category||'أخرى']=(cats[e.category||'أخرى']||0)+num(e.amount));
 const cl=Object.entries(cats).sort((a,b)=>b[1]-a[1]),cm=Math.max(1,...cl.map(c=>c[1]));
 const low=SP.filter(isLow).sort((a,b)=>num(a.remainingG)-num(b.remainingG));
 const recent=[...E.map(e=>({...e,_k:'expenses'})),...J.map(j=>({...j,_k:'jobs'}))].sort(byDate).slice(0,7);
 const bar=(v,c)=>`<div class="bl"><div class="bar ${c}" style="width:${(v/mx*80).toFixed(1)}%"></div><span class="v">${v?fmt(v):''}</span></div>`;
 h+=`<section class="band"><div class="wrap cols"><div>
 <h3>${T('آخر 6 شهور','Last 6 months')}</h3><div class="legend"><span><i></i>${T('مصاريف','Expenses')}</span><span><i class="r"></i>${T('مبيعات','Sales')}</span></div>
 ${anyM?`<div class="bars">${rows.map(r=>`<div class="row"><span class="lab">${esc(mName(+r.m.slice(5)))}</span><div class="bk">${r.e||r.r?bar(r.e,'')+bar(r.r,'r'):'<span class="v">—</span>'}</div></div>`).join('')}</div>`:`<p class="empty">${T('الرسم هيظهر أول ما تسجّل مصاريف أو مبيعات.','The chart appears once you log expenses or sales.')}</p>`}
 <h3 style="margin-top:28px">${T('آخر الحركات','Recent activity')}</h3>${recent.length?`<ul class="list">${recent.map(x=>x._k==='expenses'?`<li><span class="tag">${T('مصروف','Expense')}</span><span class="grow">${esc(x.vendor)}<small>${esc(x.date)} · ${esc(V(x.category))}</small></span><b class="n neg">−${money(x.amount)}</b></li>`:`<li><span class="tag ok">${T('طباعة','Print')}</span><span class="grow">${esc(x.name)}<small>${esc(x.date)} · ${esc(V(x.status))} · ${fmt(x.grams)} ${G()}</small></span><b class="n ${sold(x)?'pos':''}">${sold(x)?'+'+money(x.sale):'—'}</b></li>`).join('')}</ul>`:`<p class="empty">${T('مفيش حركات لسه.','Nothing logged yet.')}</p>`}
 </div><div>
 <h3>${T('مصاريف الشهر حسب التصنيف','This month by category')}</h3>${cl.length?cl.map(([c,v])=>`<div class="cat"><span>${esc(V(c))}</span><span class="t"><i style="width:${(v/cm*100).toFixed(1)}%"></i></span><b>${money(v)}</b></div>`).join(''):`<p class="empty">${T('مفيش مصاريف الشهر ده.','No expenses this month.')}</p>`}
 <h3 style="margin-top:28px">${T('بكرات قربت تخلص','Running low')}</h3>${low.length?`<ul class="list">${low.map(s=>`<li><span class="sw" style="background:${hexOk(s.hex)}"></span><span class="grow">${esc(spoolName(s))}<small>${esc(s.slot||'')}</small></span><b class="${num(s.remainingG)<=0?'neg':''}">${fmt(s.remainingG)} ${G()}</b></li>`).join('')}</ul>`:`<p class="empty">${T('كل البكرات فوق حد التنبيه.','All spools are above their alert level.')}</p>`}
 </div></div></section>`;
 return h;
}
function monthsOf(list){return[...new Set(list.map(x=>(x.date||'').slice(0,7)).filter(Boolean))].sort().reverse()}
function expenses(){
 const q=F.q.trim().toLowerCase();
 const L=S.expenses.filter(e=>(!F.month||(e.date||'').startsWith(F.month))&&(!F.cat||e.category===F.cat)&&(!q||[e.vendor,e.notes,e.invNo,e.category,V(e.category)].join(' ').toLowerCase().includes(q))).sort(byDate);
 const tot=L.reduce((a,e)=>a+num(e.amount),0);
 return `<section class="band"><div class="wrap">
 <div class="toolbar"><input class="grow" id="q" type="search" placeholder="${T('دوّر بالمورّد أو رقم الفاتورة أو التفاصيل','Search vendor, invoice no. or details')}" value="${esc(F.q)}">
 <select id="fm"><option value="">${T('كل الشهور','All months')}</option>${monthsOf(S.expenses).map(m=>`<option value="${esc(m)}" ${m===F.month?'selected':''}>${esc(mLabel(m))}</option>`).join('')}</select>
 <select id="fc"><option value="">${T('كل التصنيفات','All categories')}</option>${CATS.map(c=>`<option value="${esc(c)}" ${c===F.cat?'selected':''}>${esc(V(c))}</option>`).join('')}</select>
 <button class="btn" data-smart type="button">${ico('spark',18)}${T('إدخال ذكي','Smart add')}</button>
 <button class="btn p" data-new="expenses" type="button">+ ${T('فاتورة / مصروف','Invoice / expense')}</button></div>
 <div class="sum"><span>${T('عدد الفواتير','Invoices')} <b>${L.length}</b></span><span>${T('الإجمالي','Total')} <b>${money(tot)}</b></span></div>
 ${L.length?`<table class="stack"><thead><tr><th>${T('التاريخ','Date')}</th><th>${T('المورّد','Vendor')}</th><th>${T('التصنيف','Category')}</th><th>${T('رقم الفاتورة','Invoice no.')}</th><th>${T('الدفع','Payment')}</th><th>${T('التفاصيل','Details')}</th><th class="n">${T('المبلغ','Amount')}</th><th></th></tr></thead><tbody>
 ${L.map(e=>`<tr><td style="white-space:nowrap">${esc(e.date)}</td><td>${esc(e.vendor)}</td><td><span class="tag">${esc(V(e.category))}</span></td><td>${esc(e.invNo)}</td><td>${esc(V(e.pay))}</td><td>${esc(e.notes)}${e.receiptPath?` <button class="linkb rc" data-rc="${esc(e.id)}" type="button">${T('صورة الفاتورة','Receipt')}</button>`:''}</td><td class="n"><b>${money(e.amount)}</b></td>
 <td class="a"><button class="btn s g" data-edit="expenses:${esc(e.id)}" type="button">${T('تعديل','Edit')}</button><button class="btn s g" data-del="expenses:${esc(e.id)}" type="button">${T('حذف','Delete')}</button></td></tr>`).join('')}</tbody></table>`:`<p class="empty">${T('مفيش فواتير بالفلتر ده.','No invoices match.')}</p>`}
 </div></section>`;
}
function stock(){
 const mats=[...new Set(S.spools.map(s=>s.material).filter(Boolean))];
 const L=S.spools.filter(s=>(!F.mat||s.material===F.mat)&&(!F.hideEmpty||num(s.remainingG)>0)).sort((a,b)=>(a.material||'').localeCompare(b.material||'')||(a.color||'').localeCompare(b.color||''));
 const all=S.spools,g=all.reduce((a,s)=>a+num(s.remainingG),0),v=all.reduce((a,s)=>a+num(s.remainingG)*cpg(s),0);
 return `<section class="band"><div class="wrap">
 <div class="toolbar"><div class="chips grow"><button class="chip ${!F.mat?'on':''}" data-mat="" type="button">${T('الكل','All')}</button>${mats.map(m=>`<button class="chip ${m===F.mat?'on':''}" data-mat="${esc(m)}" type="button">${esc(V(m))}</button>`).join('')}</div>
 <label class="chk"><input type="checkbox" id="he" ${F.hideEmpty?'checked':''}> ${T('إخفاء البكرات الفاضية','Hide empty spools')}</label>
 <button class="btn p" data-new="spools" type="button">+ ${T('بكرة فيلامنت','Filament spool')}</button></div>
 <div class="sum"><span>${T('البكرات','Spools')} <b>${all.filter(s=>num(s.remainingG)>0).length}</b></span><span>${T('المتاح','Available')} <b>${fmt(g/1000)} ${T('كجم','kg')}</b></span><span>${T('قيمة المتبقي','Remaining value')} <b>${money(v)}</b></span><span>${T('قربت تخلص','Running low')} <b>${all.filter(s=>isLow(s)&&num(s.remainingG)>0).length}</b></span></div>
 ${L.length?`<div class="cards">${L.map(s=>`<div class="card ${isLow(s)?'low':''}">${ring(s)}<div><h4>${esc(s.brand)} ${esc(V(s.material))}</h4><p>${esc(s.color)}${s.slot?' · '+esc(s.slot):''}</p>
 <div class="meter"><i style="width:${(pct(s)*100).toFixed(1)}%;background:${hexOk(s.hex)}"></i></div>
 <p><b style="color:var(--ink)">${fmt(s.remainingG)}</b> ${T('من','of')} ${fmt(s.totalG)} ${G()} · ${fmt(cpg(s))} ${esc(cur())}/${G()}</p>${isLow(s)?`<p style="color:var(--acc)">${num(s.remainingG)<=0?T('خلصت','Empty'):T('قربت تخلص','Running low')}</p>`:''}</div>
 <div class="acts"><button class="btn s" data-use="${esc(s.id)}" type="button">${T('خصم استهلاك','Log usage')}</button><button class="btn s g" data-edit="spools:${esc(s.id)}" type="button">${T('تعديل','Edit')}</button><button class="btn s g" data-dup="${esc(s.id)}" type="button">${T('نسخة جديدة','Duplicate')}</button><button class="btn s g" data-del="spools:${esc(s.id)}" type="button">${T('حذف','Delete')}</button></div></div>`).join('')}</div>`:`<p class="empty">${T('مفيش بكرات هنا. أضف بكرة جديدة — وتقدر تسجّلها كمصروف في نفس الخطوة.','No spools here. Add one — it can be logged as an expense in the same step.')}</p>`}
 </div></section>`;
}
function jobs(){
 const q=F.jq.trim().toLowerCase();
 const L=S.jobs.filter(j=>(!F.jmonth||(j.date||'').startsWith(F.jmonth))&&(!q||[j.name,j.client,j.notes].join(' ').toLowerCase().includes(q))).sort(byDate);
 const rev=L.filter(sold).reduce((a,j)=>a+num(j.sale),0),cost=L.reduce((a,j)=>a+num(j.cost),0),soldCost=L.filter(sold).reduce((a,j)=>a+num(j.cost),0),gr=L.reduce((a,j)=>a+num(j.grams),0),hr=L.reduce((a,j)=>a+num(j.hours),0),fail=L.filter(j=>j.status==='فاشل').reduce((a,j)=>a+num(j.cost),0);
 return `<section class="band"><div class="wrap">
 <div class="toolbar"><input class="grow" id="jq" type="search" placeholder="${T('دوّر باسم الشغلانة أو العميل','Search job or client')}" value="${esc(F.jq)}">
 <select id="jm"><option value="">${T('كل الشهور','All months')}</option>${monthsOf(S.jobs).map(m=>`<option value="${esc(m)}" ${m===F.jmonth?'selected':''}>${esc(mLabel(m))}</option>`).join('')}</select>
 <button class="btn" data-smart type="button">${ico('spark',18)}${T('إدخال ذكي','Smart add')}</button>
 <button class="btn p" data-new="jobs" type="button">+ ${T('طباعة / طلب','Print / order')}</button></div>
 <div class="sum"><span>${T('الطباعات','Prints')} <b>${L.length}</b></span><span>${T('الاستهلاك','Used')} <b>${fmt(gr)} ${G()} · ${fmt(hr)} ${T('ساعة','h')}</b></span><span>${T('المبيعات','Sales')} <b>${money(rev)}</b></span><span>${T('ربح المبيعات','Profit on sales')} <b class="${rev-soldCost<0?'neg':'pos'}">${money(rev-soldCost)}</b></span><span>${T('تكلفة كل الطباعات','Cost of all prints')} <b>${money(cost)}</b></span><span>${T('خسارة الفاشل','Lost to failures')} <b class="${fail?'neg':''}">${money(fail)}</b></span></div>
 ${L.length?`<table class="stack"><thead><tr><th>${T('التاريخ','Date')}</th><th>${T('الشغلانة','Job')}</th><th>${T('الخامة','Filament')}</th><th class="n">${G()}</th><th class="n">${T('ساعات','Hours')}</th><th class="n">${T('التكلفة','Cost')}</th><th class="n">${T('البيع','Sale')}</th><th class="n">${T('الربح','Profit')}</th><th>${T('الحالة','Status')}</th><th></th></tr></thead><tbody>
 ${L.map(j=>{const sp=S.spools.find(s=>s.id===j.spoolId),pr=num(j.sale)-num(j.cost);return `<tr><td style="white-space:nowrap">${esc(j.date)}</td><td><b>${esc(j.name)}</b>${j.client?`<br><small style="color:var(--mute)">${esc(j.client)}</small>`:''}</td><td><span class="sw" style="display:inline-block;vertical-align:middle;background:${hexOk(sp?sp.hex:j.hex)}"></span> ${esc(sp?spoolName(sp):(j.spoolLabel||'—'))}</td><td class="n">${fmt(j.grams)}</td><td class="n">${fmt(j.hours)}</td><td class="n">${money(j.cost)}</td><td class="n">${sold(j)?money(j.sale):'—'}</td><td class="n ${sold(j)?(pr<0?'neg':'pos'):''}">${sold(j)?money(pr):'—'}</td><td><span class="tag ${sold(j)?'ok':j.status==='فاشل'?'bad':''}">${esc(V(j.status))}</span></td>
 <td class="a"><button class="btn s g" data-edit="jobs:${esc(j.id)}" type="button">${T('تعديل','Edit')}</button><button class="btn s g" data-del="jobs:${esc(j.id)}" type="button">${T('حذف','Delete')}</button></td></tr>`}).join('')}</tbody></table>`:`<p class="empty">${T('مفيش طباعات متسجلة. كل طباعة بتخصم الجرامات من البكرة وتحسب التكلفة والربح لوحدها.','No prints yet. Each print deducts grams from its spool and works out cost and profit.')}</p>`}
 </div></section>`;
}
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
let FEED=null; // token
function feedUrl(kind){return `${CFG.url}/functions/v1/feed?t=${FEED}&kind=${kind}&lang=${LANG}`}
function prefs(){
 const inst=standalone()?`<p>${T('التطبيق متثبت على الجهاز ده ✓','Installed on this device ✓')}</p>`:INSTALL?`<button class="btn p" id="inst" type="button">${T('ثبّت التطبيق على الجهاز ده','Install the app on this device')}</button>`:isIOS()?`<ol class="steps"><li>${T('افتح الموقع من <b>Safari</b>.','Open the site in <b>Safari</b>.')}</li><li>${T('اضغط زرار المشاركة (المربع اللي طالع منه سهم).','Tap Share (the square with an arrow).')}</li><li>${T('اختار <b>Add to Home Screen</b>.','Choose <b>Add to Home Screen</b>.')}</li></ol>`:`<p>${T('من قايمة المتصفح (⋮) اختار <b>Install app</b>.','From the browser menu (⋮) choose <b>Install app</b>.')}</p>`;
 const feedHtml=FEED?`<div class="feeds">${KINDS.map(k=>`<div class="feed"><span>${({expenses:T('الفواتير','Invoices'),spools:T('المخزون','Stock'),jobs:T('الطباعات','Prints')})[k]}</span><input readonly value="${esc(feedUrl(k))}" dir="ltr"><button class="btn s" data-copy="${esc(feedUrl(k))}" type="button">${T('نسخ','Copy')}</button></div>`).join('')}</div>
 <details class="how"><summary>${T('أستخدمه إزاي؟','How do I use it?')}</summary>
 <p><b>Google Sheets:</b> ${T('في أي خلية اكتب','in any cell type')} <code dir="ltr">=IMPORTDATA("${T('اللينك','link')}")</code> — ${T('بيتحدث لوحده كل ساعة تقريبًا.','it refreshes by itself about every hour.')}</p>
 <p><b>Excel:</b> Data → From Web → ${T('الصق اللينك','paste the link')} → Load. ${T('وللتحديث: Data → Refresh All (أو فعّل التحديث التلقائي من Query Properties).','To update: Data → Refresh All (or set auto-refresh in Query Properties).')}</p>
 <p class="mute">${T('اللينك سري: أي حد معاه يقدر يقرا البيانات دي (من غير ما يعدّل). لو اتسرب، اعمل لينك جديد.','The link is secret: anyone with it can read this data (not change it). If it leaks, make a new one.')}</p></details>
 <div class="toolbar"><button class="btn" id="feedNew" type="button">${T('اعمل لينك جديد (يلغي القديم)','New link (revokes the old one)')}</button><button class="btn g" id="feedOff" type="button">${T('إلغاء المزامنة','Turn off')}</button></div>`:`<button class="btn p" id="feedNew" type="button">${ico('sheet',18)} ${T('اعمل لينك مزامنة','Create sync link')}</button>`;
 return `<section class="band"><div class="wrap pref">
 <h3>${T('اللغة','Language')}</h3><div class="chips" style="margin-bottom:8px"><button class="chip ${LANG==='ar'?'on':''}" data-lang="ar" type="button">العربية</button><button class="chip ${LANG==='en'?'on':''}" data-lang="en" type="button">English</button></div>
 <section><h3>${T('الحسابات الافتراضية','Defaults')}</h3>
 <form class="frm" id="pf">
 ${fieldHTML({k:'cur',l:T('العملة','Currency')},P.cur)}${fieldHTML({k:'kwh',l:T('سعر الكيلووات ساعة','Price per kWh'),t:'number'},P.kwh)}
 ${fieldHTML({k:'watts',l:T('متوسط استهلاك الطابعة (وات)','Average printer draw (W)'),t:'number'},P.watts)}${fieldHTML({k:'margin',l:T('هامش الربح المقترح %','Suggested margin %'),t:'number'},P.margin)}
 ${fieldHTML({k:'low',l:T('حد التنبيه الافتراضي للبكرة (جم)','Default low-stock alert (g)'),t:'number'},P.low)}
 <div class="fld" style="align-self:end"><button class="btn p" type="submit">${T('حفظ الإعدادات','Save settings')}</button></div></form></section>
 <section><h3>${T('Excel و Google Sheets','Excel & Google Sheets')}</h3>
 <p class="mute">${T('تصدير ملف Excel فيه كل البيانات، أو استيراد من ملف Excel/CSV بنفس الأعمدة.','Export everything to an Excel file, or import from an Excel/CSV file with the same columns.')}</p>
 <div class="toolbar"><button class="btn" id="xlsxOut" type="button">${ico('sheet',18)} ${T('تصدير Excel','Export Excel')}</button>
 <label class="btn" style="cursor:pointer">${T('استيراد من Excel / CSV','Import Excel / CSV')}<input type="file" id="xlsxIn" accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></label></div>
 <h4 style="margin:18px 0 6px">${T('مزامنة تلقائية مع شيت','Live sync to a sheet')}</h4>
 <p class="mute">${T('لينك سري لكل جدول؛ Google Sheets أو Excel بيسحب منه ويتحدث لوحده. (اتجاه واحد: من التطبيق للشيت.)','A secret link per table; Google Sheets or Excel pulls from it and keeps updating. (One way: app → sheet.)')}</p>
 <div id="feedBox">${feedHtml}</div></section>
 <section><h3>${T('تثبيت التطبيق','Install the app')}</h3>${inst}</section>
 <section><h3>${T('الحساب والمزامنة','Account & sync')}</h3><div class="acct"><span class="grow" dir="ltr" style="text-align:start">${esc(USER.email||'')}</span><button class="btn" id="syncNow" type="button">${T('مزامنة الآن','Sync now')}</button><button class="btn" id="logout" type="button">${T('تسجيل خروج','Sign out')}</button></div>
 <p class="mute">${T('التعديلات بتتحفظ على الجهاز فورًا وبتترفع لحسابك أول ما يكون فيه نت.','Changes save on the device instantly and upload as soon as you are online.')}</p></section>
 <section><h3>${T('نسخة احتياطية','Backup')}</h3>
 <div class="toolbar"><button class="btn" data-x="json" type="button">${T('نسخة احتياطية كاملة (JSON)','Full backup (JSON)')}</button>
 <label class="btn" style="cursor:pointer">${T('استرجاع من نسخة احتياطية','Restore a backup')}<input type="file" id="imp" accept="application/json,.json" hidden></label></div></section>
 </div></section>`;
}

/* ================= forms ================= */
function fieldHTML(f,v){
 const id='f_'+f.k;let inp;
 if(f.t==='select')inp=`<select id="${id}" name="${f.k}">${f.opts.map(o=>{const[val,lab]=Array.isArray(o)?o:[o,V(o)];return `<option value="${esc(val)}" ${String(val)===String(v??'')?'selected':''}>${esc(lab)}</option>`}).join('')}</select>`;
 else if(f.t==='area')inp=`<textarea id="${id}" name="${f.k}" rows="2">${esc(v)}</textarea>`;
 else if(f.t==='check')return `<label class="chk full"><input type="checkbox" id="${id}" name="${f.k}" ${v?'checked':''}> ${esc(f.l)}</label>`;
 else if(f.t==='file')inp=`<input type="file" id="${id}" name="${f.k}" accept="image/*,application/pdf">`;
 else inp=`<input id="${id}" name="${f.k}" type="${f.t||'text'}" ${f.t==='number'?'step="any" min="0" inputmode="decimal"':''} value="${esc(v)}" ${f.req?'required':''} ${f.ph?`placeholder="${esc(f.ph)}"`:''} ${f.ac?`autocomplete="${f.ac}"`:''} ${f.dir?`dir="${f.dir}"`:''}>`;
 return `<label class="fld${f.full?' full':''}"><span>${esc(f.l)}${f.req?' *':''}</span>${inp}</label>`;
}
function schema(kind,isNew,item){
 if(kind==='expenses')return[{k:'date',l:T('التاريخ','Date'),t:'date',req:1},{k:'amount',l:T('المبلغ','Amount'),t:'number',req:1},{k:'vendor',l:T('المورّد / المحل','Vendor / shop'),req:1},{k:'category',l:T('التصنيف','Category'),t:'select',opts:CATS},{k:'invNo',l:T('رقم الفاتورة','Invoice no.')},{k:'pay',l:T('طريقة الدفع','Payment'),t:'select',opts:PAY},{k:'notes',l:T('التفاصيل / الأصناف','Details / items'),t:'area',full:1},{k:'receipt',l:EDIT&&EDIT.file?T('صورة الفاتورة: هتتحفظ الصورة اللي حللتها — أو اختار غيرها','Receipt: the analysed file will be attached — or pick another'):item&&item.receiptPath?T('استبدال صورة الفاتورة','Replace receipt'):T('صورة الفاتورة — صوّرها أو اختارها (اختياري)','Receipt photo — snap or pick (optional)'),t:'file',full:1}];
 if(kind==='spools')return[{k:'brand',l:T('الماركة','Brand'),req:1,ph:'Bambu, eSun, Sunlu…'},{k:'material',l:T('الخامة','Material'),t:'select',opts:MATS},{k:'color',l:T('اسم اللون','Colour name'),req:1},{k:'hex',l:T('اللون','Colour'),t:'color'},{k:'totalG',l:T('وزن البكرة (جم)','Spool weight (g)'),t:'number',req:1},{k:'remainingG',l:T('المتبقي (جم)','Remaining (g)'),t:'number'},{k:'price',l:T('سعر البكرة','Spool price'),t:'number',req:1},{k:'vendor',l:T('اتشرت من','Bought from')},{k:'date',l:T('تاريخ الشراء','Purchase date'),t:'date'},{k:'slot',l:T('المكان / خانة الـAMS','Location / AMS slot')},{k:'low',l:T('نبّهني لما توصل (جم)','Alert me at (g)'),t:'number'},...(isNew?[{k:'qty',l:T('عدد البكرات المتطابقة','Number of identical spools'),t:'number'}]:[]),{k:'notes',l:T('ملاحظات (حرارة، إعدادات…)','Notes (temps, settings…)'),t:'area',full:1},...(isNew?[{k:'addExp',l:T('سجّلها كمصروف في الفواتير كمان','Also log it as an expense'),t:'check'}]:[])];
 const opts=S.spools.filter(s=>num(s.remainingG)>0||(item&&s.id===item.spoolId)).map(s=>[s.id,`${spoolName(s)} — ${fmt(s.remainingG)} ${G()}`]);
 return[{k:'name',l:T('اسم الشغلانة','Job name'),req:1,full:1},{k:'date',l:T('التاريخ','Date'),t:'date',req:1},{k:'status',l:T('الحالة','Status'),t:'select',opts:STAT},{k:'spoolId',l:T('البكرة المستخدمة','Spool used'),t:'select',opts:[['',T('— بدون خصم من المخزون —','— don\'t deduct from stock —')],...opts],full:1},{k:'grams',l:T('الفيلامنت المستهلك (جم)','Filament used (g)'),t:'number',req:1},{k:'hours',l:T('مدة الطباعة (ساعات)','Print time (hours)'),t:'number'},{k:'extra',l:T('تكاليف إضافية (تغليف، قطع…)','Extra costs (packaging, parts…)'),t:'number'},{k:'sale',l:T('سعر البيع','Sale price'),t:'number'},{k:'client',l:T('العميل','Client')},{k:'notes',l:T('ملاحظات','Notes'),t:'area',full:1}];
}
const TITLES=()=>({expenses:T('فاتورة / مصروف','invoice / expense'),spools:T('بكرة فيلامنت','filament spool'),jobs:T('طباعة / طلب','print / order')});
let EDIT=null;
function openModal(html){$('#md').innerHTML=html;$('#ov').hidden=false;const f=$('#md input:not([type=hidden]):not([type=file]),#md select,#md textarea,#md button');f&&f.focus({preventScroll:true})}
function closeModal(){$('#ov').hidden=true;EDIT=null;stopMic()}
const xBtn=()=>`<button class="btn s g" data-close type="button" aria-label="${T('إغلاق','Close')}">${T('إغلاق','Close')}</button>`;
function openForm(kind,id,preset,ai){
 const item=id?S[kind].find(x=>x.id===id):null,isNew=!item;
 const d=item||Object.assign({date:today()},kind==='spools'?{totalG:1000,hex:'#1f1f1f',qty:1,addExp:true,low:P.low,material:'PLA'}:{},kind==='jobs'?{status:'مباع',hours:'',extra:''}:{},kind==='expenses'?{category:'فيلامنت',pay:'كاش'}:{},preset||{});
 EDIT={kind,item,file:ai&&ai.file||null,items:ai&&ai.items||null};
 const aiNote=ai?`<div class="ainote">${ico('spark',18)}<span><b>${T('Claude فهم:','Claude read:')}</b> ${esc(ai.summary||'')}${ai.confidence==='low'?` <em>${T('(مش متأكد — راجع الأرقام)','(not sure — check the numbers)')}</em>`:''}<small>${T('راجع وعدّل لو محتاج، وبعدين احفظ.','Review, fix anything, then save.')}</small></span></div>`:'';
 const itemsHtml=EDIT.items&&EDIT.items.length?`<div class="aiitems full"><b>${T('بكرات في الفاتورة — تتضاف للمخزون:','Spools on this invoice — add to stock:')}</b>${EDIT.items.map((s,i)=>`<label class="chk"><input type="checkbox" name="ai_${i}" checked> <span class="sw" style="background:${hexOk(s.hex)}"></span> ${esc(s.qty)} × ${esc(spoolName(s))} (${fmt(s.totalG)} ${G()}) — ${money(s.price)}</label>`).join('')}</div>`:'';
 openModal(`<h3>${isNew?T('إضافة','Add'):T('تعديل','Edit')} ${TITLES()[kind]}${xBtn()}</h3>${aiNote}
 <form class="frm" id="ef">${schema(kind,isNew,item).map(f=>fieldHTML(f,d[f.k])).join('')}${itemsHtml}${kind==='jobs'?'<div class="prev" id="jprev"></div>':''}</form>
 <div class="mdf"><button class="btn p" type="submit" form="ef">${T('حفظ','Save')}</button><button class="btn" data-close type="button">${T('إلغاء','Cancel')}</button></div>`);
 if(kind==='jobs')jobPreview();
}
function readForm(form,kind){
 const o={};schema(kind,!EDIT.item,EDIT.item).forEach(f=>{const el=form.elements[f.k];if(!el)return;
  if(f.t==='number')o[f.k]=el.value===''?'':num(el.value);else if(f.t==='check')o[f.k]=el.checked;else if(f.t==='file')o[f.k]=el.files[0]||null;else o[f.k]=el.value.trim()});
 return o;
}
function jobCost(o){
 const sp=S.spools.find(s=>s.id===o.spoolId),mat=num(o.grams)*cpg(sp),elec=num(o.hours)*num(P.watts)/1000*num(P.kwh);
 return{mat,elec,cost:mat+elec+num(o.extra)};
}
function jobPreview(){
 const f=$('#ef');if(!f||!$('#jprev'))return;const o=readForm(f,'jobs'),c=jobCost(o),sug=c.cost*(1+num(P.margin)/100),pr=num(o.sale)-c.cost;
 $('#jprev').innerHTML=`<span>${T('الخامة','Material')}<b>${money(c.mat)}</b></span><span>${T('الكهرباء','Electricity')}<b>${money(c.elec)}</b></span><span>${T('التكلفة الكلية','Total cost')}<b>${money(c.cost)}</b></span><span>${T('سعر مقترح','Suggested price')} (${fmt(P.margin)}%)<b>${money(Math.ceil(sug))}</b></span>${o.sale!==''?`<span>${T('ربحك','Your profit')}<b class="${pr<0?'neg':'pos'}">${money(pr)}</b></span>`:''}`;
}
async function shrink(file,max=1800){
 if(!/^image\//.test(file.type)||file.type==='image/gif')return file;
 try{
  const bmp=await createImageBitmap(file,{imageOrientation:'from-image'});
  const k=Math.min(1,max/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');
  c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
  const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));return b&&(b.size<file.size||!/jpeg|png|webp/.test(file.type))?b:file;
 }catch(e){return file}
}
async function uploadReceipt(file,expId){
 const blob=await shrink(file),ext=blob.type==='application/pdf'?'pdf':blob.type==='image/png'?'png':'jpg';
 const path=`${USER.id}/${expId}-${Date.now().toString(36)}.${ext}`;
 const {error}=await SB.storage.from('receipts').upload(path,blob,{contentType:blob.type||'image/jpeg',upsert:true});
 if(error)throw error;return path;
}
async function showReceipt(id){
 const e=S.expenses.find(x=>x.id===id);if(!e||!e.receiptPath)return;
 if(!navigator.onLine)return toast(T('عرض الصورة محتاج نت','Viewing the receipt needs a connection'));
 openModal(`<h3>${T('فاتورة','Receipt')} ${esc(e.vendor)}${xBtn()}</h3><div class="rcv" id="rcv"><p class="empty">${T('بيحمّل…','Loading…')}</p></div>`);
 const {data,error}=await SB.storage.from('receipts').createSignedUrl(e.receiptPath,600);
 if(error||!data){$('#rcv').innerHTML=`<p class="empty">${T('مش قادر أجيب الصورة.','Could not load the receipt.')}</p>`;return}
 const u=data.signedUrl;if(!/^https:\/\//.test(u))return;
 $('#rcv').innerHTML=/\.pdf$/i.test(e.receiptPath)?`<p><a class="btn p" href="${esc(u)}" target="_blank" rel="noopener">${T('فتح ملف PDF','Open PDF')}</a></p>`:`<a href="${esc(u)}" target="_blank" rel="noopener"><img alt="" src="${esc(u)}"></a>`;
}
async function submitForm(form){
 const{kind,item}=EDIT,o=readForm(form,kind);
 if(kind==='expenses'){
  const rec={...(item||{}),...o,id:item?item.id:newId(),amount:num(o.amount)};delete rec.receipt;
  const file=o.receipt||EDIT.file,picked=(EDIT.items||[]).filter((s,i)=>form.elements['ai_'+i]&&form.elements['ai_'+i].checked);
  closeModal();
  if(file){
   if(!navigator.onLine)toast(T('الفاتورة اتسجلت — الصورة محتاجة نت، ضيفها بعدين من "تعديل"','Saved — the receipt needs a connection; add it later via Edit'));
   else{toast(T('بيرفع صورة الفاتورة…','Uploading receipt…'));try{const old=rec.receiptPath;rec.receiptPath=await uploadReceipt(file,rec.id);if(old&&old!==rec.receiptPath)SB.storage.from('receipts').remove([old]).catch(()=>{})}catch(e){console.error(e);toast(T('رفع الصورة فشل، الفاتورة اتسجلت من غيرها','Receipt upload failed; the invoice was saved without it'))}}
  }
  const ids=[];
  for(const s of picked){const n=Math.max(1,Math.min(50,Math.round(num(s.qty)||1)));for(let i=0;i<n;i++){const id=newId();ids.push(id);await put('spools',{id,brand:s.brand,material:s.material,color:s.color,hex:s.hex,totalG:s.totalG,remainingG:s.totalG,price:s.price,vendor:rec.vendor,date:rec.date,slot:'',low:P.low,notes:''})}}
  if(ids.length)rec.spoolIds=[...(rec.spoolIds||[]),...ids];
  await put('expenses',rec);
  toast(ids.length?T(`اتسجلت الفاتورة واتضافت ${ids.length} بكرة للمخزون`,`Invoice saved and ${ids.length} spool(s) added to stock`):item?T('اتعدلت الفاتورة','Invoice updated'):T('اتسجلت الفاتورة','Invoice saved'));
  if(!item&&!picked.length&&!(EDIT&&EDIT.items)&&rec.category==='فيلامنت')toast(T('تحب تضيف البكرات دي للمخزون؟','Add these spools to stock?'),{label:T('أضف للمخزون','Add to stock'),fn:()=>openForm('spools',null,{price:'',vendor:rec.vendor,date:rec.date,addExp:false})});
  return;
 }
 if(kind==='spools'){
  const base={brand:o.brand,material:o.material,color:o.color,hex:hexOk(o.hex),totalG:num(o.totalG),remainingG:o.remainingG===''?num(o.totalG):Math.min(num(o.remainingG),num(o.totalG)),price:num(o.price),vendor:o.vendor,date:o.date,slot:o.slot,low:o.low===''?P.low:num(o.low),notes:o.notes};
  closeModal();
  if(item){await put('spools',{...item,...base});toast(T('اتعدلت البكرة','Spool updated'));return}
  const n=Math.max(1,Math.min(50,Math.round(num(o.qty)||1))),ids=[];
  for(let i=0;i<n;i++){const id=newId();ids.push(id);await put('spools',{...base,id})}
  if(o.addExp)await put('expenses',{id:newId(),date:base.date||today(),vendor:base.vendor||base.brand,category:'فيلامنت',amount:base.price*n,pay:'كاش',invNo:'',notes:`${n} × ${[base.brand,base.material,base.color].join(' ')} (${fmt(base.totalG)} g)`,spoolIds:ids});
  toast(n>1?T(`اتضافت ${n} بكرات`,`${n} spools added`):T('اتضافت البكرة','Spool added'));return;
 }
 const c=jobCost(o),sp=S.spools.find(s=>s.id===o.spoolId);
 const rec={...(item||{}),...o,id:item?item.id:newId(),grams:num(o.grams),hours:num(o.hours),extra:num(o.extra),sale:num(o.sale),matCost:c.mat,elecCost:c.elec,cost:c.cost,spoolLabel:sp?[sp.brand,sp.material,sp.color].join(' '):'',hex:sp?sp.hex:''};
 closeModal();
 await adjustSpools(item?{[item.spoolId]:num(item.grams)}:{},{[rec.spoolId]:-rec.grams});
 await put('jobs',rec);toast(item?T('اتعدلت الطباعة','Print updated'):T('اتسجلت الطباعة','Print saved')+(sp?T(` واتخصم ${fmt(rec.grams)} جم`,` — ${fmt(rec.grams)} g deducted`):''));
}
async function adjustSpools(...deltas){
 const tot={};deltas.forEach(d=>Object.entries(d).forEach(([k,v])=>{if(k&&k!=='undefined')tot[k]=(tot[k]||0)+v}));
 for(const[id,v]of Object.entries(tot)){if(!v)continue;const s=S.spools.find(x=>x.id===id);if(!s)continue;await put('spools',{...s,remainingG:Math.max(0,Math.round((num(s.remainingG)+v)*10)/10)})}
}
async function remove(kind,id){
 const it=S[kind].find(x=>x.id===id);if(!it)return;
 if(kind==='jobs')await adjustSpools({[it.spoolId]:num(it.grams)});
 await del(kind,id);
 toast(T('اتحذف','Deleted'),{label:T('تراجع','Undo'),fn:async()=>{if(kind==='jobs')await adjustSpools({[it.spoolId]:-num(it.grams)});await put(kind,it)}});
}
function useForm(id){
 const s=S.spools.find(x=>x.id===id);if(!s)return;
 openModal(`<h3>${T('خصم استهلاك','Log usage')}${xBtn()}</h3><p>${esc(spoolName(s))} — ${T('متبقي','remaining')} ${fmt(s.remainingG)} ${G()}</p>
 <form class="frm" id="uf" data-id="${esc(s.id)}">${fieldHTML({k:'g',l:T('جرامات اتستهلكت','Grams used'),t:'number',req:1},'')}${fieldHTML({k:'set',l:T('أو اكتب المتبقي الفعلي بعد الوزن (جم)','Or enter the weighed remaining (g)'),t:'number'},'')}</form>
 <p class="mute" style="font-size:14px">${T('نصيحة: وزن البكرة الفاضية غالبًا 200–250 جم؛ اطرحه من الوزن على الميزان.','Tip: an empty spool usually weighs 200–250 g; subtract it from the scale reading.')}</p>
 <div class="mdf"><button class="btn p" type="submit" form="uf">${T('خصم','Deduct')}</button><button class="btn" data-close type="button">${T('إلغاء','Cancel')}</button></div>`);
 $('#f_set').addEventListener('input',e=>$('#f_g').required=e.target.value==='');
}

/* ================= smart add (Claude) ================= */
let MIC=null,SMARTFILE=null;
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
function openSmart(){
 SMARTFILE=null;
 openModal(`<h3>${ico('spark',22)} ${T('إدخال ذكي','Smart add')}${xBtn()}</h3>
 <p class="mute">${T('ابعت أي حاجة من دول — أو أكتر من واحدة — وClaude هيملالك الفورم، وانت تراجع وتحفظ.','Give it any of these — or several — and Claude fills in the form for you to review and save.')}</p>
 <div class="smart">
 <label class="sbtn" for="sfile">${ico('camera',26)}<span><b>${T('صورة أو PDF','Photo or PDF')}</b><small id="sfname">${T('صوّر الفاتورة أو اختار ملف','Snap the invoice or pick a file')}</small></span></label>
 <input type="file" id="sfile" accept="image/*,application/pdf" hidden>
 <div class="sbox"><label for="stext"><b>${ico('mic',20)} ${T('اكتب أو اتكلم','Type or speak')}</b></label>
 <textarea id="stext" rows="3" placeholder="${T('مثال: اشتريت 2 بكرة PLA أسود من أمازون بـ 1800 — أو: طبعت ميدالية 40 جرام في ساعتين وبعتها بـ 150','e.g. Bought 2 black PLA spools from Amazon for 1800 — or: printed a keychain, 40 g, 2 hours, sold for 150')}"></textarea>
 ${SR?`<button class="btn" id="micBtn" type="button">${ico('mic',18)} <span>${T('اتكلم','Speak')}</span></button>`:`<p class="mute small">${T('للكلام: دوس على المايك اللي في الكيبورد بتاعك.','To speak: use the microphone key on your keyboard.')}</p>`}</div>
 <div class="sbox"><label for="surl"><b>${ico('link',20)} ${T('لينك','Link')}</b></label><input id="surl" type="url" dir="ltr" inputmode="url" placeholder="https://…  (${T('فاتورة PDF، صورة، أو صفحة طلب','PDF invoice, image, or order page')})"></div>
 </div><p class="err" id="serr"></p>
 <div class="mdf"><button class="btn p" id="sgo" type="button">${ico('spark',18)} ${T('حلّل','Analyse')}</button><button class="btn" data-close type="button">${T('إلغاء','Cancel')}</button></div>`);
}
function stopMic(){if(MIC){try{MIC.stop()}catch(e){}MIC=null}}
function toggleMic(){
 if(MIC){stopMic();$('#micBtn span').textContent=T('اتكلم','Speak');$('#micBtn').classList.remove('rec');return}
 const r=new SR();r.lang=LANG==='en'?'en-US':'ar-EG';r.interimResults=true;r.continuous=true;
 const ta=$('#stext'),base=ta.value?ta.value.trim()+' ':'';
 r.onresult=e=>{let s='';for(let i=0;i<e.results.length;i++)s+=e.results[i][0].transcript;ta.value=base+s};
 r.onerror=e=>{$('#serr').textContent=e.error==='not-allowed'?T('اسمح للمتصفح يستخدم المايك','Allow microphone access'):T('المايك مش شغال هنا — استخدم مايك الكيبورد','Mic unavailable here — use the keyboard mic')};
 r.onend=()=>{MIC=null;const b=$('#micBtn');if(b){b.classList.remove('rec');b.querySelector('span').textContent=T('اتكلم','Speak')}};
 try{r.start();MIC=r;$('#micBtn').classList.add('rec');$('#micBtn span').textContent=T('وقّف','Stop')}catch(e){}
}
const toB64=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=rej;r.readAsDataURL(b)});
async function runSmart(){
 const text=$('#stext').value.trim(),url=$('#surl').value.trim(),file=SMARTFILE;
 if(!text&&!url&&!file){$('#serr').textContent=T('ابعت صورة أو اكتب حاجة أو حط لينك','Add a photo, some text or a link');return}
 if(url&&!/^https:\/\//i.test(url)){$('#serr').textContent=T('اللينك لازم يبدأ بـ https://','The link must start with https://');return}
 if(!navigator.onLine){$('#serr').textContent=T('الإدخال الذكي محتاج نت','Smart add needs a connection');return}
 stopMic();const go=$('#sgo');go.disabled=true;go.innerHTML=`<span class="spin"></span> ${T('بيحلل…','Analysing…')}`;$('#serr').textContent='';
 try{
  let fileP=null;
  if(file){const b=file.type==='application/pdf'?file:await shrink(file,1600);if(b.size>9*1024*1024)throw{msg:T('الملف كبير قوي (أقصى حاجة 9 ميجا)','File too large (max 9 MB)')};fileP={type:b.type||'image/jpeg',data:await toB64(b)}}
  const {data,error}=await SB.functions.invoke('extract',{body:{text,url,file:fileP,today:today(),lang:LANG}});
  if(error){let code='';try{code=(await error.context.json()).error}catch(e){}
   throw{msg:code==='missing_key'||code==='bad_key'?T('الإدخال الذكي لسه مش متفعّل — مفتاح Claude ناقص في Supabase.','Smart add is not set up yet — the Claude key is missing in Supabase.'):code==='link_failed'?T('مش قادر أفتح اللينك ده (ممكن محتاج تسجيل دخول). نزّل الفاتورة وارفعها كملف.','Could not open that link (it may need a login). Download the invoice and upload it instead.'):code==='rate_limited'?T('طلبات كتير — جرّب كمان دقيقة','Too many requests — try again in a minute'):/Failed to send|FunctionsFetchError/.test(error.name||'')?T('الخدمة مش متاحة دلوقتي — اتأكد إن الـ function اتنشرت','Service unavailable — check the function is deployed'):T('التحليل فشل، جرّب تاني','Analysis failed, try again')}}
  applyAI(data.result,file);
 }catch(e){console.error(e);if($('#sgo')){$('#serr').textContent=e.msg||T('التحليل فشل، جرّب تاني','Analysis failed, try again');go.disabled=false;go.innerHTML=`${ico('spark',18)} ${T('حلّل','Analyse')}`}}
}
function applyAI(r,file){
 const meta={summary:r.summary,confidence:r.confidence};
 if(r.kind==='expense'){
  const e=r.expense,items=(r.filament_items||[]).map(s=>({brand:s.brand||'',material:MATS.includes(s.material)?s.material:'أخرى',color:s.color_name||'',hex:hexOk(s.color_hex),totalG:num(s.weight_g)||1000,qty:Math.max(1,Math.round(num(s.qty)||1)),price:num(s.unit_price)}));
  const keepFile=file&&(/^image\//.test(file.type)||file.type==='application/pdf')?file:null;
  openForm('expenses',null,{date:/^\d{4}-\d{2}-\d{2}$/.test(e.date)?e.date:today(),amount:num(e.total)||'',vendor:e.vendor||'',category:AI_CAT[e.category]||'أخرى',invNo:e.invoice_no||'',pay:AI_PAY[e.payment]||'كاش',notes:e.notes||''},{...meta,file:keepFile,items});
 }else if(r.kind==='job'){
  const j=r.job,hint=[j.material_hint,j.color_hint].join(' ').toLowerCase().trim();
  const sp=hint?S.spools.filter(s=>num(s.remainingG)>0).map(s=>({s,sc:[s.material,s.color,s.brand].filter(Boolean).reduce((a,w)=>a+(hint.includes(String(w).toLowerCase())?1:0),0)})).sort((a,b)=>b.sc-a.sc)[0]:null;
  openForm('jobs',null,{name:j.name||'',client:j.client||'',grams:num(j.grams)||'',hours:num(j.hours)||'',sale:num(j.sale)||'',status:AI_STAT[j.status]||'مباع',spoolId:sp&&sp.sc>0?sp.s.id:''},meta);
 }else{$('#serr').textContent=T('Claude مش متأكد ده فاتورة ولا طباعة — وضّح أكتر واكتب تفاصيل.','Claude could not tell if this is an invoice or a print — add more detail.');const go=$('#sgo');go.disabled=false;go.innerHTML=`${ico('spark',18)} ${T('حلّل','Analyse')}`}
}

/* ================= Excel ================= */
const COLS={expenses:[['date','التاريخ','Date'],['vendor','المورّد','Vendor'],['category','التصنيف','Category'],['invNo','رقم الفاتورة','Invoice no.'],['pay','الدفع','Payment'],['amount','المبلغ','Amount'],['notes','التفاصيل','Details']],
 spools:[['brand','الماركة','Brand'],['material','الخامة','Material'],['color','اللون','Color'],['hex','كود اللون','Color code'],['totalG','الوزن جم','Weight g'],['remainingG','المتبقي جم','Remaining g'],['price','السعر','Price'],['vendor','المورّد','Vendor'],['date','تاريخ الشراء','Purchased'],['slot','المكان','Location'],['notes','ملاحظات','Notes']],
 jobs:[['date','التاريخ','Date'],['name','الشغلانة','Job'],['client','العميل','Client'],['spoolLabel','الخامة','Filament'],['grams','جم','Grams'],['hours','ساعات','Hours'],['matCost','تكلفة الخامة','Material cost'],['elecCost','الكهرباء','Electricity'],['extra','إضافي','Extra'],['cost','التكلفة','Cost'],['sale','البيع','Sale'],['status','الحالة','Status'],['notes','ملاحظات','Notes']]};
const SHEET={expenses:['الفواتير','Invoices'],spools:['المخزون','Stock'],jobs:['الطباعات','Prints']};
const NUMF=['amount','totalG','remainingG','price','grams','hours','matCost','elecCost','extra','cost','sale'];
const ENUMF=['category','pay','status','material'];
let xlsxP=null;
function loadXLSX(){return xlsxP||(xlsxP=new Promise((res,rej)=>{if(window.XLSX)return res(window.XLSX);const s=document.createElement('script');s.src='vendor/xlsx.mini.min.js';s.onload=()=>res(window.XLSX);s.onerror=()=>{xlsxP=null;rej(new Error('xlsx'))};document.head.appendChild(s)}))}
function download(blob,fn){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=fn;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000)}
async function exportXLSX(){
 let X;try{X=await loadXLSX()}catch(e){return toast(T('مش قادر أحمّل أداة Excel — محتاج نت أول مرة','Could not load the Excel tool — needs a connection the first time'))}
 const wb=X.utils.book_new(),li=LANG==='en'?2:1;
 for(const k of KINDS){
  const rows=[...S[k]].sort(byDate).map(r=>COLS[k].map(c=>{const v=r[c[0]];return NUMF.includes(c[0])?(v===''||v==null?'':num(v)):ENUMF.includes(c[0])?V(v??''):(v??'')}));
  const ws=X.utils.aoa_to_sheet([COLS[k].map(c=>c[li]),...rows]);ws['!cols']=COLS[k].map(c=>({wch:c[0]==='notes'?36:14}));
  if(LANG==='ar')ws['!views']=[{RTL:true}];
  X.utils.book_append_sheet(wb,ws,SHEET[k][li-1]);
 }
 const out=X.write(wb,{bookType:'xlsx',type:'array'});
 download(new Blob([out],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),`print-ledger-${today()}.xlsx`);
}
const REV=Object.fromEntries(Object.entries(EN).map(([a,e])=>[e.toLowerCase(),a]));
const canon=v=>{const s=String(v??'').trim();return REV[s.toLowerCase()]||s};
const xlDate=v=>{if(typeof v==='number'&&v>20000&&v<80000){const d=new Date(Math.round((v-25569)*864e5));return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate())}const s=String(v??'').trim();const m=s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)||null;if(m)return m[1]+'-'+pad(m[2])+'-'+pad(m[3]);const m2=s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);return m2?m2[3]+'-'+pad(m2[2])+'-'+pad(m2[1]):s};
async function importXLSX(file){
 let X;try{X=await loadXLSX()}catch(e){return toast(T('مش قادر أحمّل أداة Excel','Could not load the Excel tool'))}
 let wb;try{wb=X.read(await file.arrayBuffer(),{type:'array',cellDates:false})}catch(e){return toast(T('مش قادر أقرا الملف ده','Could not read that file'))}
 const found=[];
 for(const name of wb.SheetNames){
  const rows=X.utils.sheet_to_json(wb.Sheets[name],{header:1,raw:true,defval:''});if(!rows.length)continue;
  const head=rows[0].map(h=>String(h).trim().toLowerCase());
  let best=null;for(const k of KINDS){const idx=COLS[k].map(c=>head.findIndex(h=>h===c[1].toLowerCase()||h===c[2].toLowerCase()||h===c[0].toLowerCase()));const hits=idx.filter(i=>i>=0).length;if(!best||hits>best.hits)best={k,idx,hits}}
  if(!best||best.hits<3)continue;
  const items=rows.slice(1).filter(r=>r.some(c=>String(c).trim()!=='')).map(r=>{const o={id:newId()};COLS[best.k].forEach((c,j)=>{const i=best.idx[j];if(i<0)return;let v=r[i];if(NUMF.includes(c[0]))v=v===''?'':num(v);else if(c[0]==='date')v=xlDate(v);else if(ENUMF.includes(c[0]))v=canon(v);else v=String(v??'').trim();o[c[0]]=v});
   if(best.k==='spools'){o.hex=hexOk(o.hex);o.totalG=o.totalG||1000;if(o.remainingG==='')o.remainingG=o.totalG;o.low=P.low}
   if(best.k==='jobs'&&!o.cost)o.cost=num(o.matCost)+num(o.elecCost)+num(o.extra);
   if(best.k==='expenses'){o.category=o.category||'أخرى';o.pay=o.pay||'كاش'}
   return o});
  if(items.length)found.push([best.k,items]);
 }
 if(!found.length)return toast(T('مالقيتش أعمدة معروفة — استخدم ملف متصدّر من التطبيق كقالب','No known columns found — use an exported file as the template'));
 openModal(`<h3>${T('استيراد من Excel','Import from Excel')}${xBtn()}</h3><p>${T('هيتضاف:','Will add:')} ${found.map(([k,l])=>`${l.length} ${SHEET[k][LANG==='en'?1:0]}`).join(T('، ',', '))}.</p><p class="mute">${T('كل صف بيتضاف كعنصر جديد — لو الملف ده متصدّر من التطبيق ومستورد قبل كده، هيتكرر.','Each row is added as a new item — importing the same file twice will duplicate it.')}</p><div class="mdf"><button class="btn p" id="xgo" type="button">${T('استيراد','Import')}</button><button class="btn" data-close type="button">${T('إلغاء','Cancel')}</button></div>`);
 $('#xgo').onclick=()=>{closeModal();let n=0;for(const[k,l]of found)for(const x of l){const it={...x,updated:Date.now()};S[k].push(it);queue(k,x.id,it,false);n++}saveCache();render();sync();toast(T(`اتضاف ${n} صف`,`${n} rows added`))};
}
async function loadFeed(){
 if(!navigator.onLine)return;
 const {data}=await SB.from('feed_tokens').select('token').maybeSingle();
 const t=data&&data.token||null;if(t!==FEED){FEED=t;if(view==='prefs')render()}
}
async function newFeed(){
 if(!navigator.onLine)return toast(T('محتاج نت','Needs a connection'));
 const a=new Uint8Array(24);crypto.getRandomValues(a);const token=[...a].map(b=>b.toString(16).padStart(2,'0')).join('');
 const {error}=await SB.from('feed_tokens').upsert({user_id:USER.id,token},{onConflict:'user_id'});
 if(error){console.error(error);return toast(T('مش قادر أعمل اللينك — اتأكد إن تحديث قاعدة البيانات اتعمل','Could not create the link — check the database update was run'))}
 FEED=token;render();toast(T('اللينك جاهز','Link ready'));
}
async function offFeed(){await SB.from('feed_tokens').delete().eq('user_id',USER.id);FEED=null;render();toast(T('اتلغت المزامنة','Sync link turned off'))}

/* ================= backup ================= */
function exportJSON(){download(new Blob([JSON.stringify({app:'print-ledger',v:2,exported:today(),prefs:P,...S},null,1)],{type:'application/json'}),`print-ledger-backup-${today()}.json`)}
async function importJSON(file){
 let d;try{d=JSON.parse(await file.text())}catch(e){toast(T('الملف مش JSON صالح','Not a valid JSON file'));return}
 const add=KINDS.map(k=>[k,(Array.isArray(d[k])?d[k]:[]).filter(x=>x&&typeof x==='object'&&typeof x.id==='string').map(x=>{const y={...x};delete y.receiptId;return y})]);
 const n=add.reduce((a,[,l])=>a+l.length,0);if(!n){toast(T('مفيش بيانات في الملف ده','No data in this file'));return}
 openModal(`<h3>${T('استرجاع نسخة احتياطية','Restore backup')}</h3><p>${T(`هيتضاف أو يتحدّث ${n} عنصر. العناصر اللي ليها نفس الرقم هتتستبدل.`,`${n} items will be added or updated. Items with the same id are replaced.`)}</p><div class="mdf"><button class="btn p" id="impgo" type="button">${T('استرجع','Restore')}</button><button class="btn" data-close type="button">${T('إلغاء','Cancel')}</button></div>`);
 $('#impgo').onclick=()=>{closeModal();
  for(const[k,l]of add)for(const x of l){const it={...x,updated:Date.now()},i=S[k].findIndex(y=>y.id===x.id);if(i>=0)S[k][i]=it;else S[k].push(it);queue(k,x.id,it,false)}
  if(d.prefs&&typeof d.prefs==='object'){P={...DEF,...d.prefs};queue('prefs','prefs',P,false)}
  saveCache();render();sync();toast(T('تم الاسترجاع','Restored'))};
}

/* ================= toast ================= */
let tt;
function toast(msg,act){
 const t=$('#toast');t.innerHTML='<div><span></span></div>';t.querySelector('span').textContent=msg;
 if(act){const b=document.createElement('button');b.type='button';b.textContent=act.label;b.onclick=()=>{t.innerHTML='';act.fn()};t.firstChild.appendChild(b)}
 clearTimeout(tt);tt=setTimeout(()=>t.innerHTML='',act?8000:3500);
}

/* ================= auth ================= */
const AUTH_ERR=m=>/Invalid login/i.test(m)?T('الإيميل أو الباسورد غلط','Wrong email or password'):/not confirmed/i.test(m)?T('لازم تأكد الإيميل الأول','Please confirm your email first'):/already registered|already exists/i.test(m)?T('الإيميل ده عنده حساب بالفعل — سجّل دخول','This email already has an account — sign in'):/Signups not allowed|signup.*disabled/i.test(m)?T('التسجيل الجديد مقفول','New sign-ups are closed'):/least 6|Password should/i.test(m)?T('الباسورد لازم 6 حروف على الأقل','Password must be at least 6 characters'):/fetch|network/i.test(m)?T('مفيش اتصال بالإنترنت','No internet connection'):m;
function gate(html){$('#shell').hidden=true;$('#gate').hidden=false;$('#gate').innerHTML=`<div class="auth"><div class="md"><div class="logo"><img src="icons/icon-192.png" alt=""><h2>${T('دفتر ورشة الطباعة','Print Shop Ledger')}</h2><button class="btn s g" type="button" data-lang="${LANG==='en'?'ar':'en'}">${LANG==='en'?'عربي':'EN'}</button></div>${html}</div></div>`}
function showLogin(mode){
 const up=mode==='up';
 gate(`<p>${up?T('اعمل حسابك — هتستخدمه على كل أجهزتك.','Create your account — use it on all your devices.'):T('سجّل دخول عشان توصل لبياناتك من أي جهاز.','Sign in to reach your data from any device.')}</p>
 <form class="frm" id="lf" data-mode="${up?'up':'in'}">${fieldHTML({k:'email',l:T('الإيميل','Email'),t:'email',req:1,ac:'email',dir:'ltr'},'')}${fieldHTML({k:'pass',l:T('الباسورد','Password'),t:'password',req:1,ac:up?'new-password':'current-password',dir:'ltr'},'')}
 <button class="btn p" type="submit">${up?T('إنشاء الحساب','Create account'):T('دخول','Sign in')}</button></form><p class="err" id="lerr"></p>
 <button class="linkb" type="button" id="swap">${up?T('عندي حساب — دخول','I have an account — sign in'):T('أول مرة؟ اعمل حساب','First time? Create an account')}</button>${up?'':` · <button class="linkb" type="button" id="forgot">${T('نسيت الباسورد','Forgot password')}</button>`}`);
}
function showReset(){gate(`<p>${T('اكتب باسورد جديد.','Choose a new password.')}</p><form class="frm" id="rf">${fieldHTML({k:'pass',l:T('الباسورد الجديد','New password'),t:'password',req:1,ac:'new-password',dir:'ltr'},'')}<button class="btn p" type="submit">${T('حفظ','Save')}</button></form><p class="err" id="lerr"></p>`)}
function showSetup(){
 gate(`<p>${T('التطبيق لسه مش متوصل بقاعدة البيانات. صاحب التطبيق يحط بيانات Supabase في ملف config.js.','The app is not connected to its database yet. Put the Supabase details in config.js.')}</p>
 <form class="frm" id="cf">${fieldHTML({k:'url',l:'Project URL',t:'url',req:1,ph:'https://xxxx.supabase.co',dir:'ltr'},'')}${fieldHTML({k:'key',l:'anon / publishable key',req:1,dir:'ltr'},'')}<button class="btn p" type="submit">${T('اتصال','Connect')}</button></form>`);
}
function start(user){
 if(USER&&USER.id===user.id)return;
 USER=user;loadCache();
 if(P.lang&&P.lang!==LANG){LANG=P.lang;try{localStorage.setItem('pl.lang',LANG)}catch(e){}applyLang()}
 $('#gate').hidden=true;$('#shell').hidden=false;chrome();render();setSync();badge();sync();loadFeed().catch(()=>{});
 try{SB.channel('items-'+user.id).on('postgres_changes',{event:'*',schema:'public',table:'items',filter:'user_id=eq.'+user.id},()=>sync()).subscribe()}catch(e){}
}
let confirmed=false;
async function logout(){
 const n=Object.keys(OUT).length;
 if(n&&!confirmed){confirmed=true;return toast(T(`فيه ${n} تعديل لسه ماترفعش — لو خرجت هيضيعوا. اضغط خروج تاني للتأكيد.`,`${n} change(s) not uploaded yet — signing out loses them. Tap again to confirm.`))}
 try{localStorage.removeItem(CK(USER.id));localStorage.removeItem(OK(USER.id))}catch(e){}
 S={expenses:[],spools:[],jobs:[]};OUT={};CURSOR='1970-01-01T00:00:00Z';USER=null;FEED=null;SB.removeAllChannels();
 await SB.auth.signOut().catch(()=>{});showLogin();
}
async function boot(){
 applyLang();
 if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
 CFG=(window.PL_CONFIG&&window.PL_CONFIG.url&&window.PL_CONFIG.key)?window.PL_CONFIG:lsGet('pl.cfg');
 if(!CFG||!CFG.url||!CFG.key||!window.supabase)return showSetup();
 SB=window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 SB.auth.onAuthStateChange((ev,s)=>{
  if(ev==='PASSWORD_RECOVERY')return showReset();
  if(s&&s.user&&(ev==='SIGNED_IN'||ev==='INITIAL_SESSION'))setTimeout(()=>start(s.user),0);
 });
 const {data}=await SB.auth.getSession();
 if(data&&data.session)start(data.session.user);else if(!location.hash.includes('access_token'))showLogin();
}

/* ================= events ================= */
function chooser(){
 openModal(`<h3>${T('تسجّل إيه؟','What do you want to log?')}${xBtn()}</h3><div class="pick">
 <button class="btn hi" data-smart type="button">${ico('spark',24)}<span>${T('إدخال ذكي','Smart add')} <small>${T('صوّر فاتورة، ارفع PDF، اتكلم، أو حط لينك — وClaude يملالك البيانات','Snap an invoice, upload a PDF, speak, or paste a link — Claude fills it in')}</small></span></button>
 <button class="btn" data-new="expenses" type="button">${ico('receipt',24)}<span>${T('فاتورة / مصروف','Invoice / expense')} <small>${T('شراء فيلامنت، قطع غيار، شحن، كهرباء…','Filament, parts, shipping, electricity…')}</small></span></button>
 <button class="btn" data-new="spools" type="button">${ico('spool',24)}<span>${T('بكرة فيلامنت للمخزون','Filament spool')} <small>${T('وتتسجل كمصروف تلقائي لو حبيت','Optionally logged as an expense too')}</small></span></button>
 <button class="btn" data-new="jobs" type="button">${ico('printer',24)}<span>${T('طباعة / طلب','Print / order')} <small>${T('بيخصم الفيلامنت ويحسب التكلفة والربح','Deducts filament, works out cost and profit')}</small></span></button></div>`);
}
$('#addBtn').onclick=chooser;$('#fab').onclick=chooser;$('#sync').onclick=()=>{syncErr=false;sync()};
$('#langBtn').onclick=()=>{setLang(LANG==='en'?'ar':'en');if(USER){P.lang=LANG;savePrefs()}};
$('#ov').addEventListener('click',e=>{if(e.target.id==='ov')closeModal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#ov').hidden)closeModal()});
document.addEventListener('click',e=>{
 const t=e.target.closest('button,[data-close]');if(!t)return;
 if(t.hasAttribute('data-close'))return closeModal();
 if(t.dataset.lang){setLang(t.dataset.lang);if(USER){P.lang=LANG;savePrefs()}return}
 if(t.hasAttribute('data-smart')){closeModal();openSmart()}
 else if(t.dataset.new){closeModal();openForm(t.dataset.new)}
 else if(t.dataset.edit){const[k,id]=t.dataset.edit.split(':');openForm(k,id)}
 else if(t.dataset.del){const[k,id]=t.dataset.del.split(':');remove(k,id)}
 else if(t.dataset.use!==undefined)useForm(t.dataset.use);
 else if(t.dataset.rc)showReceipt(t.dataset.rc);
 else if(t.dataset.dup){const s=S.spools.find(x=>x.id===t.dataset.dup);if(s){const p={...s};delete p.id;openForm('spools',null,{...p,remainingG:'',date:today(),qty:1,addExp:true})}}
 else if(t.dataset.mat!==undefined){F.mat=t.dataset.mat;render()}
 else if(t.dataset.x==='json')exportJSON();
 else if(t.dataset.copy){navigator.clipboard.writeText(t.dataset.copy).then(()=>toast(T('اتنسخ','Copied')),()=>{t.previousElementSibling.select();toast(T('انسخه يدوي','Copy it manually'))})}
 else if(t.id==='micBtn')toggleMic();
 else if(t.id==='sgo')runSmart();
 else if(t.id==='xlsxOut')exportXLSX();
 else if(t.id==='feedNew')newFeed();
 else if(t.id==='feedOff')offFeed();
 else if(t.id==='syncNow'){syncErr=false;sync();toast(T('بيزامن…','Syncing…'))}
 else if(t.id==='logout')logout();
 else if(t.id==='swap')showLogin($('#lf').dataset.mode==='up'?'in':'up');
 else if(t.id==='forgot'){const em=$('#f_email').value.trim();if(!em){$('#lerr').textContent=T('اكتب الإيميل الأول','Enter your email first');return}
  SB.auth.resetPasswordForEmail(em,{redirectTo:location.origin+location.pathname}).then(({error})=>{$('#lerr').textContent=error?AUTH_ERR(error.message):T('بعتنالك لينك على الإيميل لتغيير الباسورد','We emailed you a reset link')})}
 else if(t.id==='inst'&&INSTALL){INSTALL.prompt();INSTALL.userChoice.finally(()=>{INSTALL=null;render()})}
});
document.addEventListener('submit',async e=>{
 e.preventDefault();const f=e.target;
 if(f.id==='ef')submitForm(f);
 else if(f.id==='pf'){['kwh','watts','margin','low'].forEach(k=>P[k]=num(f.elements[k].value));P.cur=f.elements.cur.value.trim()||DEF.cur;await savePrefs();toast(T('اتحفظت الإعدادات','Settings saved'))}
 else if(f.id==='uf'){const s=S.spools.find(x=>x.id===f.dataset.id);const g=f.elements.g.value,st=f.elements.set.value;closeModal();if(!s)return;
  await put('spools',{...s,remainingG:st!==''?Math.min(num(st),num(s.totalG)):Math.max(0,num(s.remainingG)-num(g))});toast(T('اتحدث المتبقي','Remaining updated'))}
 else if(f.id==='lf'){
  const em=f.elements.email.value.trim(),pw=f.elements.pass.value,btn=f.querySelector('button');btn.disabled=true;$('#lerr').textContent='';
  const r=f.dataset.mode==='up'?await SB.auth.signUp({email:em,password:pw,options:{emailRedirectTo:location.origin+location.pathname}}):await SB.auth.signInWithPassword({email:em,password:pw});
  btn.disabled=false;
  if(r.error)$('#lerr').textContent=AUTH_ERR(r.error.message);
  else if(r.data.session)start(r.data.session.user);
  else $('#lerr').textContent=T('اتعمل الحساب — افتح رسالة التأكيد اللي على إيميلك وبعدها سجّل دخول.','Account created — open the confirmation email, then sign in.');
 }
 else if(f.id==='rf'){const {error}=await SB.auth.updateUser({password:f.elements.pass.value});if(error)$('#lerr').textContent=AUTH_ERR(error.message);else{const {data}=await SB.auth.getSession();history.replaceState(null,'',location.pathname);if(data.session)start(data.session.user)}}
 else if(f.id==='cf'){lsSet('pl.cfg',{url:f.elements.url.value.trim(),key:f.elements.key.value.trim()});location.reload()}
});
document.addEventListener('input',e=>{
 const id=e.target.id;
 if(e.target.closest('#ef')&&$('#jprev'))jobPreview();
 if(id==='q'||id==='jq'){F[id]=e.target.value;const pos=e.target.selectionStart;render();const el=$('#'+id);el.focus();try{el.setSelectionRange(pos,pos)}catch(_){}}
});
document.addEventListener('change',e=>{
 const id=e.target.id;
 if(e.target.closest('#ef')&&$('#jprev'))jobPreview();
 if(id==='fm'){F.month=e.target.value;render()}else if(id==='fc'){F.cat=e.target.value;render()}else if(id==='jm'){F.jmonth=e.target.value;render()}
 else if(id==='he'){F.hideEmpty=e.target.checked;render()}
 else if(id==='imp'&&e.target.files[0])importJSON(e.target.files[0]);
 else if(id==='xlsxIn'&&e.target.files[0]){const f=e.target.files[0];e.target.value='';if(/\.csv$/i.test(f.name)||f.type==='text/csv'||/sheet|excel/.test(f.type)||/\.xlsx?$/i.test(f.name))importXLSX(f);else toast(T('اختار ملف Excel أو CSV','Choose an Excel or CSV file'))}
 else if(id==='sfile'&&e.target.files[0]){SMARTFILE=e.target.files[0];$('#sfname').textContent=SMARTFILE.name;$('#serr').textContent=''}
});
addEventListener('hashchange',()=>{scrollTo(0,0);render()});
addEventListener('online',()=>{setSync();sync()});addEventListener('offline',setSync);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync()});
setInterval(()=>{if(document.visibilityState==='visible')sync()},60000);
addEventListener('beforeinstallprompt',e=>{e.preventDefault();INSTALL=e;if(view==='prefs')render()});
boot();
}
