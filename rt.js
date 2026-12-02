// 지하철 페이지 실시간 기능. server.js가 index.html과 함께 내려줘요.
// 실시간 관련 수정은 이 파일만 바꾸면 돼요 (index.html은 그대로).
(()=>{const s=document.createElement('style');s.textContent=".rtp{display:inline-block;font-size:10.5px;font-weight:800;padding:1px 6px;border-radius:8px;background:rgba(255,255,255,.94);color:#e53935;margin-left:4px;vertical-align:1px;animation:rtpl 2s ease-in-out infinite}.rtq{background:#e53935;color:#fff;margin:0 2px}@keyframes rtpl{50%{opacity:.55}}@media (prefers-reduced-motion:reduce){.rtp{animation:none}}\n#rtleg{position:absolute;right:10px;top:10px;z-index:3;background:var(--card);color:#e53935;border:1px solid var(--bd);border-radius:12px;padding:5px 10px;font-size:12px;font-weight:800;box-shadow:0 4px 14px rgba(0,0,0,.15);max-width:calc(100% - 20px)}\n.rtt{transition:transform 1.8s ease}.rtt .rtr{fill:none;stroke:#e53935;stroke-width:1.4}@media (prefers-reduced-motion:reduce){.rtt{transition:none}.rtt .rtr{animation:none}}";document.head.appendChild(s)})();
// ===== 실시간 도착정보: 직접 운영하는 서버(server.js)에서 열었을 때만 켜져요 =====
// 서울시 실시간 도착정보가 오는 노선은 진짜 정보로, 안 오는 노선은 지금처럼 계산값으로 보여줘요.
const RTID={1001:1,1002:2,1003:3,1004:4,1005:5,1006:6,1007:7,1008:8,1009:9,1061:11,1063:11,1065:13,1067:22,1075:10,1077:12,1081:23,1092:20,1093:14,1094:19,1032:24};
let RTON=false;const RTC={};
// 서울시 API 역 이름 → 이 페이지 역 이름 (괄호 붙은 이름·바뀐 이름 맞추기)
const RTNM={'장자호수공원':'장자못','뚝섬유원지':'자양','세종왕릉':'세종대왕릉','4.19 민주묘지':'4·19민주묘지','서울':'서울역','응암순환(상선)':'응암'};
const rtPN=s=>{s=String(s||'').trim();if(RTNM[s])return RTNM[s];if(ST[s])return s;const i=/\((.*?)\)/.exec(s),b=s.replace(/\(.*?\)/g,'').trim();return ST[b]?b:i&&ST[i[1]]?i[1]:/역$/.test(s)&&ST[s.slice(0,-1)]?s.slice(0,-1):s};
const rte=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
(async()=>{try{const r=await fetch('api/arrivals?ping=1',{cache:'no-store'});if(!r.ok)return;const j=await r.json();RTON=!!(j&&j.rt&&j.key);if(j&&j.rt)rtPwa();if(RTON&&cur)render()}catch(e){}})();
// 우리 서버에서 열었을 때: 홈 화면에 추가하면 앱처럼 전체 화면·지하철 아이콘으로 열리게
function rtPwa(){try{const add=(t,a)=>{const e=document.createElement(t);for(const k in a)e.setAttribute(k,a[k]);document.head.appendChild(e)};
 add('link',{rel:'manifest',href:'manifest.webmanifest'});add('link',{rel:'apple-touch-icon',href:'apple-touch-icon.png'});add('link',{rel:'icon',href:'icon-192.png'});
 add('meta',{name:'theme-color',content:'#0052A4'});add('meta',{name:'mobile-web-app-capable',content:'yes'});add('meta',{name:'apple-mobile-web-app-capable',content:'yes'});add('meta',{name:'apple-mobile-web-app-title',content:'지하철 실시간'});
 if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{})}catch(e){}}
function rtGet(n,ttl){if(!RTON||!ST[n]||SREG(n)!='수도권'||ST[n].every(k=>L[k].boat||!Object.values(RTID).includes(+k)))return null;
 const c=RTC[n]=RTC[n]||{f:0,busy:false,d:null};
 if(!c.busy&&Date.now()-c.f>(ttl||15000)&&document.visibilityState!='hidden'){c.busy=true;
  fetch('api/arrivals?st='+encodeURIComponent(n),{cache:'no-store'}).then(r=>r.json()).then(j=>{j.rcv=Date.now();c.d=j}).catch(()=>{c.d={ok:false,reason:'net',rcv:Date.now()}}).finally(()=>{c.busy=false;c.f=Date.now();if(cur==n)render()})}
 return c.d&&Date.now()-c.d.rcv<120000?c.d:null}
// 한 열차가 이 역까지 몇 초 남았는지 (정렬·표시용)
function rtSec(x,el){const b=+x.barvlDt||0,cd=x.arvlCd;if(cd=='0'||cd=='1')return 0;if(b>0&&b<=1800)return Math.max(0,b-el);
 const m=/(\d+)분\s*(\d+)?초?\s*후/.exec(x.arvlMsg2||'');if(m)return Math.max(0,+m[1]*60+(+m[2]||0)-el);
 if(cd=='3'||cd=='4'||cd=='5')return 75;const k=/\[(\d+)\]번째/.exec(x.arvlMsg2||'');return k?+k[1]*120:b>0?Math.max(0,b-el):9e3}
function rtMerge(n,Gs,ttl){const d=rtGet(n,ttl);if(!d||!d.ok||d.none)return Gs;const own=new Set(ST[n].map(Number)),G={},el=(Date.now()-d.rcv)/1000;
 (d.rows||[]).forEach(x=>{const k=RTID[x.subwayId];if(!k||!own.has(k)||(flt&&flt!=k)||x.arvlCd=='2')return;
  const [a,b]=String(x.trainLineNm||'').split(/\s+-\s+/),dir=b?rtPN(b.replace(/방면$/,'')):x.updnLine||'',key=k+'|'+dir;
  const g=G[key]=G[key]||{k,to:dir,rt:1,t:[]};const e=(+x._age||0)+el;
  const a2=(a||'').trim(),dest=/행$/.test(a2)?rtPN(a2.slice(0,-1))+'행':a2||(x.bstatnNm?rtPN(x.bstatnNm)+'행':'');
  g.t.push({x,dest,loc:x.arvlMsg3?rtPN(x.arvlMsg3):'',sec:rtSec(x,e),el:e})});
 const R=Object.values(G);R.forEach(g=>{g.t.sort((p,q)=>p.sec-q.sec);g.t=g.t.slice(0,3)});
 // 실시간 정보가 온 방면만 바꾸고, 안 온 방면은 계산값을 그대로 둠 (역 이름 표기가 조금 달라도 같은 방면으로 봄)
 const nm=s=>{s=String(s||'');const i=/\((.*?)\)/.exec(s);return [s,s.replace(/\(.*?\)/g,''),i?i[1]:''].map(v=>v.replace(/역$/,'').trim()).filter(Boolean)};
 const same=(p,q)=>{const a=nm(p),b=nm(q);return a.some(v=>b.includes(v))};
 // 밤(23시~5시 반)에 실시간 정보에 열차가 하나도 없는 방향은 운행이 끝난 걸로 보여줌. 낮에 비어 있으면 계산값을 그대로 둠
 const hh=new Date().getHours()+new Date().getMinutes()/60,late=hh>=23||hh<5.5,cov=new Set(Object.values(RTID));
 const rest=Gs.filter(g=>!R.some(r=>r.k==g.k&&same(r.to,g.to))).map(g=>late&&cov.has(+g.k)&&!L[g.k].boat?{...g,end:1}:g);
 if(!R.length&&!rest.some(g=>g.end))return Gs;
 return [...R,...rest].sort((p,q)=>p.k-q.k||(p.rt||p.end?0:1)-(q.rt||q.end?0:1)||(p.to>q.to?1:-1))}
function rtCard(g){const l=L[g.k];let h=`<div class="tr"><div class="th" style="background:${l.bg||l.c};color:${l.f||'#fff'}"><span>${l.n} <span class="rtp">● 실시간</span></span><span>${rte(g.to)}${g.to?' 방면':''}</span></div><div class="arrs">`;
 g.t.forEach(({x,dest,loc,sec})=>{const cd=x.arvlCd,b=+x.barvlDt||0,soon=sec<=90;
  const eta=cd=='0'?'당역 진입':cd=='1'?'당역 도착':((b>0&&b<=1800)||/분.*후/.test(x.arvlMsg2||''))?(sec<=30?'곧 도착':`${Math.floor(sec/60)}분 ${Math.round(sec%60)}초`):cd=='3'?'전역 출발':cd=='4'?'전역 진입':cd=='5'?'전역 도착':rte(String(x.arvlMsg2||'').replace(/\s*\(.*\)$/,'').replace(/\[(\d+)\]/,'$1'));
  const ex=/급행|특급|ITX/.test(x.btrainSttus||''),info=[loc&&loc!=cur?'지금 '+rte(loc):'',x.btrainNo?rte(x.btrainNo)+'열차':''].filter(Boolean).join(' · ');
  h+=`<div class="arr"><div class="a1"><b>${rte(dest)}</b>${ex?`<span class="tg xp">${rte(x.btrainSttus)}</span>`:''}${x.lstcarAt=='1'?'<span class="tg lt">막차</span>':''}<span class="eta${soon||cd=='0'||cd=='1'?' soon':''}">${eta}</span></div>${info?`<div class="a2">${info}</div>`:''}</div>`});
 return h+`</div></div>`}
function rtEnd(g){const l=L[g.k];return `<div class="tr"><div class="th" style="background:${l.bg||l.c};color:${l.f||'#fff'}"><span>${l.n} <span class="rtp">● 실시간</span></span><span>${rte(g.to)} 방면</span></div><div class="arrs"><div class="arr"><div class="a1"><b>🌙 다가오는 열차 없음</b><span class="eta">${g.first<Infinity?'첫차 '+hm(g.first):''}</span></div><div class="a2">실시간 정보에 이 방향 열차가 없어요. 오늘 운행이 끝났을 가능성이 커요.</div></div></div></div>`}
function rtNote(n,Gs){const d=RTON&&RTC[n]&&RTC[n].d,any=Gs.some(g=>g.rt||g.end);
 if(any){const els=Gs.filter(g=>g.rt).flatMap(g=>g.t.map(t=>t.el)),a=Math.round(els.length?Math.min(...els):(Date.now()-d.rcv)/1000);return `<p class="note">※ <span class="rtp rtq">● 실시간</span> 표시가 붙은 칸은 서울시 실시간 도착정보예요 (약 ${a}초 전 정보). 표시가 없는 칸은 배차 간격과 첫차·막차로 계산한 값이에요.</p>`}
 const why=d&&!d.ok?({limit:'오늘 실시간 조회 한도를 다 써서',key:'실시간 인증키가 맞지 않아서',net:'실시간 서버에 연결되지 않아서',api:'서울시 실시간 정보를 받지 못해서'})[d.reason]:'';
 return `<p class="note">※ ${why?why+' ':''}실제 실시간 위치가 아니라, 노선별 실제 운행 계통(행선지)·배차 간격·첫차/막차를 본떠 계산한 도착 정보입니다.</p>`}
