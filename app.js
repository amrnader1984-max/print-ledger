{
'use strict';
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const newId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const num=v=>{const n=parseFloat(v);return isFinite(n)?n:0};
const MONTHS=['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const mLabel=k=>{const[y,m]=k.split('-');return MONTHS[+m-1]+' '+y};
const CATS=['فيلامنت','قطع غيار','أدوات وإكسسوارات','طابعة ومعدات','كهرباء','شحن وتوصيل','تغليف','برامج واشتراكات','أخرى'];
const PAY=['كاش','فيزا / كارت','إنستاباي','محفظة موبايل','تحويل بنكي','آجل'];
const MATS=['PLA','PLA Matte','PLA Silk','PLA+','PETG','ABS','ASA','TPU','PLA-CF','PETG-CF','أخرى'];
const STAT=['مباع','قيد التنفيذ','شخصي','فاشل'];
const KINDS=['expenses','spools','jobs'];
const DEF={cur:'ج.م',kwh:2,watts:100,margin:60,low:150};
let P={...DEF};
let S={expenses:[],spools:[],jobs:[]};
let F={q:'',month:'',cat:'',mat:'',hideEmpty:true,jq:'',jmonth:''};
let SB=null,USER=null,INSTALL=null;
const fmt=n=>(Math.round(num(n)*100)/100).toLocaleString('en-US',{maximumFractionDigits:2});
const money=n=>fmt(n)+' '+P.cur;
const hexOk=h=>/^#[0-9a-f]{6}$/i.test(h||'')?h:'#888888';
const byDate=(a,b)=>(b.date||'').localeCompare(a.date||'')||(b.id>a.id?1:-1);
const spoolName=s=>s?[s.brand,s.material,s.color].filter(Boolean).join(' '):'—';
const cpg=s=>s&&num(s.totalG)>0?num(s.price)/num(s.totalG):0;
const pct=s=>num(s.totalG)>0?Math.max(0,Math.min(1,num(s.remainingG)/num(s.totalG))):0;
const isLow=s=>num(s.remainingG)<=num(s.low??P.low);

/* ================= local cache + sync engine =================
   كل تعديل بيتحفظ على الجهاز فورًا ويتحط في "صندوق صادر"، وبيترفع لـ Supabase أول ما يكون فيه نت.
   السحب من السيرفر بيجيب بس اللي اتغير من آخر مرة (server_at). */
const CK=uid=>'pl.cache.'+uid, OK=uid=>'pl.outbox.'+uid;
let OUT={},CURSOR='1970-01-01T00:00:00Z',syncing=false,syncErr=false,pullAgain=false;
function lsGet(k){try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}}
function lsSet(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){toast('مساحة التخزين على الجهاز مليانة');return false}}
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
 const n=Object.keys(OUT).length,on=navigator.onLine;
 const [cls,txt]=!on?['loc',n?`أوفلاين — ${n} تعديل مستني النت`:'أوفلاين']:syncErr?['err','مشكلة في المزامنة — اضغط للمحاولة']:(syncing||n)?['','بيزامن…']:['ok','متزامن'];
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
  // 1) push
  const entries=Object.entries(OUT);
  for(let i=0;i<entries.length;i+=200){
   const part=entries.slice(i,i+200);
   const rows=part.map(([,e])=>({user_id:USER.id,id:e.id,kind:e.kind,data:e.data,deleted:e.deleted}));
   const {error}=await SB.from('items').upsert(rows,{onConflict:'user_id,id'});
   if(error)throw error;
   part.forEach(([k,e])=>{if(OUT[k]&&OUT[k].ts===e.ts)delete OUT[k]});saveOut();
  }
  // 2) pull (بهامش 15 ثانية عشان مايفوتش تعديل من جهاز تاني اتسجل في نفس اللحظة)
  let since=new Date(new Date(CURSOR).getTime()-15000).toISOString(),changed=false;
  for(let page=0;page<50;page++){
   const {data,error}=await SB.from('items').select('id,kind,data,deleted,server_at').gte('server_at',since).order('server_at',{ascending:true}).limit(1000);
   if(error)throw error;
   for(const r of data){
    if(r.server_at>CURSOR)CURSOR=r.server_at;
    if(OUT[r.kind+'|'+r.id])continue; // عندي تعديل أحدث لسه ماترفعش
    if(r.kind==='prefs'){if(!r.deleted&&r.data)P={...DEF,...r.data};changed=true;continue}
    if(!S[r.kind])continue;
    const i=S[r.kind].findIndex(x=>x.id===r.id);
    if(r.deleted){if(i>=0){S[r.kind].splice(i,1);changed=true}}
    else{const it={...r.data,id:r.id};if(i>=0){if(JSON.stringify(S[r.kind][i])!==JSON.stringify(it)){S[r.kind][i]=it;changed=true}}else{S[r.kind].push(it);changed=true}}
   }
   if(data.length<1000)break;
   since=data[data.length-1].server_at;
  }
  saveCache();if(changed)render();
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
let cur='overview';
function render(){
 if(!USER)return;
 cur=views[location.hash.slice(1)]?location.hash.slice(1):'overview';
 document.querySelectorAll('#tabs a').forEach(a=>a.classList.toggle('on',a.dataset.v===cur));
 const y=scrollY;$('#view').innerHTML=views[cur]();scrollTo(0,y);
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
 <h2>${esc(mLabel(mk))}</h2><p class="sub">${nothing?'ابدأ بتسجيل أول فاتورة أو أول بكرة فيلامنت — أو استرجع نسخة احتياطية من الإعدادات.':`${active.length} بكرة على الرف · ${fmt(kg)} كجم فيلامنت متاح`}</p>
 <div class="kpis">
 <div class="kpi"><span>مصاريف الشهر</span><b>${money(expM)}</b></div>
 <div class="kpi"><span>مبيعات الشهر</span><b>${money(revM)}</b></div>
 <div class="kpi"><span>صافي الشهر</span><b class="${net<0?'neg':'pos'}">${money(net)}</b></div>
 <div class="kpi"><span>قيمة المخزون</span><b>${money(stockVal)}</b></div></div>
 <div class="rack">${active.length?active.slice(0,18).map(s=>`<button class="sp" type="button" data-edit="spools:${esc(s.id)}">${ring(s)}${esc(s.material||'')} · ${esc(s.color||'')}<small>${fmt(s.remainingG)} جم</small></button>`).join(''):`<p class="empty" style="grid-column:1/-1">الرف فاضي — <button class="btn s" data-new="spools" type="button">أضف بكرة</button> <button class="btn s" data-new="expenses" type="button">سجّل فاتورة</button></p>`}</div>
 </div></section>`;
 const ms=lastMonths(6),rows=ms.map(m=>({m,e:E.filter(x=>(x.date||'').startsWith(m)).reduce((a,x)=>a+num(x.amount),0),r:J.filter(j=>sold(j)&&(j.date||'').startsWith(m)).reduce((a,j)=>a+num(j.sale),0)}));
 const mx=Math.max(1,...rows.map(r=>Math.max(r.e,r.r)));
 const cats={};E.filter(e=>(e.date||'').startsWith(mk)).forEach(e=>cats[e.category||'أخرى']=(cats[e.category||'أخرى']||0)+num(e.amount));
 const cl=Object.entries(cats).sort((a,b)=>b[1]-a[1]),cm=Math.max(1,...cl.map(c=>c[1]));
 const low=SP.filter(isLow).sort((a,b)=>num(a.remainingG)-num(b.remainingG));
 const recent=[...E.map(e=>({...e,_k:'expenses'})),...J.map(j=>({...j,_k:'jobs'}))].sort(byDate).slice(0,7);
 h+=`<section class="band"><div class="wrap cols"><div>
 <h3>آخر 6 شهور</h3><div class="legend"><span><i></i>مصاريف</span><span><i class="r"></i>مبيعات</span></div>
 <div class="bars">${rows.map(r=>`<div class="row"><span class="lab">${esc(MONTHS[+r.m.slice(5)-1])}</span><div class="bk">
 <div style="display:flex;gap:8px;align-items:center"><div class="bar" style="width:${(r.e/mx*80).toFixed(1)}%"></div><span class="v">${fmt(r.e)}</span></div>
 <div style="display:flex;gap:8px;align-items:center"><div class="bar r" style="width:${(r.r/mx*80).toFixed(1)}%"></div><span class="v">${fmt(r.r)}</span></div></div></div>`).join('')}</div>
 <h3 style="margin-top:28px">آخر الحركات</h3>${recent.length?`<ul class="list">${recent.map(x=>x._k==='expenses'?`<li><span class="tag">مصروف</span><span class="grow">${esc(x.vendor)}<small>${esc(x.date)} · ${esc(x.category)}</small></span><b class="n neg">−${money(x.amount)}</b></li>`:`<li><span class="tag ok">طباعة</span><span class="grow">${esc(x.name)}<small>${esc(x.date)} · ${esc(x.status)} · ${fmt(x.grams)} جم</small></span><b class="n ${sold(x)?'pos':''}">${sold(x)?'+'+money(x.sale):'—'}</b></li>`).join('')}</ul>`:'<p class="empty">مفيش حركات لسه.</p>'}
 </div><div>
 <h3>مصاريف الشهر حسب التصنيف</h3>${cl.length?cl.map(([c,v])=>`<div class="cat"><span>${esc(c)}</span><span class="t"><i style="width:${(v/cm*100).toFixed(1)}%"></i></span><b>${money(v)}</b></div>`).join(''):'<p class="empty">مفيش مصاريف الشهر ده.</p>'}
 <h3 style="margin-top:28px">بكرات قربت تخلص</h3>${low.length?`<ul class="list">${low.map(s=>`<li><span class="sw" style="background:${hexOk(s.hex)}"></span><span class="grow">${esc(spoolName(s))}<small>${esc(s.slot||'')}</small></span><b class="${num(s.remainingG)<=0?'neg':''}">${fmt(s.remainingG)} جم</b></li>`).join('')}</ul>`:'<p class="empty">كل البكرات فوق حد التنبيه.</p>'}
 </div></div></section>`;
 return h;
}
function monthsOf(list){return[...new Set(list.map(x=>(x.date||'').slice(0,7)).filter(Boolean))].sort().reverse()}
function expenses(){
 const q=F.q.trim().toLowerCase();
 const L=S.expenses.filter(e=>(!F.month||(e.date||'').startsWith(F.month))&&(!F.cat||e.category===F.cat)&&(!q||[e.vendor,e.notes,e.invNo,e.category].join(' ').toLowerCase().includes(q))).sort(byDate);
 const tot=L.reduce((a,e)=>a+num(e.amount),0);
 return `<section class="band"><div class="wrap">
 <div class="toolbar"><input class="grow" id="q" type="search" placeholder="دوّر بالمورّد أو رقم الفاتورة أو التفاصيل" value="${esc(F.q)}">
 <select id="fm"><option value="">كل الشهور</option>${monthsOf(S.expenses).map(m=>`<option value="${esc(m)}" ${m===F.month?'selected':''}>${esc(mLabel(m))}</option>`).join('')}</select>
 <select id="fc"><option value="">كل التصنيفات</option>${CATS.map(c=>`<option ${c===F.cat?'selected':''}>${esc(c)}</option>`).join('')}</select>
 <button class="btn p" data-new="expenses" type="button">+ فاتورة / مصروف</button></div>
 <div class="sum"><span>عدد الفواتير <b>${L.length}</b></span><span>الإجمالي <b>${money(tot)}</b></span></div>
 ${L.length?`<table class="stack"><thead><tr><th>التاريخ</th><th>المورّد</th><th>التصنيف</th><th>رقم الفاتورة</th><th>الدفع</th><th>التفاصيل</th><th class="n">المبلغ</th><th></th></tr></thead><tbody>
 ${L.map(e=>`<tr><td style="white-space:nowrap">${esc(e.date)}</td><td>${esc(e.vendor)}</td><td><span class="tag">${esc(e.category)}</span></td><td>${esc(e.invNo)}</td><td>${esc(e.pay)}</td><td>${esc(e.notes)}${e.receiptPath?` <button class="linkb rc" data-rc="${esc(e.id)}" type="button">صورة الفاتورة</button>`:''}</td><td class="n"><b>${money(e.amount)}</b></td>
 <td class="a"><button class="btn s g" data-edit="expenses:${esc(e.id)}" type="button">تعديل</button><button class="btn s g" data-del="expenses:${esc(e.id)}" type="button">حذف</button></td></tr>`).join('')}</tbody></table>`:'<p class="empty">مفيش فواتير بالفلتر ده.</p>'}
 </div></section>`;
}
function stock(){
 const mats=[...new Set(S.spools.map(s=>s.material).filter(Boolean))];
 const L=S.spools.filter(s=>(!F.mat||s.material===F.mat)&&(!F.hideEmpty||num(s.remainingG)>0)).sort((a,b)=>(a.material||'').localeCompare(b.material||'')||(a.color||'').localeCompare(b.color||''));
 const all=S.spools,g=all.reduce((a,s)=>a+num(s.remainingG),0),v=all.reduce((a,s)=>a+num(s.remainingG)*cpg(s),0);
 return `<section class="band"><div class="wrap">
 <div class="toolbar"><div class="chips grow"><button class="chip ${!F.mat?'on':''}" data-mat="" type="button">الكل</button>${mats.map(m=>`<button class="chip ${m===F.mat?'on':''}" data-mat="${esc(m)}" type="button">${esc(m)}</button>`).join('')}</div>
 <label class="chk"><input type="checkbox" id="he" ${F.hideEmpty?'checked':''}> إخفاء البكرات الفاضية</label>
 <button class="btn p" data-new="spools" type="button">+ بكرة فيلامنت</button></div>
 <div class="sum"><span>البكرات <b>${all.filter(s=>num(s.remainingG)>0).length}</b></span><span>المتاح <b>${fmt(g/1000)} كجم</b></span><span>قيمة المتبقي <b>${money(v)}</b></span><span>قربت تخلص <b>${all.filter(s=>isLow(s)&&num(s.remainingG)>0).length}</b></span></div>
 ${L.length?`<div class="cards">${L.map(s=>`<div class="card ${isLow(s)?'low':''}">${ring(s)}<div><h4>${esc(s.brand)} ${esc(s.material)}</h4><p>${esc(s.color)}${s.slot?' · '+esc(s.slot):''}</p>
 <div class="meter"><i style="width:${(pct(s)*100).toFixed(1)}%;background:${hexOk(s.hex)}"></i></div>
 <p><b style="color:var(--ink)">${fmt(s.remainingG)}</b> من ${fmt(s.totalG)} جم · ${fmt(cpg(s))} ${esc(P.cur)}/جم</p>${isLow(s)?`<p style="color:var(--acc)">${num(s.remainingG)<=0?'خلصت':'قربت تخلص'}</p>`:''}</div>
 <div class="acts"><button class="btn s" data-use="${esc(s.id)}" type="button">خصم استهلاك</button><button class="btn s g" data-edit="spools:${esc(s.id)}" type="button">تعديل</button><button class="btn s g" data-dup="${esc(s.id)}" type="button">نسخة جديدة</button><button class="btn s g" data-del="spools:${esc(s.id)}" type="button">حذف</button></div></div>`).join('')}</div>`:'<p class="empty">مفيش بكرات هنا. أضف بكرة جديدة — وتقدر تسجّلها كمصروف في نفس الخطوة.</p>'}
 </div></section>`;
}
function jobs(){
 const q=F.jq.trim().toLowerCase();
 const L=S.jobs.filter(j=>(!F.jmonth||(j.date||'').startsWith(F.jmonth))&&(!q||[j.name,j.client,j.notes].join(' ').toLowerCase().includes(q))).sort(byDate);
 const rev=L.filter(sold).reduce((a,j)=>a+num(j.sale),0),cost=L.reduce((a,j)=>a+num(j.cost),0),soldCost=L.filter(sold).reduce((a,j)=>a+num(j.cost),0),gr=L.reduce((a,j)=>a+num(j.grams),0),hr=L.reduce((a,j)=>a+num(j.hours),0),fail=L.filter(j=>j.status==='فاشل').reduce((a,j)=>a+num(j.cost),0);
 return `<section class="band"><div class="wrap">
 <div class="toolbar"><input class="grow" id="jq" type="search" placeholder="دوّر باسم الشغلانة أو العميل" value="${esc(F.jq)}">
 <select id="jm"><option value="">كل الشهور</option>${monthsOf(S.jobs).map(m=>`<option value="${esc(m)}" ${m===F.jmonth?'selected':''}>${esc(mLabel(m))}</option>`).join('')}</select>
 <button class="btn p" data-new="jobs" type="button">+ طباعة / طلب</button></div>
 <div class="sum"><span>الطباعات <b>${L.length}</b></span><span>الاستهلاك <b>${fmt(gr)} جم · ${fmt(hr)} ساعة</b></span><span>المبيعات <b>${money(rev)}</b></span><span>ربح المبيعات <b class="${rev-soldCost<0?'neg':'pos'}">${money(rev-soldCost)}</b></span><span>تكلفة كل الطباعات <b>${money(cost)}</b></span><span>خسارة الفاشل <b class="${fail?'neg':''}">${money(fail)}</b></span></div>
 ${L.length?`<table class="stack"><thead><tr><th>التاريخ</th><th>الشغلانة</th><th>الخامة</th><th class="n">جم</th><th class="n">ساعات</th><th class="n">التكلفة</th><th class="n">البيع</th><th class="n">الربح</th><th>الحالة</th><th></th></tr></thead><tbody>
 ${L.map(j=>{const sp=S.spools.find(s=>s.id===j.spoolId),pr=num(j.sale)-num(j.cost);return `<tr><td style="white-space:nowrap">${esc(j.date)}</td><td><b>${esc(j.name)}</b>${j.client?`<br><small style="color:var(--mute)">${esc(j.client)}</small>`:''}</td><td><span class="sw" style="display:inline-block;vertical-align:middle;background:${hexOk(sp?sp.hex:j.hex)}"></span> ${esc(sp?spoolName(sp):(j.spoolLabel||'—'))}</td><td class="n">${fmt(j.grams)}</td><td class="n">${fmt(j.hours)}</td><td class="n">${money(j.cost)}</td><td class="n">${sold(j)?money(j.sale):'—'}</td><td class="n ${sold(j)?(pr<0?'neg':'pos'):''}">${sold(j)?money(pr):'—'}</td><td><span class="tag ${sold(j)?'ok':j.status==='فاشل'?'bad':''}">${esc(j.status)}</span></td>
 <td class="a"><button class="btn s g" data-edit="jobs:${esc(j.id)}" type="button">تعديل</button><button class="btn s g" data-del="jobs:${esc(j.id)}" type="button">حذف</button></td></tr>`}).join('')}</tbody></table>`:'<p class="empty">مفيش طباعات متسجلة. كل طباعة بتخصم الجرامات من البكرة وتحسب التكلفة والربح لوحدها.</p>'}
 </div></section>`;
}
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
function prefs(){
 const inst=standalone()?'<p>التطبيق متثبت على الجهاز ده ✓</p>':INSTALL?'<button class="btn p" id="inst" type="button">ثبّت التطبيق على الجهاز ده</button>':isIOS()?'<ol class="steps"><li>افتح الموقع من <b>Safari</b>.</li><li>اضغط زرار المشاركة (المربع اللي طالع منه سهم).</li><li>اختار <b>Add to Home Screen</b> (إضافة إلى الشاشة الرئيسية).</li></ol>':'<p>من قايمة المتصفح (⋮) اختار <b>Install app</b> أو <b>Add to Home screen</b>.</p>';
 return `<section class="band"><div class="wrap pref">
 <h3>الحسابات الافتراضية</h3>
 <form class="frm" id="pf">
 ${fieldHTML({k:'cur',l:'العملة'},P.cur)}${fieldHTML({k:'kwh',l:'سعر الكيلووات ساعة',t:'number'},P.kwh)}
 ${fieldHTML({k:'watts',l:'متوسط استهلاك الطابعة (وات)',t:'number'},P.watts)}${fieldHTML({k:'margin',l:'هامش الربح المقترح %',t:'number'},P.margin)}
 ${fieldHTML({k:'low',l:'حد التنبيه الافتراضي للبكرة (جم)',t:'number'},P.low)}
 <div class="fld" style="align-self:end"><button class="btn p" type="submit">حفظ الإعدادات</button></div></form>
 <section><h3>تثبيت التطبيق</h3>${inst}</section>
 <section><h3>الحساب والمزامنة</h3><div class="acct"><span class="grow">${esc(USER.email||'')}</span><button class="btn" id="syncNow" type="button">مزامنة الآن</button><button class="btn" id="logout" type="button">تسجيل خروج</button></div>
 <p style="color:var(--mute);font-size:14px">التعديلات بتتحفظ على الجهاز فورًا وبتترفع لحسابك أول ما يكون فيه نت، وبتظهر على باقي أجهزتك لوحدها.</p></section>
 <section><h3>تصدير ونسخة احتياطية</h3><p style="color:var(--mute)">ملفات CSV بتفتح في Excel و Google Sheets. النسخة الاحتياطية JSON (ومنها نسخة التطبيق القديم على Claude) تقدر ترجّعها هنا.</p>
 <div class="toolbar"><button class="btn" data-x="expenses" type="button">CSV الفواتير</button><button class="btn" data-x="spools" type="button">CSV المخزون</button><button class="btn" data-x="jobs" type="button">CSV الطباعات</button><button class="btn" data-x="json" type="button">نسخة احتياطية كاملة</button></div>
 <label class="btn" style="cursor:pointer">استرجاع من نسخة احتياطية<input type="file" id="imp" accept="application/json,.json" hidden></label></section>
 </div></section>`;
}

/* ================= forms ================= */
function fieldHTML(f,v){
 const id='f_'+f.k;let inp;
 if(f.t==='select')inp=`<select id="${id}" name="${f.k}">${f.opts.map(o=>{const[val,lab]=Array.isArray(o)?o:[o,o];return `<option value="${esc(val)}" ${String(val)===String(v??'')?'selected':''}>${esc(lab)}</option>`}).join('')}</select>`;
 else if(f.t==='area')inp=`<textarea id="${id}" name="${f.k}" rows="2">${esc(v)}</textarea>`;
 else if(f.t==='check')return `<label class="chk full"><input type="checkbox" id="${id}" name="${f.k}" ${v?'checked':''}> ${esc(f.l)}</label>`;
 else if(f.t==='file')inp=`<input type="file" id="${id}" name="${f.k}" accept="image/*,application/pdf">`;
 else inp=`<input id="${id}" name="${f.k}" type="${f.t||'text'}" ${f.t==='number'?'step="any" min="0" inputmode="decimal"':''} value="${esc(v)}" ${f.req?'required':''} ${f.ph?`placeholder="${esc(f.ph)}"`:''} ${f.ac?`autocomplete="${f.ac}"`:''}>`;
 return `<label class="fld${f.full?' full':''}"><span>${esc(f.l)}${f.req?' *':''}</span>${inp}</label>`;
}
function schema(kind,isNew,item){
 if(kind==='expenses')return[{k:'date',l:'التاريخ',t:'date',req:1},{k:'amount',l:'المبلغ',t:'number',req:1},{k:'vendor',l:'المورّد / المحل',req:1},{k:'category',l:'التصنيف',t:'select',opts:CATS},{k:'invNo',l:'رقم الفاتورة'},{k:'pay',l:'طريقة الدفع',t:'select',opts:PAY},{k:'notes',l:'التفاصيل / الأصناف',t:'area',full:1},{k:'receipt',l:item&&item.receiptPath?'استبدال صورة الفاتورة':'صورة الفاتورة — صوّرها أو اختارها (اختياري)',t:'file',full:1}];
 if(kind==='spools')return[{k:'brand',l:'الماركة',req:1,ph:'Bambu, eSun, Sunlu…'},{k:'material',l:'الخامة',t:'select',opts:MATS},{k:'color',l:'اسم اللون',req:1},{k:'hex',l:'اللون',t:'color'},{k:'totalG',l:'وزن البكرة (جم)',t:'number',req:1},{k:'remainingG',l:'المتبقي (جم)',t:'number'},{k:'price',l:'سعر البكرة',t:'number',req:1},{k:'vendor',l:'اتشرت من'},{k:'date',l:'تاريخ الشراء',t:'date'},{k:'slot',l:'المكان / خانة الـAMS'},{k:'low',l:'نبّهني لما توصل (جم)',t:'number'},...(isNew?[{k:'qty',l:'عدد البكرات المتطابقة',t:'number'}]:[]),{k:'notes',l:'ملاحظات (حرارة، إعدادات…)',t:'area',full:1},...(isNew?[{k:'addExp',l:'سجّلها كمصروف في الفواتير كمان',t:'check'}]:[])];
 const opts=S.spools.filter(s=>num(s.remainingG)>0||(item&&s.id===item.spoolId)).map(s=>[s.id,`${spoolName(s)} — ${fmt(s.remainingG)} جم`]);
 return[{k:'name',l:'اسم الشغلانة',req:1,full:1},{k:'date',l:'التاريخ',t:'date',req:1},{k:'status',l:'الحالة',t:'select',opts:STAT},{k:'spoolId',l:'البكرة المستخدمة',t:'select',opts:[['','— بدون خصم من المخزون —'],...opts],full:1},{k:'grams',l:'الفيلامنت المستهلك (جم)',t:'number',req:1},{k:'hours',l:'مدة الطباعة (ساعات)',t:'number'},{k:'extra',l:'تكاليف إضافية (تغليف، قطع…)',t:'number'},{k:'sale',l:'سعر البيع',t:'number'},{k:'client',l:'العميل'},{k:'notes',l:'ملاحظات',t:'area',full:1}];
}
const TITLES={expenses:'فاتورة / مصروف',spools:'بكرة فيلامنت',jobs:'طباعة / طلب'};
let EDIT=null;
function openModal(html){$('#md').innerHTML=html;$('#ov').hidden=false;const f=$('#md input:not([type=hidden]):not([type=file]),#md select,#md button');f&&f.focus({preventScroll:true})}
function closeModal(){$('#ov').hidden=true;EDIT=null}
function openForm(kind,id,preset){
 const item=id?S[kind].find(x=>x.id===id):null,isNew=!item;
 const d=item||Object.assign({date:today()},kind==='spools'?{totalG:1000,hex:'#1f1f1f',qty:1,addExp:true,low:P.low,material:'PLA'}:{},kind==='jobs'?{status:'مباع',hours:'',extra:''}:{},kind==='expenses'?{category:'فيلامنت',pay:'كاش'}:{},preset||{});
 EDIT={kind,item};
 openModal(`<h3>${isNew?'إضافة':'تعديل'} ${TITLES[kind]}<button class="btn s g" data-close type="button" aria-label="إغلاق">إغلاق</button></h3>
 <form class="frm" id="ef">${schema(kind,isNew,item).map(f=>fieldHTML(f,d[f.k])).join('')}${kind==='jobs'?'<div class="prev" id="jprev"></div>':''}</form>
 <div class="mdf"><button class="btn p" type="submit" form="ef">حفظ</button><button class="btn" data-close type="button">إلغاء</button></div>`);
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
 $('#jprev').innerHTML=`<span>الخامة<b>${money(c.mat)}</b></span><span>الكهرباء<b>${money(c.elec)}</b></span><span>التكلفة الكلية<b>${money(c.cost)}</b></span><span>سعر مقترح (${fmt(P.margin)}%)<b>${money(Math.ceil(sug))}</b></span>${o.sale!==''?`<span>ربحك<b class="${pr<0?'neg':'pos'}">${money(pr)}</b></span>`:''}`;
}
// تصغير صورة الفاتورة قبل الرفع (صور الموبايل بتبقى 4–8 ميجا)
async function shrink(file){
 if(!/^image\//.test(file.type)||file.type==='image/gif')return file;
 try{
  const bmp=await createImageBitmap(file,{imageOrientation:'from-image'});
  const k=Math.min(1,1800/Math.max(bmp.width,bmp.height)),c=document.createElement('canvas');
  c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k);c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);
  const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.82));return b&&b.size<file.size?b:file;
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
 if(!navigator.onLine)return toast('عرض الصورة محتاج نت');
 openModal(`<h3>فاتورة ${esc(e.vendor)}<button class="btn s g" data-close type="button">إغلاق</button></h3><div class="rcv" id="rcv"><p class="empty">بيحمّل…</p></div>`);
 const {data,error}=await SB.storage.from('receipts').createSignedUrl(e.receiptPath,600);
 if(error||!data){$('#rcv').innerHTML='<p class="empty">مش قادر أجيب الصورة.</p>';return}
 const u=data.signedUrl;if(!/^https:\/\//.test(u))return;
 $('#rcv').innerHTML=/\.pdf$/i.test(e.receiptPath)?`<p><a class="btn p" href="${esc(u)}" target="_blank" rel="noopener">فتح ملف PDF</a></p>`:`<a href="${esc(u)}" target="_blank" rel="noopener"><img alt="صورة الفاتورة" src="${esc(u)}"></a>`;
}
async function submitForm(form){
 const{kind,item}=EDIT,o=readForm(form,kind);
 if(kind==='expenses'){
  const rec={...(item||{}),...o,id:item?item.id:newId(),amount:num(o.amount)};delete rec.receipt;
  closeModal();
  if(o.receipt){
   if(!navigator.onLine)toast('الفاتورة اتسجلت — الصورة محتاجة نت، ضيفها بعدين من "تعديل"');
   else{toast('بيرفع صورة الفاتورة…');try{const old=rec.receiptPath;rec.receiptPath=await uploadReceipt(o.receipt,rec.id);if(old&&old!==rec.receiptPath)SB.storage.from('receipts').remove([old]).catch(()=>{})}catch(e){console.error(e);toast('رفع الصورة فشل، الفاتورة اتسجلت من غيرها')}}
  }
  await put('expenses',rec);if(!o.receipt||rec.receiptPath)toast(item?'اتعدلت الفاتورة':'اتسجلت الفاتورة');
  if(!item&&rec.category==='فيلامنت')toast('تحب تضيف البكرات دي للمخزون؟',{label:'أضف للمخزون',fn:()=>openForm('spools',null,{price:'',vendor:rec.vendor,date:rec.date,addExp:false})});
  return;
 }
 if(kind==='spools'){
  const base={brand:o.brand,material:o.material,color:o.color,hex:hexOk(o.hex),totalG:num(o.totalG),remainingG:o.remainingG===''?num(o.totalG):Math.min(num(o.remainingG),num(o.totalG)),price:num(o.price),vendor:o.vendor,date:o.date,slot:o.slot,low:o.low===''?P.low:num(o.low),notes:o.notes};
  closeModal();
  if(item){await put('spools',{...item,...base});toast('اتعدلت البكرة');return}
  const n=Math.max(1,Math.min(50,Math.round(num(o.qty)||1))),ids=[];
  for(let i=0;i<n;i++){const id=newId();ids.push(id);await put('spools',{...base,id})}
  if(o.addExp)await put('expenses',{id:newId(),date:base.date||today(),vendor:base.vendor||base.brand,category:'فيلامنت',amount:base.price*n,pay:'كاش',invNo:'',notes:`${n} × ${spoolName(base)} (${fmt(base.totalG)} جم)`,spoolIds:ids});
  toast(n>1?`اتضافت ${n} بكرات`:'اتضافت البكرة');return;
 }
 const c=jobCost(o),sp=S.spools.find(s=>s.id===o.spoolId);
 const rec={...(item||{}),...o,id:item?item.id:newId(),grams:num(o.grams),hours:num(o.hours),extra:num(o.extra),sale:num(o.sale),matCost:c.mat,elecCost:c.elec,cost:c.cost,spoolLabel:sp?spoolName(sp):'',hex:sp?sp.hex:''};
 closeModal();
 await adjustSpools(item?{[item.spoolId]:num(item.grams)}:{},{[rec.spoolId]:-rec.grams});
 await put('jobs',rec);toast(item?'اتعدلت الطباعة':'اتسجلت الطباعة'+(sp?` واتخصم ${fmt(rec.grams)} جم`:''));
}
async function adjustSpools(...deltas){
 const tot={};deltas.forEach(d=>Object.entries(d).forEach(([k,v])=>{if(k&&k!=='undefined')tot[k]=(tot[k]||0)+v}));
 for(const[id,v]of Object.entries(tot)){if(!v)continue;const s=S.spools.find(x=>x.id===id);if(!s)continue;await put('spools',{...s,remainingG:Math.max(0,Math.round((num(s.remainingG)+v)*10)/10)})}
}
async function remove(kind,id){
 const it=S[kind].find(x=>x.id===id);if(!it)return;
 if(kind==='jobs')await adjustSpools({[it.spoolId]:num(it.grams)});
 await del(kind,id);
 toast('اتحذف',{label:'تراجع',fn:async()=>{if(kind==='jobs')await adjustSpools({[it.spoolId]:-num(it.grams)});await put(kind,it)}});
}
function useForm(id){
 const s=S.spools.find(x=>x.id===id);if(!s)return;
 openModal(`<h3>خصم استهلاك<button class="btn s g" data-close type="button">إغلاق</button></h3><p>${esc(spoolName(s))} — متبقي ${fmt(s.remainingG)} جم</p>
 <form class="frm" id="uf" data-id="${esc(s.id)}">${fieldHTML({k:'g',l:'جرامات اتستهلكت',t:'number',req:1},'')}${fieldHTML({k:'set',l:'أو اكتب المتبقي الفعلي بعد الوزن (جم)',t:'number'},'')}</form>
 <p style="color:var(--mute);font-size:14px">نصيحة: وزن البكرة الفاضية غالبًا 200–250 جم؛ اطرحه من الوزن على الميزان.</p>
 <div class="mdf"><button class="btn p" type="submit" form="uf">خصم</button><button class="btn" data-close type="button">إلغاء</button></div>`);
 $('#f_set').addEventListener('input',e=>$('#f_g').required=e.target.value==='');
}

/* ================= export / import ================= */
const COLS={expenses:[['date','التاريخ'],['vendor','المورّد'],['category','التصنيف'],['invNo','رقم الفاتورة'],['pay','الدفع'],['amount','المبلغ'],['notes','التفاصيل']],
 spools:[['brand','الماركة'],['material','الخامة'],['color','اللون'],['totalG','الوزن جم'],['remainingG','المتبقي جم'],['price','السعر'],['vendor','المورّد'],['date','تاريخ الشراء'],['slot','المكان'],['notes','ملاحظات']],
 jobs:[['date','التاريخ'],['name','الشغلانة'],['client','العميل'],['spoolLabel','الخامة'],['grams','جم'],['hours','ساعات'],['matCost','تكلفة الخامة'],['elecCost','الكهرباء'],['extra','إضافي'],['cost','التكلفة'],['sale','البيع'],['status','الحالة'],['notes','ملاحظات']]};
const csvCell=v=>{let s=String(v??'');if(/^[=+\-@]/.test(s)&&isNaN(+s))s="'"+s;return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
function exportX(k){
 const fn=k==='json'?`print-ledger-backup-${today()}.json`:`print-ledger-${k}-${today()}.csv`;
 const data=k==='json'?JSON.stringify({app:'print-ledger',v:2,exported:today(),prefs:P,...S},null,1):'﻿'+[COLS[k].map(c=>c[1]).join(','),...[...S[k]].sort(byDate).map(r=>COLS[k].map(c=>csvCell(r[c[0]])).join(','))].join('\n');
 const url=URL.createObjectURL(new Blob([data],{type:k==='json'?'application/json':'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=fn;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
}
async function importJSON(file){
 let d;try{d=JSON.parse(await file.text())}catch(e){toast('الملف مش JSON صالح');return}
 const add=KINDS.map(k=>[k,(Array.isArray(d[k])?d[k]:[]).filter(x=>x&&typeof x==='object'&&typeof x.id==='string').map(x=>{const y={...x};delete y.receiptId;return y})]);
 const n=add.reduce((a,[,l])=>a+l.length,0);if(!n){toast('مفيش بيانات في الملف ده');return}
 openModal(`<h3>استرجاع نسخة احتياطية</h3><p>هيتضاف أو يتحدّث ${n} عنصر (${add.map(([k,l])=>`${l.length} ${({expenses:'فاتورة',spools:'بكرة',jobs:'طباعة'})[k]}`).join('، ')}). العناصر اللي ليها نفس الرقم هتتستبدل.</p><div class="mdf"><button class="btn p" id="impgo" type="button">استرجع</button><button class="btn" data-close type="button">إلغاء</button></div>`);
 $('#impgo').onclick=()=>{closeModal();
  for(const[k,l]of add)for(const x of l){const it={...x,updated:Date.now()},i=S[k].findIndex(y=>y.id===x.id);if(i>=0)S[k][i]=it;else S[k].push(it);queue(k,x.id,it,false)}
  if(d.prefs&&typeof d.prefs==='object'){P={...DEF,...d.prefs};queue('prefs','prefs',P,false)}
  saveCache();render();sync();toast('تم الاسترجاع')};
}

/* ================= toast ================= */
let tt;
function toast(msg,act){
 const t=$('#toast');t.innerHTML='<div><span></span></div>';t.querySelector('span').textContent=msg;
 if(act){const b=document.createElement('button');b.type='button';b.textContent=act.label;b.onclick=()=>{t.innerHTML='';act.fn()};t.firstChild.appendChild(b)}
 clearTimeout(tt);tt=setTimeout(()=>t.innerHTML='',act?8000:3500);
}

/* ================= auth ================= */
const AUTH_ERR=m=>/Invalid login/i.test(m)?'الإيميل أو الباسورد غلط':/not confirmed/i.test(m)?'لازم تأكد الإيميل الأول — شوف رسالة التأكيد في بريدك':/already registered|already exists/i.test(m)?'الإيميل ده عنده حساب بالفعل — سجّل دخول':/Signups not allowed|signup.*disabled/i.test(m)?'التسجيل الجديد مقفول':/least 6|Password should/i.test(m)?'الباسورد لازم 6 حروف على الأقل':/fetch|network/i.test(m)?'مفيش اتصال بالإنترنت':m;
function gate(html){$('#shell').hidden=true;$('#gate').hidden=false;$('#gate').innerHTML=`<div class="auth"><div class="md"><div class="logo"><img src="icons/icon-192.png" alt=""><h2>دفتر ورشة الطباعة</h2></div>${html}</div></div>`}
function showLogin(mode){
 const up=mode==='up';
 gate(`<p>${up?'اعمل حسابك — هتستخدمه على كل أجهزتك.':'سجّل دخول عشان توصل لبياناتك من أي جهاز.'}</p>
 <form class="frm" id="lf" data-mode="${up?'up':'in'}">${fieldHTML({k:'email',l:'الإيميل',t:'email',req:1,ac:'email'},'')}${fieldHTML({k:'pass',l:'الباسورد',t:'password',req:1,ac:up?'new-password':'current-password'},'')}
 <button class="btn p" type="submit">${up?'إنشاء الحساب':'دخول'}</button></form><p class="err" id="lerr"></p>
 <button class="linkb" type="button" id="swap">${up?'عندي حساب — دخول':'أول مرة؟ اعمل حساب'}</button>${up?'':' · <button class="linkb" type="button" id="forgot">نسيت الباسورد</button>'}`);
}
function showReset(){gate(`<p>اكتب باسورد جديد.</p><form class="frm" id="rf">${fieldHTML({k:'pass',l:'الباسورد الجديد',t:'password',req:1,ac:'new-password'},'')}<button class="btn p" type="submit">حفظ</button></form><p class="err" id="lerr"></p>`)}
function showSetup(){
 gate(`<p>التطبيق لسه مش متوصل بقاعدة البيانات. صاحب التطبيق يحط بيانات Supabase في ملف <b>config.js</b> — أو الصقها هنا للتجربة على الجهاز ده بس.</p>
 <form class="frm" id="cf">${fieldHTML({k:'url',l:'Project URL',t:'url',req:1,ph:'https://xxxx.supabase.co'},'')}${fieldHTML({k:'key',l:'anon / publishable key',req:1},'')}<button class="btn p" type="submit">اتصال</button></form>`);
}
function start(user){
 if(USER&&USER.id===user.id)return;
 USER=user;loadCache();
 $('#gate').hidden=true;$('#shell').hidden=false;render();setSync();badge();sync();
 try{SB.channel('items-'+user.id).on('postgres_changes',{event:'*',schema:'public',table:'items',filter:'user_id=eq.'+user.id},()=>sync()).subscribe()}catch(e){}
}
async function logout(){
 const n=Object.keys(OUT).length;
 if(n&&!confirmed){confirmed=true;return toast(`فيه ${n} تعديل لسه ماترفعش — لو خرجت هيضيعوا. اضغط خروج تاني للتأكيد.`)}
 try{localStorage.removeItem(CK(USER.id));localStorage.removeItem(OK(USER.id))}catch(e){}
 S={expenses:[],spools:[],jobs:[]};OUT={};CURSOR='1970-01-01T00:00:00Z';USER=null;SB.removeAllChannels();
 await SB.auth.signOut().catch(()=>{});showLogin();
}
let confirmed=false;
async function boot(){
 if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
 const cfg=(window.PL_CONFIG&&window.PL_CONFIG.url&&window.PL_CONFIG.key)?window.PL_CONFIG:lsGet('pl.cfg');
 if(!cfg||!cfg.url||!cfg.key||!window.supabase)return showSetup();
 SB=window.supabase.createClient(cfg.url,cfg.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 SB.auth.onAuthStateChange((ev,s)=>{
  if(ev==='PASSWORD_RECOVERY')return showReset();
  if(s&&s.user&&(ev==='SIGNED_IN'||ev==='INITIAL_SESSION'))setTimeout(()=>start(s.user),0);
 });
 const {data}=await SB.auth.getSession();
 if(data&&data.session)start(data.session.user);else if(!location.hash.includes('access_token'))showLogin();
}

/* ================= events ================= */
function chooser(){
 openModal(`<h3>تسجّل إيه؟<button class="btn s g" data-close type="button">إغلاق</button></h3><div class="pick">
 <button class="btn" data-new="expenses" type="button">فاتورة / مصروف <small>شراء فيلامنت، قطع غيار، شحن، كهرباء…</small></button>
 <button class="btn" data-new="spools" type="button">بكرة فيلامنت للمخزون <small>وتتسجل كمصروف تلقائي لو حبيت</small></button>
 <button class="btn" data-new="jobs" type="button">طباعة / طلب <small>بيخصم الفيلامنت ويحسب التكلفة والربح</small></button></div>`);
}
$('#addBtn').onclick=chooser;$('#fab').onclick=chooser;$('#sync').onclick=()=>{syncErr=false;sync()};
$('#ov').addEventListener('click',e=>{if(e.target.id==='ov')closeModal()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#ov').hidden)closeModal()});
document.addEventListener('click',e=>{
 const t=e.target.closest('button,[data-close]');if(!t)return;
 if(t.hasAttribute('data-close'))return closeModal();
 if(t.dataset.new){closeModal();openForm(t.dataset.new)}
 else if(t.dataset.edit){const[k,id]=t.dataset.edit.split(':');openForm(k,id)}
 else if(t.dataset.del){const[k,id]=t.dataset.del.split(':');remove(k,id)}
 else if(t.dataset.use!==undefined)useForm(t.dataset.use);
 else if(t.dataset.rc)showReceipt(t.dataset.rc);
 else if(t.dataset.dup){const s=S.spools.find(x=>x.id===t.dataset.dup);if(s){const p={...s};delete p.id;openForm('spools',null,{...p,remainingG:'',date:today(),qty:1,addExp:true})}}
 else if(t.dataset.mat!==undefined){F.mat=t.dataset.mat;render()}
 else if(t.dataset.x)exportX(t.dataset.x);
 else if(t.id==='syncNow'){syncErr=false;sync();toast('بيزامن…')}
 else if(t.id==='logout')logout();
 else if(t.id==='swap')showLogin($('#lf').dataset.mode==='up'?'in':'up');
 else if(t.id==='forgot'){const em=$('#f_email').value.trim();if(!em){$('#lerr').textContent='اكتب الإيميل الأول';return}
  SB.auth.resetPasswordForEmail(em,{redirectTo:location.origin+location.pathname}).then(({error})=>{$('#lerr').textContent=error?AUTH_ERR(error.message):'بعتنالك لينك على الإيميل لتغيير الباسورد'})}
 else if(t.id==='inst'&&INSTALL){INSTALL.prompt();INSTALL.userChoice.finally(()=>{INSTALL=null;render()})}
});
document.addEventListener('submit',async e=>{
 e.preventDefault();const f=e.target;
 if(f.id==='ef')submitForm(f);
 else if(f.id==='pf'){['kwh','watts','margin','low'].forEach(k=>P[k]=num(f.elements[k].value));P.cur=f.elements.cur.value.trim()||DEF.cur;await savePrefs();toast('اتحفظت الإعدادات')}
 else if(f.id==='uf'){const s=S.spools.find(x=>x.id===f.dataset.id);const g=f.elements.g.value,st=f.elements.set.value;closeModal();if(!s)return;
  await put('spools',{...s,remainingG:st!==''?Math.min(num(st),num(s.totalG)):Math.max(0,num(s.remainingG)-num(g))});toast('اتحدث المتبقي')}
 else if(f.id==='lf'){
  const em=f.elements.email.value.trim(),pw=f.elements.pass.value,btn=f.querySelector('button');btn.disabled=true;$('#lerr').textContent='';
  const r=f.dataset.mode==='up'?await SB.auth.signUp({email:em,password:pw,options:{emailRedirectTo:location.origin+location.pathname}}):await SB.auth.signInWithPassword({email:em,password:pw});
  btn.disabled=false;
  if(r.error)$('#lerr').textContent=AUTH_ERR(r.error.message);
  else if(r.data.session)start(r.data.session.user);
  else $('#lerr').textContent='اتعمل الحساب — افتح رسالة التأكيد اللي على إيميلك وبعدها سجّل دخول.';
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
 else if(id==='he'){F.hideEmpty=e.target.checked;render()}else if(id==='imp'&&e.target.files[0])importJSON(e.target.files[0]);
});
addEventListener('hashchange',()=>{scrollTo(0,0);render()});
addEventListener('online',()=>{setSync();sync()});addEventListener('offline',setSync);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')sync()});
setInterval(()=>{if(document.visibilityState==='visible')sync()},60000);
addEventListener('beforeinstallprompt',e=>{e.preventDefault();INSTALL=e;if(cur==='prefs')render()});
boot();
}
