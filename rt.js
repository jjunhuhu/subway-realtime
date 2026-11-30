// 지하철 페이지 실시간 기능. server.js가 index.html과 함께 내려줘요.
// 실시간 관련 수정은 이 파일만 바꾸면 돼요 (index.html은 그대로).
(()=>{const s=document.createElement('style');s.textContent=".rtp{display:inline-block;font-size:10.5px;font-weight:800;padding:1px 6px;border-radius:8px;background:rgba(255,255,255,.94);color:#e53935;margin-left:4px;vertical-align:1px;animation:rtpl 2s ease-in-out infinite}.rtq{background:#e53935;color:#fff;margin:0 2px}@keyframes rtpl{50%{opacity:.55}}@media (prefers-reduced-motion:reduce){.rtp{animation:none}}\n#rtleg{position:absolute;right:10px;top:10px;z-index:3;background:var(--card);color:#e53935;border:1px solid var(--bd);border-radius:12px;padding:5px 10px;font-size:12px;font-weight:800;box-shadow:0 4px 14px rgba(0,0,0,.15);max-width:calc(100% - 20px)}\n.rtt{transition:transform 1.8s ease}.rtt .rtr{fill:none;stroke:#e53935;stroke-width:1.8;animation:rtpl 2s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.rtt{transition:none}.rtt .rtr{animation:none}}";document.head.appendChild(s)})();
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
 if(!c.busy&&Date.now()-c.f>(ttl||20000)&&document.visibilityState!='hidden'){c.busy=true;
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
// ===== 실시간 열차 위치: 노선 칩으로 한 노선만 보면서 확대해 있을 때, 30초마다 그 노선 열차를 진짜 위치로 그림 =====
const RTP={k:0,f:0,busy:false,d:null},rtpEl=new Map();
const rtpCov=k=>!!k&&Object.values(RTID).includes(+k)&&!L[k].boat&&LREG(k)=='수도권';
function rtpWant(){return RTON&&!hmode&&rtpCov(flt)&&tOn&&svg.classList.contains('z')&&document.visibilityState!='hidden'}
setInterval(()=>{if(!rtpWant())return;const k=flt;if(RTP.k!=k){RTP.k=k;RTP.d=null;RTP.f=0}
 if(RTP.busy||Date.now()-RTP.f<30000)return;RTP.busy=true;
 fetch('api/positions?line='+encodeURIComponent(L[k].n),{cache:'no-store'}).then(r=>r.json()).then(j=>{j.rcv=Date.now();if(RTP.k==k)RTP.d=j}).catch(()=>{}).finally(()=>{RTP.busy=false;RTP.f=Date.now();window.TQ&&TQ()})},1000);
function rtpOn(k){return !!k&&RTON&&!hmode&&RTP.k==k&&!!RTP.d&&RTP.d.ok&&Date.now()-RTP.d.rcv<90000}
// 열차가 지금 있는 역과 상태(진입·도착·출발·전역 출발)로 지도 위 자리를 정함
function rtpPlace(k,x){const s=rtPN(x.statnNm),g=ADJ[k];if(!P[s]||!g||!g[s])return null;
 const nb=[...g[s]],up=String(x.updnLine||''),a=L[k].a,i=L[k].loop?a.indexOf(s):-1;let nx=null,pv=null;
 if(i>=0){const N=a.length,dr=/내선|^0$/.test(up)?1:-1;nx=a[(i+dr+N)%N];pv=a[(i-dr+N)%N]}
 else{const d=rtPN(x.statnTnm),p=d&&d!=s&&g[d]?bfs(k,s,d):null;if(p&&p.length>1){nx=p[1];pv=nb.find(v=>v!=nx&&!p.includes(v))||null}}
 const lp=(u,v,f)=>[P[u][0]+(P[v][0]-P[u][0])*f,P[u][1]+(P[v][1]-P[u][1])*f,P[v][0]-P[u][0],P[v][1]-P[u][1]],st=String(x.trainSttus);let q;
 if(st=='0'&&pv)q=lp(pv,s,.8);else if(st=='2'&&nx)q=lp(s,nx,.2);else if(st=='3'&&pv)q=lp(pv,s,.4);
 else{const h=nx?lp(s,nx,0):pv?lp(pv,s,1):[0,0,1,0];q=[P[s][0],P[s][1],h[2],h[3]]}
 return {x:q[0],y:q[1],dx:q[2],dy:q[3],s}}
function rtpDraw(k,x0,y0,x1,y1){const seen=new Set(),l=L[k];
 (RTP.d.rows||[]).forEach(x=>{if(RTID[x.subwayId]!=k||(+x._age||0)>=590)return;const p=rtpPlace(k,x);if(!p)return;const key=x.trainNo+'|'+x.updnLine;if(seen.has(key))return;seen.add(key);
  const L2=Math.hypot(p.dx,p.dy)||1,X=p.x-p.dy/L2*2.6,Y=p.y+p.dx/L2*2.6;let el=rtpEl.get(key);
  if(X<x0||X>x1||Y<y0||Y>y1){if(el)el.style.display='none';return}
  if(!el){el=mk('g',{class:'trn rtt'},trg);el.style.transition='none';const g=mk('g',{class:'tn'},el);mk('circle',{class:'rtr',r:9.5},g);mk('circle',{r:9,fill:'transparent'},g);const rt=el._r=mk('g',{},g);
   mk('rect',{class:'td',x:-6.5,y:-3.6,width:13,height:7.2,rx:3.6,fill:l.c,stroke:'#16191d','stroke-width':1.3},rt);mk('circle',{cx:3.8,cy:0,r:1.5,fill:'#fff'},rt);
   if(x.directAt=='1'||x.directAt=='7'){el.classList.add('ex');mk('text',{class:'exl',y:2.2},g).textContent='급'}rtpEl.set(key,el);requestAnimationFrame(()=>requestAnimationFrame(()=>{el.style.transition=''}))}
  el._x=x;el._s=p.s;el.style.display='';el.style.transform=`translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`;el._r.setAttribute('transform',`rotate(${(Math.atan2(p.dy,p.dx)*57.2958).toFixed(0)})`)});
 for(const [key,el] of rtpEl)if(!seen.has(key)){el.remove();rtpEl.delete(key)}}
function rtpClear(){if(!rtpEl.size)return;for(const el of rtpEl.values())el.remove();rtpEl.clear()}
function rtpLeg(){const e=$('rtleg');if(!e)return;const on=rtpOn(flt)&&tOn&&svg.classList.contains('z');e.hidden=!on;if(!on)return;
 const rs=(RTP.d.rows||[]).filter(x=>RTID[x.subwayId]==flt&&(+x._age||0)<590),n=new Set(rs.map(x=>x.trainNo)).size,a=Math.round((Date.now()-RTP.d.rcv)/1000+(rs.length?Math.min(...rs.map(x=>+x._age||0)):0));
 e.textContent=n?`● ${L[flt].n} 실시간 위치 · 열차 ${n}대 · ${a}초 전`:`● ${L[flt].n} 실시간: 지금 다니는 열차가 없어요`}
function rtTap(el){const x=el._x||{},st={0:'진입',1:'도착',2:'출발',3:'전역 출발'}[x.trainSttus]||'';toast(`${L[flt]?L[flt].n:''} ${rtPN(x.statnTnm)}행 · ${x.trainNo}열차 · 지금 ${rtPN(x.statnNm)} ${st}`,3500);if(el._s)open(el._s)}