// ===== 실시간 열차 위치: 확대해 있을 때 화면에 보이는 노선의 열차를 진짜 위치로 그림 =====
// 노선 하나만 볼 때: 그 노선을 15초마다. 전체 보기: 화면에 보이는 노선 12개까지를 20초마다 (위치 키는 갤러리 등록으로 조회 한도가 풀림)
const RTPMAX=12,RTPD={},rtpEl=new Map();let RTPV=[],RTPVk='';
const rtpCov=k=>!!k&&!!L[k]&&Object.values(RTID).includes(+k)&&!L[k].boat&&LREG(k)=='수도권';
function rtpBase(){return RTON&&!hmode&&tOn&&svg.classList.contains('z')&&document.visibilityState!='hidden'&&!FOL&&!RIDE}
// 화면(x0~x1, y0~y1)을 지나가는 노선. 가운데에서 가까운 순서로 RTPMAX개까지
function rtpVis(x0,y0,x1,y1){const key=[x0,y0,x1,y1].map(v=>Math.round(v/15)).join(',')+'|'+flt;if(key==RTPVk)return RTPV;RTPVk=key;
 if(flt)return RTPV=rtpCov(flt)?[+flt]:[];
 const cx=(x0+x1)/2,cy=(y0+y1)/2,out=[];
 for(const k of new Set(Object.values(RTID))){if(!rtpCov(k)||!ADJ[k])continue;let best=Infinity;const g=ADJ[k];
  for(const s in g){const p=P[s];if(!p)continue;for(const v of g[s]){const q=P[v];if(!q||v<s)continue;
   if(Math.max(p[0],q[0])<x0||Math.min(p[0],q[0])>x1||Math.max(p[1],q[1])<y0||Math.min(p[1],q[1])>y1)continue;
   const dx=q[0]-p[0],dy=q[1]-p[1],t=Math.max(0,Math.min(1,((cx-p[0])*dx+(cy-p[1])*dy)/((dx*dx+dy*dy)||1))),d=Math.hypot(p[0]+dx*t-cx,p[1]+dy*t-cy);if(d<best)best=d}}
  if(best<Infinity)out.push([k,best])}
 return RTPV=out.sort((a,b)=>a[1]-b[1]).slice(0,RTPMAX).map(a=>a[0])}
const rtpIv=k=>window.GUIDE&&GUIDE.line&&GUIDE.line()==k?6000:flt?15000:20000,rtpFresh=()=>flt?60000:90000; // 하차 알림·길 안내로 따라가는 열차의 노선은 6초마다
setInterval(()=>{if(!rtpBase())return;RTPV.forEach(k=>{const c=RTPD[k]=RTPD[k]||{f:0,busy:false,d:null};if(c.busy||Date.now()-c.f<rtpIv(k))return;c.busy=true;
 fetch('api/positions?line='+encodeURIComponent(L[k].n),{cache:'no-store'}).then(r=>r.json()).then(j=>{j.rcv=Date.now();c.d=j}).catch(()=>{}).finally(()=>{c.busy=false;c.f=Date.now();window.TQ&&TQ()})})},1000);
const rtpRows=k=>(RTPD[k].d.rows||[]).filter(x=>RTID[x.subwayId]==k&&(+x._age||0)<590);
// 낮에 열차가 하나도 안 오면 실시간 정보가 빠진 걸로 보고 계산 위치를 그대로 둠. 밤(23시~5시 반)에는 운행이 끝난 걸로 보고 비워 둠
const rtpLate=()=>{const d=new Date(),h=d.getHours()+d.getMinutes()/60;return h>=23||h<5.5};
const rtpGot=k=>{const c=RTPD[k];return !!c&&!!c.d&&c.d.ok&&Date.now()-c.d.rcv<rtpFresh()};
const rtpOk=k=>rtpGot(k)&&(rtpLate()||rtpRows(k).length>0);
// 실시간 정보가 있는 노선들 (이 노선들은 계산한 열차 대신 실시간 열차를 그림)
function rtpKeys(f,x0,y0,x1,y1){if(!rtpBase())return null;const s=new Set(rtpVis(x0,y0,x1,y1).filter(rtpOk));return s.size?s:null}
// 열차가 지금 있는 역과 상태(진입·도착·출발·전역 출발)로 지도 위 자리를 정함
function rtpPlace(k,x){const s=rtPN(x.statnNm),g=ADJ[k];if(!P[s]||!g||!g[s])return null;
 const nb=[...g[s]],up=String(x.updnLine||''),a=L[k].a,i=L[k].loop?a.indexOf(s):-1;let nx=null,pv=null;
 if(i>=0){const N=a.length,dr=/내선|^0$/.test(up)?1:-1;nx=a[(i+dr+N)%N];pv=a[(i-dr+N)%N]}
 else{const d=rtPN(x.statnTnm),p=d&&d!=s&&g[d]?bfs(k,s,d):null;if(p&&p.length>1){nx=p[1];pv=nb.find(v=>v!=nx&&!p.includes(v))||null}}
 const lp=(u,v,f)=>[P[u][0]+(P[v][0]-P[u][0])*f,P[u][1]+(P[v][1]-P[u][1])*f,P[v][0]-P[u][0],P[v][1]-P[u][1]],st=String(x.trainSttus);let q;
 // 역에 '도착'한 열차는 역 한가운데가 아니라 들어온 쪽으로 조금 앞에 (환승역에서 여러 노선·방향 열차가 한 점에 겹치지 않게)
 const near=(u,d)=>{const sl=Math.hypot(P[s][0]-P[u][0],P[s][1]-P[u][1])||1;return lp(u,s,1-Math.min(d,sl*.35)/sl)};
 if(st=='0'&&pv)q=lp(pv,s,.75);else if(st=='1'&&pv)q=near(pv,6);else if(st=='2'&&nx)q=lp(s,nx,.2);else if(st=='3'&&pv)q=lp(pv,s,.4);
 else{const h=nx?lp(s,nx,0):pv?lp(pv,s,1):[0,0,1,0];q=[P[s][0],P[s][1],h[2],h[3]]}
 return {x:q[0],y:q[1],dx:q[2],dy:q[3],s}}
// (예전 페이지와 맞추기)
function rtpOn(k){const s=rtpBase()&&k?new Set(rtpVis(vb.x-80,vb.y-80,vb.x+vb.w+80,vb.y+vb.h+80).filter(rtpOk)):null;return !!s&&s.has(+k)}
function rtpDraw(k,x0,y0,x1,y1){rtpDrawAll(new Set([+k]),x0,y0,x1,y1)}
function rtpClear(){if(rtpEl.size)rtpDrawAll(null)}
// 오른쪽 위 안내: 어느 노선이 실시간인지, 몇 초 전 정보인지
function rtpLeg(){const e=$('rtleg');if(!e)return;const on=rtpBase();let t='';
 if(on){const ks=RTPV.filter(rtpOk),bad=RTPV.map(k=>RTPD[k]&&RTPD[k].d).find(d=>d&&!d.ok);
  if(ks.length){const rs=ks.flatMap(rtpRows),n=new Set(rs.map(x=>x.subwayId+x.trainNo)).size,a=Math.round(Math.min(...ks.map(k=>(Date.now()-RTPD[k].d.rcv)/1000))+(rs.length?Math.min(...rs.map(x=>+x._age||0)):0));
   t=flt?(n?`<i class="lv"></i>${L[flt].n} 열차 ${n}대<small>${a}초 전</small>`:`<i class="lv"></i>${L[flt].n}<small>지금 다니는 열차가 없어요</small>`)
    :`<i class="lv"></i>${ks.map(k=>L[k].n).join(', ')} 실시간<small>${a}초 전</small>`+(n?'':'<small>다니는 열차 없음</small>')}
  else if(bad&&bad.reason=='limit')t='<i class="lv off"></i>계산한 위치<small>오늘 실시간 조회를 다 썼어요</small>';
  else if(RTPV.some(rtpGot))t='<i class="lv off"></i>계산한 위치<small>실시간 정보가 안 와요</small>'}
 // 꼬리표: 빨간 점(깜빡임) + 노선 + 흐린 시간
 e.hidden=!t;if(t&&e._h!==t){e._h=t;e.innerHTML=t}
 // 혼잡도 안내(왼쪽 위)가 떠 있으면 겹치지 않게 그 아래로
 if(t){const cr=$('crleg'),y=cr&&!cr.hidden?cr.offsetTop+cr.offsetHeight+6:10;if(e._y!==y){e._y=y;e.style.top=y+'px'}}}
function rtTap(el){const x=el._x||{},k=el._k,st={0:'진입',1:'도착',2:'출발',3:'전역 출발'}[x.trainSttus]||'';toast(`${L[k]?L[k].n:''} ${rtPN(x.statnTnm)}행 · ${x.trainNo}열차 · 지금 ${rtPN(x.statnNm)} ${st}`,3500);if(el._s)open(el._s)}
// ===== 실시간 혼잡: 서울시 실시간 도시데이터 (주요 장소 근처 역만. 서버가 장소마다 10분 저장) =====
// 그 근처 역들의 최근 30분 지하철 승차 인원으로, 통계·시간대로 어림한 승강장 혼잡도를 바로잡음. 나머지 역은 어림값 그대로
window.CRCOV=null;const CRD={};
(async()=>{try{const r=await fetch('api/crowd?list=1',{cache:'no-store'});if(!r.ok)return;const j=await r.json();if(j&&j.ok&&j.key&&Array.isArray(j.st))window.CRCOV=new Set(j.st)}catch(e){}})();
// 이 역 실시간 혼잡을 (5분에 한 번까지) 서버에 물어봄. 같은 장소를 대표로 쓰는 역들도 같이 채움
function crWant(n){if(!window.CRCOV||!CRCOV.has(n)||document.visibilityState=='hidden')return;const c=CRD[n]=CRD[n]||{f:0,busy:false,d:null};if(c.busy||Date.now()-c.f<300000)return;c.busy=true;
 fetch('api/crowd?st='+encodeURIComponent(n),{cache:'no-store'}).then(r=>r.json()).then(j=>{j.rcv=Date.now()-(+j.age||0)*1000;c.d=j;if(j.ok)(j.own||[]).forEach(s=>{if(s==n)return;const o=CRD[s]=CRD[s]||{f:0,busy:false,d:null};if(!o.busy){o.d=j;o.f=Date.now()}})})
  .catch(()=>{}).finally(()=>{c.busy=false;c.f=Date.now();if(cur==n&&panel.classList.contains('open'))render();if(window.CROWD&&window.crowdPaint)crowdPaint()})}
// 혼잡도 지도: 화면 가운데에서 가까운 실시간 역부터 한 번에 4곳까지
function crView(){if(!window.CRCOV||!window.CROWD)return;const cx=vb.x+vb.w/2,cy=vb.y+vb.h/2;
 [...CRCOV].filter(n=>P[n]&&P[n][0]>vb.x&&P[n][0]<vb.x+vb.w&&P[n][1]>vb.y&&P[n][1]<vb.y+vb.h).sort((a,b)=>Math.hypot(P[a][0]-cx,P[a][1]-cy)-Math.hypot(P[b][0]-cx,P[b][1]-cy)).slice(0,4).forEach(crWant)}
setInterval(crView,20000);
// 실시간 값으로 바로잡는 비율: (이 역 몫의 분당 승차) ÷ (어림 모형의 분당 승차). 0.3~3.5배 안에서만
window.CRLIVE=(n,base)=>{const c=CRD[n],d=c&&c.d;if(!d||!d.ok||!d.sub||!d.sub.on30||Date.now()-d.rcv>1500000)return null;
 const sd=s=>window.stDay?stDay(s):1,ws=(d.stns||[n]).filter(s=>ST[s]),tot=ws.reduce((a,s)=>a+sd(s),0)||1,share=ws.includes(n)?sd(n)/tot:1/Math.max(1,ws.length);
 const rate=(d.sub.on30[0]+d.sub.on30[1])/2/30*share;if(!(base>.3))return null;return {r:Math.max(.3,Math.min(3.5,rate/base)),rate,d}};
// 역 정보 판 혼잡 줄 아래 설명 (실시간일 때)
window.crNote=lv=>{const d=lv.d,t=/\d{1,2}:\d{2}/.exec(d.ptime||'');const a=d.sub.on30,f=v=>Math.round(v).toLocaleString();
 return `<small><b class="crlv">실시간</b> 서울시 실시간 도시데이터로 바로잡은 값이에요${t?` (${t[0]} 기준)`:''}. 최근 30분 동안 ${rte(d.area)} 근처 역${(d.stns||[]).length>1?` ${d.stns.length}곳`:''}에서 ${f(a[0])}~${f(a[1])}명이 탔고, 주변 인구는 '${rte(d.lvl||'정보 없음')}'이에요.</small>`};
// ===== 실시간 열차를 부드럽게 =====
// 서울시 열차 위치는 '어느 역에 진입·도착·출발'처럼 역 단위로, 그것도 20초마다 와서 그대로 그리면 멈췄다가 한 번에 뜀.
// 받은 위치에서부터 역 사이 운행 시간대로 '지금쯤 여기'를 계속 움직여 그리고,
// 새 위치가 오면 순간이동 없이 속도를 살짝 올리거나 늦춰서 맞춤 (뒤로는 가지 않음)
const RTS=new Map();let rtsRaf=0,rtsT=0,rtsW=0;
const rtsRM=window.matchMedia?matchMedia('(prefers-reduced-motion: reduce)'):{matches:false};
// 역 사이 운행 시간(초). 처음엔 노선마다 시간표 어림의 평균 ×0.8 (서울 지하철은 한 역에 2분 안팎)로 시작해서,
// 실시간 열차가 실제로 역과 역 사이를 달린 시간을 볼 때마다 그 구간과 노선 평균을 고침
const RTL={},RTO={},RDW=25;
// 다음 역 보고가 아직 안 왔을 때: 역에 먼저 가서 서 있지 않고 마지막 RSW초 거리는 점점 느려지며 다가감 (보고가 오면 그때 들어가 섬)
// → 지도에서 역에 서는 때와 서울시가 '도착'을 알리는 때(하차 알림이 오는 때)가 맞음
const RSW=18,rtsSoft=(v,m)=>v<=m-RSW?v:m-RSW*Math.exp(-(v-(m-RSW))/RSW);
function rtsLine(k){if(RTL[k]==null){const a=L[k].a,id={};let s=0,n=0;
  RUNS.forEach(r=>{if(r.k!=k||r.ix||r.l.boat)return;for(let q=0;q+1<r.path.length;q++)id[r.path[q]+'|'+r.path[q+1]]=(r.cum[q+1]-r.cum[q])*60});
  for(let i=1;i<a.length;i++){const v=id[a[i-1]+'|'+a[i]]||id[a[i]+'|'+a[i-1]];if(v){s+=v;n++}}
  RTL[k]=Math.max(50,Math.min(400,(n?s/n:150)*.9-RDW))}
 return RTL[k]}
const segT=(k,a,b)=>RTO[k+'|'+a+'|'+b]||RTO[k+'|'+b+'|'+a]||rtsLine(k);
function rtsLearn(k,a,b,obs){if(!(obs>=30&&obs<=600))return;const id=k+'|'+a+'|'+b,o=RTO[id];RTO[id]=o?o*.5+obs*.5:obs;RTL[k]=rtsLine(k)*.85+obs*.15}
const rtsDir=x=>/내선|^0$/.test(String(x.updnLine||''))?1:-1;
const rtsLoop=(k,x,s)=>!!L[k].loop&&L[k].a.includes(s)&&L[k].a.includes(rtPN(x.statnNm));
// 이 열차가 가는 쪽으로 from부터 n역
function rtsFwd(k,x,from,n){const a=L[k].a;
 if(rtsLoop(k,x,from)){const N=a.length,d=rtsDir(x),i=a.indexOf(from),o=[];for(let m=0;m<Math.min(n,N);m++)o.push(a[((i+d*m)%N+N)%N]);return o}
 const t=rtPN(x.statnTnm);if(!t||!ADJ[k][t]||t==from)return [from];const p=bfs(k,from,t);return p?p.slice(0,n):[from]}
// 지나온 쪽으로 m역 (앞에 올수록 먼 역)
function rtsBack(k,x,from,nx,m){const a=L[k].a,o=[];let c=from,f=nx;
 for(let i=0;i<m;i++){let v=null;if(rtsLoop(k,x,c)){const N=a.length;v=a[((a.indexOf(c)-rtsDir(x))%N+N)%N]}else v=[...(ADJ[k][c]||[])].find(u=>u!=f&&u!=from&&!o.includes(u))||null;
  if(!v)break;o.unshift(v);f=c;c=v}
 return o}
// from 앞뒤로 이은 경로: r 역들, S 각 역에 닿는 시각(초, 경로 첫 역이 0), w 각 역 정차 시간, i0 from의 자리
function rtsRoute(k,x,from){if(!ADJ[k]||!ADJ[k][from]||!P[from])return null;const f=rtsFwd(k,x,from,10),b=rtsBack(k,x,from,f[1],2),r=[...b,...f].filter(n=>P[n]),S=[0],w=[];
 if(r[b.length]!=from)return null;
 for(let i=0;i<r.length;i++){w.push(RDW);if(i+1<r.length)S.push(S[i]+RDW+segT(k,r[i],r[i+1]))}
 return {r,S,w,i0:b.length}}
// 받은 위치(경로의 j번째 역, 상태)를 경로 위 시각으로. 상태: 0 진입, 1 도착, 2 출발, 3 전역 출발
function rtsAt(R,j,st){const S=R.S,w=R.w;
 if(st=='1')return S[j]+2;if(st=='2')return Math.min(S[j]+w[j]+2,S[S.length-1]);
 if(j>0&&st=='0')return S[j]-12;if(j>0&&st=='3')return S[j-1]+w[j-1]+2;return S[j]}
const rtsSeg=(R,t)=>{let i=0;while(i+1<R.S.length&&R.S[i+1]<=t)i++;return i};
// 역에 선 열차는 역 한가운데가 아니라 들어온 쪽으로 조금 앞에 (환승역에서 여러 노선 열차가 한 점에 겹치지 않게)
function rtsStop(R,i){const s=P[R.r[i]];if(!i)return s;const p=P[R.r[i-1]],dx=s[0]-p[0],dy=s[1]-p[1],l=Math.hypot(dx,dy)||1,d=Math.min(6,l*.35)/l;return [s[0]-dx*d,s[1]-dy*d]}
// 경로 위 시각 t에 열차가 있는 자리와 방향
function rtsPos(R,t){const i=rtsSeg(R,t),r=R.r,e=t-R.S[i],s=P[r[i]];
 if(i+1>=r.length||e<R.w[i]){const q=rtsStop(R,i),u=i?P[r[i-1]]:s,v=i?s:i+1<r.length?P[r[i+1]]:s;return {x:q[0],y:q[1],a:Math.atan2(v[1]-u[1],v[0]-u[0]),s:r[i]}}
 const run=R.S[i+1]-R.S[i]-R.w[i],f=Math.min(1,Math.max(0,(e-R.w[i])/(run||1))),g=f*.4+f*f*(3-2*f)*.6; // 떠날 때·설 때 조금 천천히
 const h=along([rtsStop(R,i),s,rtsStop(R,i+1)],g),n=P[r[i+1]],dx=h[2]||n[0]-s[0],dy=h[3]||n[1]-s[1];
 return {x:h[0],y:h[1],a:Math.atan2(dy,dx),s:f<.5?r[i]:r[i+1]}}
// 새 위치가 오면: 지금 그리는 자리는 그대로 두고(구간 안 몇 % 지점인지 그대로) 맞춰 갈 목표만 바꿈.
// 처음 보는 열차나 너무 어긋난 열차만 바로 그 자리로
function rtsSync(T,k,x,t0){const s=rtPN(x.statnNm),st=String(x.trainSttus);if(!P[s]||!ADJ[k]||!ADJ[k][s])return null;
 // 지난번 '출발'부터 이번 '진입·도착'까지 걸린 시간으로 그 구간 운행 시간을 배움
 let got=false;if(T&&T.dep&&(st=='1'||st=='0')){const R0=T.R,i=R0.r.indexOf(T.dep.s);if(i>=0&&R0.r[i+1]==s){rtsLearn(k,T.dep.s,s,(t0-T.dep.t)/1000+(st=='0'?12:0));got=true}}
 let R=null,cur=null,j=0;
 if(T){const i=rtsSeg(T.R,T.tau),A=T.R.r[i],e=T.tau-T.R.S[i],w0=T.R.w[i],run0=i+1<T.R.S.length?T.R.S[i+1]-T.R.S[i]-w0:0;
  for(const from of A==s?[s]:[A,s]){const Q=rtsRoute(k,x,from);if(!Q)continue;const ia=from==A?Q.i0:Q.r.indexOf(A),js=from==s?Q.i0:Q.r.indexOf(s);
   if(ia<0||js<0)continue;R=Q;j=js;const run1=ia+1<Q.S.length?Q.S[ia+1]-Q.S[ia]-Q.w[ia]:0;
   cur=Q.S[ia]+(e<w0||!run0||!run1?Math.min(e,Q.w[ia]):Q.w[ia]+(e-w0)/run0*run1);break}}
 if(!R){R=rtsRoute(k,x,s);if(!R)return null;j=R.i0}
 // 보고 뒤 어디까지 미리 가도 되는지: 전역 출발(3)이면 그 역에 닿기 전까지, 진입(0)이면 그 역 정차까지, 도착·출발이면 다음 역에 닿기 전까지
 const LS=R.S.length-1,max=st=='3'?R.S[j]:st=='0'?Math.min(R.S[j]+R.w[j],R.S[LS]):R.S[Math.min(j+1,LS)];
 const rep=rtsAt(R,j,st),tg=rtsSoft(rep+Math.max(0,Date.now()-t0)/1000,max);
 if(cur==null||Math.abs(tg-cur)>100)cur=tg;
 const dep=st=='2'?{s,t:t0}:st=='3'&&j>0?{s:R.r[j-1],t:t0}:got?null:T&&T.dep;
 return {a:T?T.a:null,R,tau:cur,rep,t0,max,dep}}
// 목표보다 늦으면 조금 빨리(최대 6배), 앞서면 천천히 (8초 넘게 앞서면 그 자리에서 기다림). 오래 화면을 떠났다 오면 바로 그 자리로
function rtsStep(T,dt,now){const tg=rtsSoft(T.rep+Math.max(0,now-T.t0)/1000,T.max),g=tg-T.tau;
 if(g>100){T.tau=tg;return}T.tau+=dt*(g>0?Math.min(6,1+g/6):Math.max(0,1+g/8))}
// 실시간 열차는 지도 위에 얹은 투명한 판(#rtov)에 열차마다 작은 조각으로 따로 올려서 그림.
// 지도 SVG 안에서 열차를 움직이면 지도 전체를 다시 그려서 폰이 힘든데, 따로 올린 조각은 자리만 옮기면 돼서(다시 그리지 않음) 매 프레임 움직여도 가벼움.
// 모양·색은 계산 열차(지도 SVG의 3칸 열차)와 똑같고, 크기도 지도 확대에 맞춤
const RCL=['night','crowd'];let rtov=null,rtsK=0,rtsCl='';
function rtsOv(){if(rtov)return rtov;rtov=document.createElement('div');rtov.id='rtov';rtov.setAttribute('aria-hidden','true');svg.after(rtov);
 const cs=document.createElement('style');cs.textContent='#rtov{position:absolute;left:0;top:0;width:0;height:0;overflow:visible;pointer-events:none;z-index:1}#rtov .rtd{position:absolute;left:0;top:0;width:0;height:0;will-change:transform}#rtov .rtd>svg{position:absolute;overflow:visible;display:block}#rtov .rtd>svg{will-change:transform}';document.head.appendChild(cs);
 // 지도 화면·밤/혼잡 모양이 바뀌면 바로 따라감
 new MutationObserver(()=>{rtsK=0;rtsPaint(0,true)}).observe(svg,{attributes:true,attributeFilter:['viewBox','class','style']});
 if(window.ResizeObserver)new ResizeObserver(()=>{rtsK=0;rtsPaint(0,true)}).observe(svg);
 // 판은 손가락을 그대로 지도로 보냄: 지도를 누른 자리 가까이에 실시간 열차가 있으면 그 열차를 누른 걸로
 svg.addEventListener('click',e=>{if(drag||!RTS.size||!window.rtTap)return;const m=svg.getScreenCTM();if(!m)return;const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());
  let best=null,bd=(window.TRH||18)*(window.TSV||.5)*1.15;for(const T of RTS.values()){if(!T.vis)continue;const d=Math.hypot(T.X-pt.x,T.Y-pt.y);if(d<bd){bd=d;best=T}}
  if(best){e.stopImmediatePropagation();e.preventDefault();rtTap({_x:best.x,_k:best.k,_s:best.s})}},true);
 return rtov}
// 열차 조각 하나: 작은 SVG 안에 지도 열차와 같은 3칸 열차 + 가운데칸 지붕의 빨간 불(실시간 표시). 급행 꼬리표는 돌지 않게 따로
function rtsMk(T){const d=document.createElement('div'),x=T.x,NS='http://www.w3.org/2000/svg',l=L[T.k];d.className='rtd';
 const sv=document.createElementNS(NS,'svg');sv.setAttribute('viewBox','-30 -15 60 30');d.appendChild(sv);const rt=mk('g',{class:'trn rtt'},sv);
 if(window.TRN)TRN(rt,l.c);else mk('rect',{class:'td',x:-6.5,y:-3.6,width:13,height:7.2,rx:3.6,fill:l.c},rt);
 // 지붕 집전기 자리의 빨간 점 = 실시간 위치 (앱 아이콘의 빨간 점처럼)
 mk('circle',{class:'rlv',cx:window.TRP||0,cy:0,r:1.4},rt);
 // 옆면·그림자는 화면 아래쪽으로 비킨 따로 된 조각에 (열차와 같은 각도로 돎)
 const ev=document.createElementNS(NS,'svg');ev.setAttribute('viewBox','-30 -15 60 30');d.insertBefore(ev,sv);const eg=mk('g',{class:'trn rtt'},ev);if(rt._e){rt._e.removeAttribute('transform');eg.appendChild(rt._e)}d._ev=ev;
 // 급행 꼬리표는 돌지 않게 따로
 const bx=document.createElementNS(NS,'svg');bx.setAttribute('viewBox','-30 -15 60 30');d.appendChild(bx);const g=mk('g',{class:'trn rtt'},bx);
 if(x.directAt=='1'||x.directAt=='7'){rt.classList.add('ex');g.classList.add('ex');window.EXB?EXB(g):mk('text',{class:'exl',y:2.2},g).textContent='급'}
 d._sv=sv;d._bx=bx;d._k=-1;rtsOv().appendChild(d);rtpEl.set(T.key,d);return d}
// 지도 좌표 → 화면(px) 좌표
function rtsMap(){const W=svg.clientWidth,H=svg.clientHeight,v=svg.viewBox.baseVal,s=Math.min(W/v.width,H/v.height);return {W,H,s,tx:(W-v.width*s)/2-v.x*s,ty:(H-v.height*s)/2-v.y*s}}
// 열차 자리와 방향 (진행 방향 오른쪽으로 살짝 비켜서, 상·하행이 겹치지 않게)
function rtsXY(T,R,tau){const p=rtsPos(R,tau),o=(window.TSV||.5)*((window.TRW||4.5)+1.2);return {x:p.x-Math.sin(p.a)*o,y:p.y+Math.cos(p.a)*o,a:p.a,s:p.s}}
// 1초마다 열차 조각마다 '지금 자리 → 1.2초 뒤 자리'로 미끄러지는 움직임을 맡김. 움직임은 화면 합성 단계가 알아서 매 프레임 그려서
// 자바스크립트는 1초에 한 번만 일함 (매 프레임 열차를 옮기면 폰이 힘들어함). 다음 움직임은 지금 보이는 자리에서 이어 붙여서 끊기거나 튀지 않음
const RLA=1200;
function rtsPaint(dt,force){const M=rtsMap(),on=RTS.size&&rtpBase()&&svg.classList.contains('z')&&!svg.classList.contains('notr');
 if(rtov)rtov.style.display=on?'':'none';const now=Date.now();
 for(const T of RTS.values())if(dt>0)rtsStep(T,dt,now);
 if(!on||!M.W||!M.H)return;rtsOv();
 const m=80,x0=vb.x-m,y0=vb.y-m,x1=vb.x+vb.w+m,y1=vb.y+vb.h+m,ts=window.TSV||.5,k=M.s*ts,kk=Math.round(k*100)/100,cl=RCL.filter(c=>svg.classList.contains(c)).join(' ');
 if(kk!==rtsK||cl!==rtsCl){rtsK=kk;rtsCl=cl;force=true}
 const pn=performance.now(),calm=rtsRM.matches;
 for(const T of RTS.values()){const q=rtsXY(T,T.R,T.tau),vis=q.x>=x0&&q.x<=x1&&q.y>=y0&&q.y<=y1;T.s=q.s;T.X=q.x;T.Y=q.y;T.vis=vis;let d=rtpEl.get(T.key);
  if(!vis){if(d&&d.style.display!='none'){d.style.display='none';if(d._an){d._an.cancel();d._ar.cancel();d._ae.cancel();d._an=null}d._f=null}continue}
  if(!d)d=rtsMk(T);else if(d.style.display)d.style.display='';
  if(d._k!==rtsK){d._k=rtsK;const w=60*kk,h=30*kk,dz=(window.TRD||0)*kk;for(const e of [d._ev,d._sv,d._bx])if(e)Object.assign(e.style,{left:-w/2+'px',top:(e===d._ev?dz:0)-h/2+'px',width:w+'px',height:h+'px'})}
  if(d._cl!==rtsCl){d._cl=rtsCl;for(const e of [d._ev,d._sv,d._bx])e.setAttribute('class',rtsCl)}
  // 1.2초 뒤 자리: 같은 규칙으로 미리 움직여 봄
  const F={...T};rtsStep(F,RLA/1000,now+RLA);const f=rtsXY(F,F.R,F.tau);
  const A=d._f&&!force?(()=>{const g=d._f,u=Math.min(1,Math.max(0,(pn-g.t)/RLA));return {x:g.x0+(g.x1-g.x0)*u,y:g.y0+(g.y1-g.y0)*u,a:g.a0+(g.a1-g.a0)*u}})():{x:M.tx+q.x*M.s,y:M.ty+q.y*M.s,a:q.a*57.2958};
  const B={x:M.tx+f.x*M.s,y:M.ty+f.y*M.s,a:0};B.a=A.a+((f.a*57.2958-A.a)%360+540)%360-180; // 도는 쪽은 짧은 쪽으로
  const tf=c=>`translate3d(${c.x.toFixed(2)}px,${c.y.toFixed(2)}px,0)`,rf=c=>`rotate(${c.a.toFixed(2)}deg)`;
  if(d._an){d._an.cancel();d._ar.cancel();d._ae.cancel();d._an=null}
  if(calm||!d.animate){d.style.transform=tf(B);d._sv.style.transform=d._ev.style.transform=rf(B)}
  else{d.style.transform=tf(A);d._sv.style.transform=d._ev.style.transform=rf(A);const o={duration:RLA,easing:'linear',fill:'forwards'},K=[{transform:rf(A)},{transform:rf(B)}];d._an=d.animate([{transform:tf(A)},{transform:tf(B)}],o);d._ar=d._sv.animate(K,o);d._ae=d._ev.animate(K,o)}
  d._f={t:pn,x0:A.x,y0:A.y,a0:A.a,x1:B.x,y1:B.y,a1:B.a}}}
// 1초마다: 열차 위치를 셈하고 열차 조각마다 다음 1.2초 움직임을 맡김. 그 사이에는 자바스크립트가 쉼 (화면 합성 단계가 알아서 움직임)
function rtsFrame(){rtsRaf=0;if(!RTS.size||!rtpBase()){rtsPaint(0);return}const pn=performance.now(),dt=Math.min(3,(pn-(rtsT||pn))/1000);rtsT=pn;rtsW=pn;rtsPaint(dt);
 rtsRaf=setTimeout(rtsFrame,1000)}
// 받은 실시간 위치를 열차별로 정리 (tick이 0.5초마다·지도를 옮길 때 부름)
function rtpDrawAll(S,x0,y0,x1,y1){const seen=new Set();
 if(S)for(const k of S){const d=RTPD[k].d;rtpRows(k).forEach(x=>{const key=k+'|'+x.trainNo+'|'+x.updnLine;if(seen.has(key))return;
  const sig=[x.statnNm,x.trainSttus,x.recptnDt,x.statnTnm].join('|');let T=RTS.get(key);
  if(!T||T.sig!==sig){const N=rtsSync(T,k,x,d.rcv-(+x._age||0)*1000);if(!N)return;Object.assign(N,{sig,key,k,X:T?T.X:null,Y:T?T.Y:null,vis:T?T.vis:false,s:T?T.s:null});RTS.set(key,T=N)}
  T.x=x;seen.add(key)})}
 for(const key of [...RTS.keys()])if(!seen.has(key))RTS.delete(key);
 for(const [key,el] of rtpEl)if(!RTS.has(key)){el.remove();rtpEl.delete(key)}
 if(RTS.size&&!rtsRaf)rtsRaf=setTimeout(rtsFrame,0)}
// ===== 하차 알림을 휴대폰 알림으로 =====
// 하차역을 정하면: 처음 한 번 알림 허락을 묻고 → 바로 '하차 알림을 켰어요' → 내리기 전 역을 떠날 때 '다음 역은 ○○' → 도착하면 '○○ 도착'.
// 화면이 꺼져 있거나 다른 앱을 보고 있어도 오게, 그 시각에 우리 서버가 휴대폰으로 보내 줌(웹 푸시).
// 서버 알림을 못 받는 폰이면, 이 페이지가 열려 있는 동안 직접 띄움
// ----- 몇 정거장 전에 알려 줄지 (1~3정거장 전). 하차 알림·길 안내가 같이 씀 -----
// 고른 정거장 전에 한 번 → 다음 역이 내릴 역일 때 한 번 → 도착할 때 한 번 (1정거장 전이면 다음 역·도착 두 번). 고른 값은 이 폰에 기억
(()=>{
 const css=document.createElement('style');css.textContent=`
.alk{margin:10px 0;padding:10px 12px;border-radius:14px;background:var(--fill)}
.pkh+.alk,.rcard+.alk{margin:10px 12px 4px}
.gpick .alk{margin:0 0 12px;padding:0;background:none}
.alk>b{display:block;font-size:13px;font-weight:700;margin-bottom:7px}
.alk .alr{display:flex;gap:6px}
.alk button{flex:1;min-width:0;height:36px;border:0;border-radius:10px;background:var(--paper);color:var(--ink);font:inherit;font-size:13px;font-weight:600;white-space:nowrap;transition:background .15s,color .15s}
.alk button[aria-pressed=true]{background:var(--ink);color:var(--paper)}
.alk button:focus-visible{outline:2px solid var(--ink);outline-offset:2px}
.alk small{display:block;margin-top:7px;font-size:12px;color:var(--ink2)}
.alk button.alt{display:inline-block;flex:none;height:auto;margin-top:6px;padding:4px 0;background:none;color:var(--ink2);font-size:12px;font-weight:500;text-decoration:underline;text-underline-offset:2px}
@media (prefers-reduced-motion:reduce){.alk button{transition:none}}`;document.head.appendChild(css);
 const get=()=>{let k=1;try{k=+localStorage.getItem('alertK')||1}catch(e){}return Math.max(1,Math.min(3,Math.round(k)||1))};
 const say=k=>k>1?`${k}정거장 전 · 다음 역 · 도착할 때`:'다음 역 · 도착할 때';
 const html=()=>{const k=get();return `<div class="alk" role="group" aria-label="내리기 몇 정거장 전에 알릴까요"><b>🔔 내리기 몇 정거장 전에 알릴까요?</b><div class="alr">${[1,2,3].map(n=>`<button type="button" data-alk="${n}" aria-pressed="${n==k}">${n}정거장 전</button>`).join('')}</div><small>${say(k)} 진동과 함께 알려요</small><button type="button" class="alt" data-alt="1">10초 뒤 시험 알림 받기 (창을 닫고 기다려 보세요)</button></div>`};
 window.ALK={get,say,html};
 // 누르면: 이 폰에 기억 → 보이는 칸 모두 바꿈 → 켜 둔 하차 알림·길 안내에도 바로 반영 ('alk' 이벤트)
 document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-alk],[data-alt]');if(!b)return;
  if(b.dataset.alt){e.stopPropagation();e.preventDefault();test();return}e.stopPropagation();e.preventDefault();const k=+b.dataset.alk;
  try{localStorage.setItem('alertK',String(k))}catch(x){}
  document.querySelectorAll('[data-alk]').forEach(x=>x.setAttribute('aria-pressed',String(+x.dataset.alk==k)));document.querySelectorAll('.alk small').forEach(x=>x.textContent=say(k)+' 진동과 함께 알려요');
  try{navigator.vibrate&&navigator.vibrate(40)}catch(x){}
  window.dispatchEvent(new CustomEvent('alk',{detail:k}))},true);
 // 시험 알림: 10초 뒤 서버가 휴대폰으로 보냄 → 창을 닫거나 화면을 꺼도 오는지, 진동이 울리는지 바로 확인
 async function test(){let perm='denied';try{perm=!window.Notification?'denied':Notification.permission=='default'?await Notification.requestPermission():Notification.permission}catch(e){}
  if(!window.Notification||!('PushManager' in window))return toast('이 브라우저는 창을 닫으면 알림을 못 받아요 · 아이폰·아이패드는 홈 화면에 추가한 앱에서 해 보세요',5000);
  if(perm!='granted')return toast('알림이 막혀 있어요 · 주소창 왼쪽 아이콘 → 권한 → 알림을 허용해 주세요',5000);
  const P=window.RPUSH;let ok=false;try{const s=P&&await P.subOf(await P.reg());if(s){const id='t'+Math.random().toString(36).slice(2,10)+Date.now().toString(36);
   const j=await(await fetch('api/ride',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,sub:s.toJSON(),ev:[{at:Date.now()+10000,title:'🔔 시험 알림',body:'창을 닫아도 이렇게 와요. 내릴 때도 이렇게 알려 드려요',vib:[500,200,500,200,500],sticky:1}]})})).json();ok=!!(j&&j.ok)}}catch(e){}
  toast(ok?'10초 뒤에 알림이 와요 · 지금 창을 닫거나 화면을 꺼 보세요':'시험 알림을 못 보냈어요 · 실시간 서버 주소로 열었을 때만 돼요',5000)}
 // 열차 정보 판: 내릴 역 고르는 목록 위, 또는 켜 둔 하차 알림 카드 아래에 고르는 칸
 const tr=window.trender;if(typeof tr=='function')window.trender=function(){const v=tr.apply(this,arguments);try{
  if(pv=='train'&&!panel.querySelector('.alk')){const h=panel.querySelector('.pkh')||(RIDE&&panel.querySelector('.rcard'));if(h)h.insertAdjacentHTML('afterend',html())}
  const ph=panel.querySelector('.pkh span');if(ph)ph.textContent=ph.textContent.replace('내리기 전 역에서 알려 드려요','알려 드려요');
  const sp=RIDE&&panel.querySelector('.rcard span');if(sp)sp.textContent=sp.textContent.replace('내리기 전 역을 떠날 때 알려 드려요.',say(get())+' 진동과 함께 알려 드려요. 화면을 끄거나 창을 닫아도 와요.')}catch(e){}return v};
})();
(()=>{
 let RID=null;try{RID=localStorage.getItem('rideId')}catch(e){}
 const at=m=>Date.now()+(m-nowM())*60000;
 // 받침이 있으면 '이에요', 없으면 '예요' (강남이에요 · 청량리예요)
 const ieyo=w=>{const c=String(w).charCodeAt(String(w).length-1)-0xAC00;return w+(c>=0&&c<11172&&c%28==0?'예요':'이에요')};
 const u8=s=>{s=String(s);const b=atob((s+'='.repeat((4-s.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(b,c=>c.charCodeAt(0))};
 const reg=async()=>{if(!('serviceWorker' in navigator))return null;try{return await Promise.race([navigator.serviceWorker.ready,new Promise(r=>setTimeout(()=>r(null),4000))])}catch(e){return null}};
 // 이 폰의 알림 받을 주소 (서버 키가 바뀌었으면 새로)
 async function subOf(r){if(!r||!r.pushManager)return null;try{const j=await(await fetch('api/push/key',{cache:'no-store'})).json();if(!j||!j.key)return null;const k=u8(j.key);
  let s=await r.pushManager.getSubscription();const o=s&&s.options&&s.options.applicationServerKey;if(s&&o&&new Uint8Array(o).join()!==k.join()){await s.unsubscribe();s=null}
  return s||await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:k})}catch(e){return null}}
 window.RPUSH={reg,subOf}; // 길 안내도 같이 씀
 const local=[];const clearLocal=()=>local.splice(0).forEach(clearTimeout);
 const show=(r,e)=>{try{if(e.vib&&document.visibilityState=='visible'&&navigator.vibrate)navigator.vibrate(e.vib)}catch(x){}try{if(r&&window.Notification&&Notification.permission=='granted')r.showNotification(e.title,{body:e.body,tag:'ride',renotify:true,requireInteraction:!!e.sticky,icon:'icon-192.png',badge:'icon-192.png',vibrate:e.vib||[200,100,200]})}catch(x){}};
 // 보낼 알림들: 지금 / 고른 정거장 전 역을 떠날 때 / 내리기 전 역을 떠날 때 / 도착할 때 (시각은 열차 시간표 기준)
 function events(){const R=RIDE;if(!R)return null;const r=RUNS[R.ri],to=R.to,nm=r.path[to],d0=r.dep[R.j],arr=d0+r.cum[to],warn=d0+r.cum[to-1]+r.dw,q=rpos(r,R.j).q,left=Math.max(1,Math.round(arr-nowM()));
  const ev=[{at:Date.now(),title:'🔔 하차 알림을 켰어요',body:`${nm}에서 내려요 · ${to-q}정거장 · 약 ${left}분 뒤 (${hm(arr)} 도착)`}];
  const kk=Math.min(ALK.get(),to-q),wk=kk>1?d0+r.cum[to-kk]+r.dw:0;
  if(wk&&at(wk)>Date.now()+5000)ev.push({at:at(wk),title:`${nm}까지 ${kk}정거장 남았어요`,body:'미리 내릴 준비하세요',vib:[300,150,300]});
  if(at(warn)>Date.now()+5000)ev.push({at:at(warn),title:`다음 역은 ${ieyo(nm)}`,body:'내릴 준비하세요',vib:[500,200,500,200,500],sticky:1});
  ev.push({at:at(arr),title:`${nm} 도착`,body:'여기서 내리세요',vib:[800,200,800,200,800,200,800],sticky:1});
  return ev}
 const post=(o,keep)=>fetch('api/ride',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o),keepalive:!!keep});
 function cancel(id){if(id)post({id,cancel:1},true).catch(()=>{})}
 async function start(quiet){let ev=events();if(!ev)return;if(quiet&&ev.length>1)ev=ev.slice(1);const old=RID,id=Math.random().toString(36).slice(2,10)+Date.now().toString(36);RID=id;try{localStorage.setItem('rideId',id)}catch(e){}
  cancel(old);clearLocal();
  // 알림 허락은 하차역을 누른 그 순간에 물어야 함 (그래서 await 앞에서)
  let perm='denied';try{perm=!window.Notification?'denied':Notification.permission=='default'?await Notification.requestPermission():Notification.permission}catch(e){}
  if(perm!='granted'){toast(perm=='denied'?'알림이 막혀 있어요 · 주소창 왼쪽 아이콘 → 권한 → 알림을 허용하면 창을 닫아도 알려 드려요':'알림을 허용하면 화면이 꺼져 있어도 내릴 역을 알려 드려요',4800);
   // 알림을 못 쓰면 이 페이지가 열려 있는 동안 진동으로라도
   ev.slice(1).forEach(e=>local.push(setTimeout(()=>{if(RID==id){try{navigator.vibrate&&navigator.vibrate(e.vib||[300])}catch(x){}toast(e.title+' · '+e.body,5000)}},Math.max(0,e.at-Date.now()))));return}
  const r=await reg(),s=await subOf(r);let ok=false;
  if(s&&RID==id){try{const j=await(await post({id,sub:s.toJSON(),ev})).json();ok=!!(j&&j.ok)}catch(e){}}
  if(RID!=id)return;
  // 서버 알림이 안 되면: 이 페이지가 열려 있는 동안 직접
  if(!ok){show(r,ev[0]);ev.slice(1).forEach(e=>local.push(setTimeout(()=>{if(RID==id)show(r,e)},Math.max(0,e.at-Date.now()))))}}
 const rs=window.rideStart,rp=window.rideStop;
 if(typeof rs=='function')window.rideStart=function(){const b=RIDE;const v=rs.apply(this,arguments);if(RIDE&&RIDE!==b)start();return v};
 // 몇 정거장 전을 바꾸면 켜 둔 하차 알림을 새 값으로 다시 맡김
 window.addEventListener('alk',()=>{if(RIDE&&RID)start(true)});
 if(typeof rp=='function')window.rideStop=function(){cancel(RID);RID=null;clearLocal();try{localStorage.removeItem('rideId')}catch(e){}return rp.apply(this,arguments)};
})();
// ===== 길 안내 (네이버지도처럼) =====
// 길찾기 결과 아래 '안내 시작' → 출발역에 곧 들어오는 실시간 열차 중 탈 열차 고르기 → 서버가 그 열차를 열차 번호로 따라가며
// 내리기 전 역을 떠날 때 · 내릴 역(갈아탈 역)에 닿을 때 휴대폰 알림. 갈아타는 역에서는 갈아탈 열차도 서버가 실시간으로 골라 줌.
// 아래쪽 안내 바에 지금 어디쯤인지(탄 열차의 실시간 위치) 계속 보여 줌. 실시간이 안 잡히면 시간표 시각대로
(()=>{
 const css=document.createElement('style');css.textContent=`
#gbar{position:fixed;left:10px;right:72px;bottom:calc(58px + env(safe-area-inset-bottom,0px) + 10px);z-index:4;display:flex;align-items:center;gap:10px;padding:9px 8px 9px 12px;border-radius:14px;background:var(--paper);color:var(--ink);box-shadow:0 6px 22px rgba(0,0,0,.18),0 0 0 1px var(--hair);font-size:13px;line-height:1.35;animation:u2in .38s cubic-bezier(.2,.9,.25,1)}
#gbar[hidden]{display:none}
#gbar .gl{flex:none;min-width:24px;height:24px;padding:0 5px;border-radius:12px;display:grid;place-items:center;color:#fff;font-weight:800;font-size:12px}
#gbar .gt{display:block;flex:1;min-width:0}
#gbar .gt b{display:block;font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#gbar .gt small{display:block;margin-top:1px;color:var(--ink2);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#gbar .gx{flex:none;border:0;background:var(--fill);color:var(--ink2);border-radius:10px;height:30px;padding:0 10px;font:inherit;font-size:12px;font-weight:600}
#gbar .gp{display:flex;gap:3px;margin-top:6px}#gbar .gp i{flex:1;height:3px;border-radius:2px;background:var(--fill)}#gbar .gp i.on{background:var(--c,#00A84D)}
.rgo{display:flex;gap:8px;margin:10px 12px 4px}.rgo+.alk{margin:8px 12px 4px}.rgo button{flex:1;height:44px;border:0;border-radius:12px;font:inherit;font-size:15px;font-weight:700;background:var(--ink);color:var(--paper)}
.rgo button.off{background:var(--fill);color:var(--ink)}
.gpick{margin:10px 12px;padding:12px;border-radius:14px;background:var(--fill)}
.gpick h4{margin:0 0 8px;font-size:14px}.gpick p{margin:6px 0 0;font-size:12px;color:var(--ink2)}
.gpick button.gi{display:flex;width:100%;align-items:center;gap:10px;margin-top:6px;padding:10px 12px;border:0;border-radius:12px;background:var(--paper);color:var(--ink);font:inherit;font-size:14px;text-align:left}
.gpick button.gi b{flex:1;font-weight:700}.gpick button.gi em{font-style:normal;font-weight:700;color:var(--sig)}
.gpick button.gs{margin-top:8px;border:0;background:none;color:var(--ink2);font:inherit;font-size:13px;text-decoration:underline}
.gpick p.gw{margin-top:8px;padding:8px 10px;border-radius:10px;background:var(--paper);color:var(--ink);line-height:1.45}
.gpick button.gi.go{justify-content:center;background:var(--ink);color:var(--paper)}.gpick button.gi.go b{flex:none}
#rtov .rtd.me>svg:nth-child(2){filter:drop-shadow(0 0 3px #FF3B3B) drop-shadow(0 0 1px #FF3B3B)}`;document.head.appendChild(css);
 const ld=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}},sv=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
 let GD=ld('guide'),GLAST=null,GST=null,gT=0;
 const ep=m=>Date.now()+(m-nowM())*60000,lc=k=>L[k]?(L[k].bg||L[k].c):'#888',lab=k=>L[k]?String(L[k].s2||L[k].n.replace(/호선$/,'')):'';
 const sidOf=k=>Object.keys(RTID).filter(id=>RTID[id]==k);
 const rtOk=k=>RTON&&!!L[k]&&!L[k].boat&&sidOf(k).length>0&&LREG(k)=='수도권';
 // 길찾기 결과를 붙잡아 둠
 const lo=window.legsOf;if(typeof lo=='function')window.legsOf=function(R){const o=lo.apply(this,arguments);GLAST={a:RS.a,b:RS.b,lg:o};return o};
 const rc=window.rcalc;if(typeof rc=='function')window.rcalc=function(){const v=rc.apply(this,arguments);try{inject()}catch(e){}return v};
 // 시간표로 계산한 시각 (실시간이 안 잡힐 때 씀): 다리마다 역을 떠나는 시각들(dp), 내리기 전 역을 떠날 때(w), 닿을 때(a)
 // 역 사이 시간 비율대로 탄 시간을 나눔 → 서버가 '몇 정거장 전'을 몇으로 바꿔도 그 시각을 앎
 function ttOf(lg,first){let tc=nowM();const out=[];lg.forEach((x,i)=>{
  if(x.t=='ride'){const n=x.st.length,n2=i==lg.findIndex(y=>y.t=='ride')&&first?{t:nowM()+first/60}:nextTrain(x.st[0],x.k,x.st[1],tc),dep=n2?n2.t:tc+3,arr=dep+x.m;
   const g=x.st.slice(0,-1).map((v,j)=>((RG[x.k]||{})[v]||{})[x.st[j+1]]||2),S=g.reduce((a,b)=>a+b,0)||1;let c=0;const dp=g.map(v=>{const t=ep(dep+x.m*c/S);c+=v;return Math.round(t)});
   out.push({w:Math.round(ep(arr-x.m*g[n-2]/S)),a:Math.round(ep(arr)),dp});tc=arr}else if(x.t=='walk')tc+=x.m||5;else tc+=3});return out}
 function legsFor(lg){const out=[];let walk=false;lg.forEach(x=>{if(x.t=='walk'){walk=true;return}if(x.t!='ride')return;out.push({k:x.k,line:L[x.k].n,sid:sidOf(x.k),st:x.st,rt:rtOk(x.k),walk});walk=false});return out}
 // 길찾기 결과에 '안내 시작' 버튼
 function inject(){const out=$('rres');if(!RTON||!out||!GLAST||GLAST.a!==RS.a||GLAST.b!==RS.b||out.querySelector('.rgo'))return;const lg=GLAST.lg;
  if(!lg.some(x=>x.t=='ride')||lg.some(x=>x.t=='hride'||x.t=='hxf'))return;const sum=out.querySelector('.rsum');if(!sum)return;
  const on=GD&&GD.a==RS.a&&GD.b==RS.b,d=document.createElement('div');d.className='rgo';
  d.innerHTML=on?'<button type="button" class="off" data-g="stop">안내 끝내기</button>':'<button type="button" data-g="go">🧭 안내 시작</button>';sum.after(d);
  if(on)d.insertAdjacentHTML('afterend',ALK.html()); // 안내 중에도 몇 정거장 전을 바꿀 수 있게
  d.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.g=='stop'){stop();rcalc()}else choose()}}
 // 알림 허락: 누른 그 순간에 물어야 해서 버튼 누를 때 물어 두고, 시작할 때 답을 기다림
 let PERM=null;
 const permAsk=()=>{try{if(window.Notification&&Notification.permission=='default')PERM=Notification.requestPermission()}catch(e){}};
 // 창을 닫아도 알림이 오는지 안내 (아이폰·아이패드는 홈 화면에 추가한 앱에서만 됨)
 const permNote=()=>!window.Notification||!('PushManager' in window)?`<p class="gw">아이폰·아이패드는 Safari 공유 버튼 → '홈 화면에 추가'로 연 앱에서만 창을 닫아도 알림이 와요. 지금은 이 화면을 켜 두면 알려 드려요.</p>`
  :Notification.permission=='denied'?`<p class="gw">알림이 막혀 있어요. 주소창 왼쪽 아이콘 → 권한 → 알림을 허용하면 창을 닫아도 알려 드려요.</p>`
  :`<p>창을 닫거나 화면을 꺼도 알림이 와요.</p>`;
 // 탈 열차 고르기: 출발역에 곧 들어오는 실시간 열차 (가는 방면이 맞는 것만). 맨 위에서 몇 정거장 전에 알릴지도 고름
 async function choose(){const lg=GLAST.lg,f=lg.find(x=>x.t=='ride'),out=$('rres');
  permAsk();
  const box=document.createElement('div');box.className='gpick';
  const old=out.querySelector('.gpick');if(old)old.remove();(out.querySelector('.rgo')||out.firstChild).after(box);
  let rows=[];box.onclick=e=>{const b=e.target.closest('button[data-i]');if(!b)return;const r=rows[+b.dataset.i];box.remove();start(r||null)};
  if(!rtOk(f.k)){box.innerHTML=ALK.html()+`<button type="button" class="gi go" data-i="-1"><b>🧭 시간표로 안내 시작</b></button>`+permNote();return}
  box.innerHTML=ALK.html()+`<h4>어느 열차를 타요?</h4><p>${esc(f.st[0])}역 ${esc(L[f.k].n)} ${esc(f.st[1])} 방면 · 실시간 도착정보를 불러오는 중…</p>`;
  const t0=Date.now();rtGet(f.st[0],1);
  for(let i=0;i<20;i++){const c=RTC[f.st[0]];if(c&&c.d&&c.d.rcv>=t0-500)break;await new Promise(r=>setTimeout(r,250))}
  const d=RTC[f.st[0]]&&RTC[f.st[0]].d,el=d?(Date.now()-d.rcv)/1000:0;
  rows=(d&&d.ok?d.rows:[]).filter(x=>RTID[x.subwayId]==f.k&&x.arvlCd!='2').filter(x=>{const b=String(x.trainLineNm||'').split(/\s+-\s+/)[1]||'';return rtPN(b.replace(/방면$/,''))==f.st[1]})
   .map(x=>({no:x.btrainNo,dest:rtPN(x.bstatnNm||''),sec:rtSec(x,(+x._age||0)+el),x})).filter(x=>x.no).sort((a,b)=>a.sec-b.sec).slice(0,4);
  const ft=s=>s<=30?'곧 도착':s<90?'1분 뒤':Math.round(s/60)+'분 뒤';
  if(!box.isConnected)return;
  box.innerHTML=ALK.html()+`<h4>어느 열차를 타요?</h4>`+(rows.length?rows.map((r,i)=>`<button type="button" class="gi" data-i="${i}"><b>${esc(r.dest)}행 · ${esc(r.no)}열차</b><em>${ft(r.sec)}</em></button>`).join('')+`<p>탄 열차를 누르면 그 열차를 따라가며 알려 드려요.</p>`
   :`<p>지금 ${esc(f.st[0])}역 실시간 도착정보가 없어요.</p>`)+permNote()+`<button type="button" class="gs" data-i="-1">열차 안 고르고 시간표로 안내</button>`}
 // 길찾기에서 고른 열차로 시작
 function start(r){const lg=GLAST.lg;return begin({legs:legsFor(lg),train:r?r.no:null,dest:r?r.dest:'',tt:ttOf(lg,r?r.sec:0),a:RS.a,b:RS.b})}
 // 안내 시작 (길찾기·지도에서 누른 실시간 열차 하차 알림이 같이 씀). legs [{k,line,sid,st,rt,walk}], src: 'route' | 'map'
 async function begin(o){const legs=o.legs||[];if(!legs.length)return null;if(GD)stop(true);
  const id=Math.random().toString(36).slice(2,10)+Date.now().toString(36);
  if(PERM){try{await Promise.race([PERM,new Promise(r=>setTimeout(r,20000))])}catch(e){}PERM=null}
  let sub=null;try{if(window.Notification&&Notification.permission=='granted'&&window.RPUSH){const s=await RPUSH.subOf(await RPUSH.reg());sub=s?s.toJSON():null}}catch(e){}
  const body={id,sub,legs:legs.map(({line,sid,st,rt,walk})=>({line,sid,st,rt,walk})),train:o.train||null,dest:o.dest||'',tt:o.tt||[],K:ALK.get()};
  let j=null;try{j=await(await fetch('api/guide',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).json()}catch(e){}
  if(!j||!j.ok){toast(o.src=='map'?'하차 알림을 켜지 못했어요. 잠시 뒤 다시 해 주세요':'길 안내를 시작하지 못했어요. 잠시 뒤 다시 해 주세요',3500);return null}
  GD={id,a:o.a,b:o.b,legs:legs.map(l=>({k:l.k,st:l.st})),push:!!j.push,lt:Math.max(0,...(j.log||[]).map(e=>+e.t||0)),src:o.src||'route',train:o.train||null,stp:{}};sv('guide',GD);GST=j;
  try{navigator.vibrate&&navigator.vibrate(60)}catch(e){}
  const tail=j.push?`${ALK.say(ALK.get())} 알려요. 창을 닫아도 와요`:'알림을 허용하면 창을 닫아도 알려 드려요 (지금은 이 화면을 켜 두세요)';
  toast((o.msg||'🧭 길 안내를 시작했어요')+' · '+tail,4800);
  paint();poll();if(pv=='route')rcalc();return j}
 window.GUIDE={begin,stop:q=>stop(q),state:()=>({GD,GST}),permAsk,line:()=>GD&&GST&&!GST.done&&GST.train?((GD.legs[Math.min(GST.li,GD.legs.length-1)]||{}).k||null):null};
 function stop(quiet){if(!GD)return;fetch('api/guide',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:GD.id,cancel:1}),keepalive:true}).catch(()=>{});
  GD=null;GST=null;sv('guide',null);clearTimeout(gT);paint();if(!quiet)toast('길 안내를 끝냈어요')}
 async function poll(){clearTimeout(gT);if(!GD)return;try{const j=await(await fetch('api/guide?id='+encodeURIComponent(GD.id),{cache:'no-store'})).json();
   if(j&&j.ok){GST=j;fresh(j.log);stamp()}else if(j&&j.reason=='none'){GST=GST&&GST.done?GST:null;if(!GST){GD=null;sv('guide',null)}}}catch(e){}
  paint();if(GD)gT=setTimeout(poll,document.visibilityState=='hidden'?30000:4000)}
 // 지나간 역은 🥈 은색, 내린 역은 🥇 금색 도장 (열차 판 하차 알림과 같게). 처음 탄 역은 빼고
 function stamp(){if(!GD||!GST||typeof stampUp!='function')return;const s=GST,T=[],put=(n,kd)=>{const key=kd+n;if(GD.stp[key])return;GD.stp[key]=1;const g=stampUp(n,kd);if(g)T.push(...g)};
  GD.stp=GD.stp||{};const upto=s.done?GD.legs.length:s.li;
  for(let li=0;li<GD.legs.length;li++){const st=GD.legs[li].st||[],last=li==GD.legs.length-1;let reach=-1;
   if(li<upto)reach=st.length-1;else if(li==s.li&&s.at&&s.at.i>=0)reach=s.at.s=='1'||s.at.s=='2'?s.at.i:s.at.i-1;
   for(let i=li?0:1;i<=reach;i++){if(last&&i==st.length-1)continue;put(st[i],'s')}}
  if(s.done)put(GD.b,'g');
  sv('guide',GD);
  if(T.length){try{typeof chime=='function'&&chime()}catch(e){}toast('칭호 획득! '+T.map(k=>typeof tname=='function'?tname(k,ttl(k)):L[k].n).join(' · '),3600)}}
 // 서버가 새로 보낸 알림이 있으면 (화면을 보고 있을 때) 진동 + 안내 문구. 알림 자체는 서버가 휴대폰으로 보냄
 function fresh(log){if(!GD||!Array.isArray(log))return;const nw=log.filter(e=>+e.t>(GD.lt||0));if(!nw.length)return;GD.lt=Math.max(...nw.map(e=>+e.t));sv('guide',GD);
  if(document.visibilityState!='visible')return;const e=nw[nw.length-1];
  try{if(e.vib&&navigator.vibrate)navigator.vibrate(e.vib)}catch(x){}toast(`🔔 ${e.title}${e.body?' · '+e.body:''}`,5000)}
 // 몇 정거장 전을 바꾸면 하고 있는 안내에도 바로
 window.addEventListener('alk',ev=>{if(!GD||!GST||GST.done)return;
  fetch('api/guide',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:GD.id,set:1,K:ev.detail})}).then(r=>r.json()).then(j=>{if(j&&j.ok){GST=j;paint()}}).catch(()=>{})});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState=='visible'&&GD)poll()});
 // 아래쪽 안내 바
 const bar=document.createElement('div');bar.id='gbar';bar.hidden=true;document.body.appendChild(bar);
 bar.onclick=e=>{if(e.target.closest('.gx'))return stop();if(GD){if(GD.src=='map'&&window.RTSHEET&&RTSHEET(GD))return;RS.a=GD.a;RS.b=GD.b;ropen()}};
 new MutationObserver(()=>paint()).observe(panel,{attributes:true,attributeFilter:['class']});
 const SW={0:'진입',1:'도착',2:'출발',3:'전역 출발'};
 function paint(){if(!GD||!GST){bar.hidden=true;return}bar.hidden=panel.classList.contains('open');const s=GST,lg=GD.legs[Math.min(s.li,GD.legs.length-1)]||{},k=lg.k;
  let t='',sm='',PG='';
  if(s.done){t=`<b>${esc(GD.b)} 도착</b>`;sm='길 안내를 마쳤어요';setTimeout(()=>{if(GST&&GST.done){GD=null;GST=null;sv('guide',null);paint()}},30000)}
  else{const n=s.n||((lg.st||[]).length),left=s.at&&s.at.i>=0?n-1-s.at.i:null,end=s.li<s.legs-1?'환승':'하차';
   if(s.mode=='tt')t=`<b>${esc(s.from)} → ${esc(s.to)}</b>`,sm=`시간표 기준 · ${left>0?`${esc(s.to)}까지 ${left}역 · `:''}${esc(s.to)} ${end}`;
   else if(!s.train)t=`<b>${esc(s.from)}에서 갈아탈 열차 찾는 중</b>`,sm=`${esc(s.line)} ${esc((lg.st||[])[1]||'')} 방면`;
   else if(!s.at||s.at.i<0)t=`<b>${esc(s.train)}열차 기다리는 중</b>`,sm=`${esc(s.dest?s.dest+'행 · ':'')}${s.at?'지금 '+esc(s.at.name)+' '+(SW[s.at.s]||''):esc(s.from)+'역에서 타요'}`;
   else t=`<b>지금 ${esc(s.at.name)} ${SW[s.at.s]||''}</b>`,sm=left>0?`${esc(s.to)}까지 ${left}역 · ${end} · ${esc(s.train)}열차`:`${esc(s.to)} 곧 도착 · ${end==='환승'?'갈아탈 준비하세요':'내릴 준비하세요'}`;
   if(s.at&&s.at.i>=0&&n>1)PG=`<span class="gp">${Array.from({length:n-1},(_,i)=>`<i class="${i<s.at.i||(i==s.at.i&&s.at.s=='2')?'on':''}"></i>`).join('')}</span>`}
  bar.style.setProperty('--c',lc(k));
  const h=`<span class="gl" style="background:${lc(k)}">${esc(lab(k))}</span><div class="gt">${t}<small>${sm}</small>${PG}</div><button type="button" class="gx">끝내기</button>`;if(bar._h!==h){bar._h=h;bar.innerHTML=h}
  // 지도에서 탄 열차 표시
  for(const [key,d] of rtpEl)d.classList.toggle('me',!!s.train&&key.split('|')[1]==s.train)}
 if(GD)poll();
})();
// ===== 하차 알림을 실제 열차로 =====
// 지도의 계산 열차(시뮬레이션)는 시간표를 본뜬 거라 진짜 열차와 시각이 어긋남. 그래서 하차 알림은 진짜 열차를 따라가게:
// ① 지도에서 빨간 점 달린 실시간 열차를 누르면: 이 열차 정보 + '어디서 내리세요?' → 고르면 서버가 그 열차를 열차 번호로 따라가며
//    고른 정거장 전 · 다음 역 · 도착 알림 (길 안내와 같은 방식, 창을 닫아도 옴)
// ② 계산 열차 판에서 하차 알림을 켜도, 실시간이 되는 노선이면 근처를 같은 방향으로 달리는 진짜 열차를 찾아 그 열차로 바꿔서 알려 줌
(()=>{
 const css=document.createElement('style');css.textContent=`
.rtsum{margin:10px 12px 0;padding:10px 12px;border-radius:12px;background:var(--fill);font-size:14px;line-height:1.45}
.rtsum b{font-weight:800}.rtsum small{display:block;margin-top:2px;color:var(--ink2);font-size:12px}
.sact.one{grid-template-columns:1fr!important}
.rtsum .lv{display:inline-block;position:relative;width:7px;height:7px;margin-right:6px;border-radius:50%;background:var(--sig);vertical-align:1px}
.rtsum .lv::after{content:"";position:absolute;inset:0;border-radius:50%;background:var(--sig);animation:u2live 1.9s cubic-bezier(.2,.6,.35,1) infinite}
@media (prefers-reduced-motion:reduce){.rtsum .lv::after{animation:none}}`;document.head.appendChild(css);
 const SWN={0:'진입',1:'도착',2:'출발',3:'전역 출발'};
 const sidOf=k=>Object.keys(RTID).filter(id=>RTID[id]==k);
 const canRT=k=>RTON&&!!L[k]&&!L[k].boat&&sidOf(k).length>0&&LREG(k)=='수도권';
 const ep=m=>Date.now()+(m-nowM())*60000;
 const fmt=s=>s<45?'곧':s<90?'1분':Math.round(s/60)+'분';
 let S=null; // 열어 둔 실시간 열차: {k, no, x, t(보고 시각 ms), f(마지막으로 물어본 때)}
 // 이 노선 실시간 위치 (서버가 15초씩 저장해 둔 걸 같이 씀)
 async function pos(k){try{const j=await(await fetch('api/positions?line='+encodeURIComponent(L[k].n),{cache:'no-store'})).json();if(j&&j.ok){j.rcv=Date.now();return j}}catch(e){}return null}
 // 지금 역부터 이 열차가 가는 역들. prev: 지나온 역
 function ahead(k,x){const s=rtPN(x.statnNm);if(!ADJ[k]||!ADJ[k][s]||!P[s])return null;const f=rtsFwd(k,x,s,60);if(f.length<2)return null;const b=rtsBack(k,x,s,f[1],1);return {s,prev:b[0]||null,f}}
 // 역마다 닿기까지 남은 초 (역 사이 운행 시간 + 정차 25초, 보고 뒤 흐른 시간만큼 뺌)
 // ap: 지금 역(f[0])에 닿기까지(진입이면 12초, 전역 출발이면 한 구간), c: 지금 역을 떠나기까지
 function etas(k,x,A,t){const st=String(x.trainSttus),age=Math.max(0,(Date.now()-t)/1000),f=A.f,ap=st=='0'?12:st=='3'?segT(k,A.prev||f[0],f[0]):0,o=[Math.max(0,ap-age)];
  let a=st=='2'?0:ap+RDW;for(let i=1;i<f.length;i++){a+=segT(k,f[i-1],f[i]);o.push(Math.max(0,a-age));a+=RDW}
  return o}
 // 하차 알림 시작: 서버가 이 열차를 열차 번호로 따라감 (길 안내와 같은 엔진)
 async function ride(k,x,A,ti,msg){const st=String(x.trainSttus),near=st=='0'||st=='3';
  const seq=[...(near&&A.prev?[A.prev]:[]),...A.f.slice(0,ti+1)];if(seq.length<2)return null;
  const E=etas(k,x,A,S&&S.no==x.trainNo?S.t:Date.now()),off=near&&A.prev?1:0,now=Date.now();
  const at=i=>now+(i-off<0?0:E[i-off]||0)*1000,dp=seq.slice(0,-1).map((_,i)=>Math.round(at(i)+(i>=off?RDW*1000:0))),a=Math.round(at(seq.length-1));
  return GUIDE.begin({legs:[{k,line:L[k].n,sid:sidOf(k),st:seq,rt:true,walk:false}],train:String(x.trainNo),dest:rtPN(x.statnTnm),tt:[{dp,w:dp[dp.length-1],a}],
   a:A.s,b:seq[seq.length-1],src:'map',msg:msg||`🔔 ${seq[seq.length-1]} 하차 알림을 켰어요`})}
 const guided=()=>{const g=window.GUIDE&&GUIDE.state();return g&&g.GD&&g.GD.src=='map'&&g.GST&&!g.GST.done?g:null};
 // ① 실시간 열차 판
 function sheet(){if(pv!='rtrain'||!S||!panel.classList.contains('open'))return;if(typeof panelHold=='function'&&panelHold())return;
  const k=S.k,l=L[k],x=S.x,st=String(x.trainSttus),age=Math.round((Date.now()-S.t)/1000),A=ahead(k,x),g=guided(),mine=g&&String(g.GD.train)==String(S.no);
  const dn=rtPN(x.statnTnm);
  let h=`<div class="ph" data-rts="1"><div><b>${esc(dn?(/순환$|행$/.test(dn)?dn:dn+'행'):l.n)}</b><span class="badge" style="background:${l.bg||l.c};color:${l.f||'#fff'}">${l.s2||k}</span></div><button id="cl" aria-label="닫기">×</button></div>`;
  h+=`<div class="rtsum"><i class="lv"></i><b>${esc(S.no)}열차</b> · 지금 ${esc(rtPN(x.statnNm))} ${SWN[st]||''}<small>서울시 실시간 열차 위치 · ${age<8?'방금':age<120?age+'초 전':Math.round(age/60)+'분 전'} 정보</small></div>`;
  if(mine){const G=g.GST,n=G.n||0,left=G.at&&G.at.i>=0?n-1-G.at.i:null;
   h+=`<div class="sact"><button type="button" data-rtmap="1">📍 지도에서 보기</button><button type="button" data-rtoff="1" aria-pressed="true">🔕 하차 알림 끄기</button></div>`;
   h+=`<div class="rcard">🔔 <b>${esc(g.GD.b)}</b>에서 내려요${left>0?` · ${left}정거장`:left===0?' · 곧 도착':''}<br><span>이 열차의 실제 위치를 따라가며 ${ALK.say(ALK.get())} 진동과 함께 알려 드려요. 화면을 끄거나 창을 닫아도 와요.</span></div>`+ALK.html()}
  else if(A){const E=etas(k,x,A,S.t),from=st=='0'||st=='3'?0:1;
   h+=`<div class="sact one"><button type="button" data-rtmap="1">📍 지도에서 이 열차 보기</button></div><div class="pkh">🔔 어디서 내리세요?<span>내릴 역을 누르면 이 열차를 열차 번호로 따라가면서 알려 드려요.</span></div>`+ALK.html();
   h+=`<div class="tr"><div class="arrs">`;for(let i=from;i<A.f.length&&i<from+30;i++)h+=`<button type="button" class="arr" data-rto="${i}"><div class="a1"><b>${esc(A.f[i])}</b><span class="eta${E[i]<=60?' soon':''}">${E[i]<45?'곧 도착':'약 '+fmt(E[i])+' 뒤'}</span></div></button>`;h+=`</div></div>`}
  else h+=`<p class="note" style="padding-top:14px">이 열차가 가는 역을 알 수 없어요.</p>`;
  h+=`<p class="note">※ 지도의 계산 열차가 아니라 이 열차(${esc(S.no)}열차)의 실제 위치로 알려요. 시간은 역 사이 평균 운행 시간으로 어림한 값이에요.</p>`;
  if(panel._rh===h&&panel.querySelector('[data-rts]'))return;panel._rh=h;panel.innerHTML=h;$('cl').onclick=closeP}
 // 열차를 지도에서 찾아 가운데로
 function center(){if(!S)return;const T=RTS.get([S.k,S.no,S.x.updnLine].join('|')),p=P[rtPN(S.x.statnNm)];if(T&&T.X!=null)focusAt(T.X,T.Y,Math.max(curSc(),1.6));else if(p)focusAt(p[0],p[1],Math.max(curSc(),2.2))}
 function openSheet(k,x,t){S={k,no:String(x.trainNo),x,t:t||Date.now()-(+x._age||0)*1000,f:0};pv='rtrain';cur=null;hcur=null;tsel=null;clearRoute();panel._rh='';panel.classList.add('open');sheet();center();refresh()}
 // 안내 바를 누르면 그 열차 판으로
 window.RTSHEET=GD=>{const k=GD.legs&&GD.legs[0]&&GD.legs[0].k;if(!k||!GD.train)return false;const T=[...RTS.values()].find(T=>T.k==k&&String(T.x.trainNo)==String(GD.train));
  openSheet(k,T?T.x:{trainNo:GD.train,statnNm:GD.a,statnTnm:'',trainSttus:'',updnLine:''},T?(RTPD[k]&&RTPD[k].d?RTPD[k].d.rcv:Date.now())-(+T.x._age||0)*1000:Date.now());return true};
 // 열어 둔 동안 15초마다 이 열차 위치를 새로
 async function refresh(){if(pv!='rtrain'||!S||S.busy)return;S.busy=true;const k=S.k,no=S.no,j=await pos(k);if(S&&S.no==no){S.busy=false;S.f=Date.now();
  const x=j&&(j.rows||[]).find(r=>RTID[r.subwayId]==k&&String(r.trainNo)==no);if(x){S.x=x;S.t=j.rcv-(+x._age||0)*1000}sheet()}}
 setInterval(()=>{if(pv!='rtrain'||!S)return;const T=RTS.get([S.k,S.no,S.x.updnLine].join('|'));if(T&&T.x&&T.x.recptnDt!==S.x.recptnDt){S.x=T.x;S.t=(RTPD[S.k]&&RTPD[S.k].d?RTPD[S.k].d.rcv:Date.now())-(+T.x._age||0)*1000}
  if(Date.now()-S.f>15000)refresh();sheet()},1000);
 panel.addEventListener('click',async e=>{const b=e.target.closest('[data-rto],[data-rtoff],[data-rtmap]');if(!b||pv!='rtrain'||!S)return;
  if(b.dataset.rtmap!=null)return center();
  if(b.dataset.rtoff!=null){GUIDE.stop();panel._rh='';sheet();return}
  const A=ahead(S.k,S.x);if(!A)return;GUIDE.permAsk();b.disabled=true;await ride(S.k,S.x,A,+b.dataset.rto);panel._rh='';sheet()});
 // 실시간 열차를 누르면 (예전에는 안내 문구 + 역 정보) → 이 열차 판
 const old=window.rtTap;window.rtTap=function(el){const x=el&&el._x,k=el&&el._k;if(!x||!x.trainNo||!canRT(k))return old&&old.apply(this,arguments);
  openSheet(k,x,(RTPD[k]&&RTPD[k].d?RTPD[k].d.rcv:Date.now())-(+x._age||0)*1000)};
 // ② 계산 열차 판에서 하차 알림을 켜면: 같은 방향으로 근처를 달리는 진짜 열차를 찾아 그 열차로 바꿈
 async function handover(){const R=RIDE;if(!R)return;const r=RUNS[R.ri],k=r.k;if(!canRT(k))return;
  const {e,q}=rpos(r,R.j),seg=q+1<r.cum.length?r.cum[q+1]-r.cum[q]:1,me=q+Math.max(0,Math.min(.95,(e-r.cum[q])/(seg||1)));
  const j=await pos(k);if(RIDE!==R)return;let best=null;
  for(const x of (j&&j.rows)||[]){if(RTID[x.subwayId]!=k||!x.trainNo)continue;const s=rtPN(x.statnNm),f=ADJ[k]&&ADJ[k][s]?rtsFwd(k,x,s,2):[];if(f.length<2)continue;
   let i=-1,bd=1e9;r.path.forEach((v,ix)=>{if(v==s&&ix+1<r.path.length&&r.path[ix+1]==f[1]&&Math.abs(ix-me)<bd){bd=Math.abs(ix-me);i=ix}});if(i<0||i>=R.to)continue;
   const p=i+({0:-.3,1:0,2:.2,3:-.6}[x.trainSttus]||0),d=Math.abs(p-me);if(d<=2.5&&(!best||d<best.d))best={x,i,d}}
  if(!best){toast('이 열차의 실제 위치를 못 찾아서 시간표 기준으로 알려 드려요',3600);return}
  const x=best.x,A=ahead(k,x);if(!A)return;const ti=A.f.indexOf(r.path[R.to]);if(ti<1&&!(ti==0&&(x.trainSttus=='0'||x.trainSttus=='3')))return;
  // 계산 열차 하차 알림은 끄고(서버에 맡긴 시간표 알림도 취소) 진짜 열차로
  if(typeof rideStop=='function')rideStop();if(FOL&&typeof stopFollow=='function')stopFollow();
  const t=j.rcv-(+x._age||0)*1000;S={k,no:String(x.trainNo),x,t,f:Date.now()};
  const ok=await ride(k,x,A,ti,`🔴 실제 열차(${x.trainNo}열차)를 찾았어요 · ${r.path[R.to]}까지 이 열차 위치로`);
  openSheet(k,x,t);if(!ok)toast('실제 열차로 바꾸지 못했어요. 지도에서 빨간 점 달린 열차를 눌러 다시 해 주세요',4200)}
 const rs=window.rideStart;if(typeof rs=='function')window.rideStart=function(){const b=RIDE;const v=rs.apply(this,arguments);if(RIDE&&RIDE!==b)handover();return v};
 // 계산 열차 판의 고르기 안내에도: 실시간 노선이면 진짜 열차로 알린다고
 const tr=window.trender;if(typeof tr=='function')window.trender=function(){const v=tr.apply(this,arguments);try{
  const ph=panel.querySelector('.pkh span');if(ph&&tsel&&canRT(RUNS[tsel.ri].k)&&!ph.dataset.rt){ph.dataset.rt=1;ph.textContent='내릴 역을 누르면 근처를 달리는 실제 열차를 찾아서 그 열차 위치로 알려 드려요.'}}catch(e){}return v};
})();
