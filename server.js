// 서울 지하철 실시간 도착정보 중계 서버
// Node.js 18 이상이면 따로 설치할 패키지 없이 `node server.js`로 바로 돌아가요.
//
//  GET  /                    → index.html (지하철 페이지. page-patch.json이 있으면 바뀐 부분을 덧입혀서)
//  GET  /rt.js                → 실시간 기능 코드 (페이지가 불러 씀)
//  GET  /manifest.webmanifest, /icon-*.png, /sw.js → 홈 화면에 추가했을 때 앱처럼 열리게
//  GET  /api/arrivals?st=강남  → 서울시 실시간 도착정보를 받아 그대로 넘겨줌 (역마다 잠깐 저장해 두고 돌려씀)
//  GET  /api/arrivals?ping=1  → 서버가 켜져 있는지, 인증키가 들어 있는지, 오늘 키별로 몇 번 물어봤는지 (렌더에선 서버가 10분마다 스스로 불러서 안 잠들게 함)
//  GET  /api/positions?line=7호선 → 그 노선 열차들이 지금 어느 역에 있는지 (노선마다 잠깐 저장해 두고 돌려씀)
//  GET  /api/crowd?st=강남        → 그 역 근처의 실시간 혼잡 (서울시 실시간 도시데이터. 주요 장소 근처 역만, 장소마다 10분 저장)
//  GET  /api/crowd?list=1        → 실시간 혼잡이 되는 역 목록
//  GET  /api/push/key            → 휴대폰 알림(웹 푸시)을 받을 때 쓰는 이 서버의 공개 키
//  POST /api/ride                → 하차 알림: 정해진 시각에 휴대폰 알림을 보내 달라고 맡김 ({id, sub, ev:[{at,title,body}]}, 끌 때는 {id, cancel:1})
//  POST /api/guide               → 길 안내 시작 ({id, sub, legs, train, tt, K}) · 끝내기 ({id, cancel:1}) · 몇 정거장 전 바꾸기 ({id, set:1, K})
//  GET  /api/guide?id=...        → 길 안내: 지금 어디쯤인지 (탄 열차의 실시간 위치)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const pwa = require('./pwa'); // 홈 화면에 추가했을 때 앱처럼 열리게 (앱 정보·아이콘)
const push = require('./push'); // 휴대폰 알림(웹 푸시) 보내기
const makeGuide = require('./guide'); // 길 안내: 탄 열차를 열차 번호로 따라가며 알림

const ROOT = __dirname;
loadEnv(path.join(ROOT, '.env'));

const PORT = +process.env.PORT || 8080;
const KEY = (process.env.SEOUL_API_KEY || '').trim();
// 열차 위치용 키를 따로 넣으면 위치 조회는 그 키로 해서 하루 한도를 따로 써요 (없으면 위 키를 같이 써요)
const POS_KEY = (process.env.SEOUL_POS_KEY || '').trim() || KEY;
const API_BASE = (process.env.SEOUL_API_BASE || 'http://swopenapi.seoul.go.kr').replace(/\/$/, '');
const TTL = Math.max(5, +process.env.CACHE_SECONDS || 15) * 1000; // 같은 역·노선은 이 시간 동안 다시 묻지 않음
const POS_TTL = Math.max(3, +process.env.POS_SECONDS || 5) * 1000; // 열차 위치는 더 자주 (하차 알림이 늦지 않게. 위치 키는 조회 한도가 풀림)
// 어느 키로 먼저 물을지: 위치 키(SEOUL_POS_KEY)가 갤러리 등록으로 조회 한도가 풀려서 도착정보도 위치 키로 먼저 물어봄. KEY_FIRST=arr 로 두면 예전처럼 도착정보는 도착정보 키로 먼저
const KEY_FIRST = (process.env.KEY_FIRST || 'pos').trim();
// 서버가 스스로 멈추는 하루 호출 수 (기본은 없음). 서울시가 "오늘 한도 끝"(ERROR-337)이라고 알려 주면 그 키는 그날 쉬어요.
// 활용사례(갤러리)에 등록해서 한도가 풀린 키는 ERROR-337이 안 오니까 따로 바꿀 것 없이 계속 써요.
const LIMIT = +process.env.DAILY_LIMIT || Infinity;
const PAGE = path.join(ROOT, 'index.html');
const USAGE_FILE = path.join(ROOT, 'usage.json');

// 페이지 역 이름 → 서울시 API에 물어볼 역 이름 (실시간도착_역정보 엑셀 기준. 노선마다 이름이 다르면 여러 개)
const ALIAS = {
  "서울역": ["서울"],
  "이수": ["총신대입구(이수)"],
  "신정": ["신정(은행정)"],
  "오목교": ["오목교(목동운동장앞)"],
  "군자": ["군자(능동)"],
  "아차산": ["아차산(어린이대공원후문)"],
  "광나루": ["광나루(장신대)"],
  "천호": ["천호(풍납토성)"],
  "올림픽공원": ["올림픽공원(한국체대)", "올림픽공원"],
  "응암": ["응암순환(상선)"],
  "새절": ["새절(신사)"],
  "증산": ["증산(명지대앞)"],
  "월드컵경기장": ["월드컵경기장(성산)"],
  "대흥": ["대흥(서강대앞)"],
  "안암": ["안암(고대병원앞)"],
  "월곡": ["월곡(동덕여대)"],
  "상월곡": ["상월곡(한국과학기술연구원)"],
  "화랑대": ["화랑대(서울여대입구)"],
  "공릉": ["공릉(서울산업대입구)"],
  "어린이대공원": ["어린이대공원(세종대)"],
  "자양": ["뚝섬유원지"],
  "숭실대입구": ["숭실대입구(살피재)"],
  "상도": ["상도(중앙대앞)"],
  "장자못": ["장자호수공원"],
  "몽촌토성": ["몽촌토성(평화의문)"],
  "남한산성입구": ["남한산성입구(성남법원,검찰청)"],
  "양평(경의)": ["양평"],
  "4·19민주묘지": ["4.19 민주묘지"],
  "세종대왕릉": ["세종왕릉"],
  "굽은다리": ["굽은다리(강동구민회관앞)"],
  "쌍용": ["쌍용(나사렛대)"]
};
// 서울시 API가 아는 역 이름 목록 (없는 역은 묻지 않아서 하루 한도를 아껴요). 파일이 없으면 다 물어봐요.
const STATIONS = new Set(readJSON(path.join(ROOT, 'stations.json'), []));
// 서울시 API에서 받아 오는 두 가지: 역별 도착정보, 노선별 열차 위치
const SVC = {
  arr: { path: 'realtimeStationArrival', n: 40, list: 'realtimeArrivalList',
    keep: ['subwayId', 'updnLine', 'trainLineNm', 'bstatnNm', 'barvlDt', 'btrainNo', 'btrainSttus', 'arvlMsg2', 'arvlMsg3', 'arvlCd', 'lstcarAt', 'recptnDt', 'ordkey'] },
  pos: { path: 'realtimePosition', n: 200, list: 'realtimePositionList',
    keep: ['subwayId', 'statnNm', 'trainNo', 'updnLine', 'statnTnm', 'trainSttus', 'directAt', 'lstcarAt', 'recptnDt'] },
};
// 열차 위치를 물어볼 수 있는 노선 이름 (실시간도착_역정보 엑셀의 호선이름)
const LINES = new Set(['1호선', '2호선', '3호선', '4호선', '5호선', '6호선', '7호선', '8호선', '9호선', '경의중앙선', '공항철도', '경춘선', '수인분당선', '신분당선', '경강선', '우이신설선', '서해선', '신림선', 'GTX-A']);

// ---------- 하루 호출 수 (한국 시간 자정에 초기화) ----------
const kstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
// 키마다 따로 셈: 'arr'(도착정보 키), 'pos'(위치 키). off: 오늘 한도가 끝난 키
const bname = k => (k === KEY ? 'arr' : 'pos');
let usage = readJSON(USAGE_FILE, null);
if (!usage || typeof usage.n !== 'object') usage = { day: kstDay(), n: {}, off: {} };
function today() { const d = kstDay(); if (usage.day !== d) usage = { day: d, n: {}, off: {} }; if (!usage.off) usage.off = {}; }
function canUse(b) { today(); return !usage.off[b] && (usage.n[b] || 0) < LIMIT; }
function useOne(b) { usage.n[b] = (usage.n[b] || 0) + 1; writeLater(USAGE_FILE, () => usage); }

// ---------- 실시간 정보 받아 오기 ----------
const cache = new Map();   // '종류|이름' → { at, rows }
const pending = new Map(); // '종류|이름' → 진행 중인 요청

const recptnMs = s => { const t = Date.parse(String(s || '').trim().replace(' ', 'T').replace(/\.\d+$/, '') + '+09:00'); return isNaN(t) ? null : t; };

// 먼저 정해 둔 키(KEY_FIRST)로 묻고, 그 키가 오늘 한도에 걸렸으면 다른 키로 이어서 물어봄
// (두 키 모두 '실시간 지하철' 인증키라 도착정보·열차 위치 어느 쪽에도 쓸 수 있어요)
async function fetchApi(kind, name) {
  const order = [...new Set((kind === 'arr' && KEY_FIRST === 'arr' ? [KEY, POS_KEY] : [POS_KEY, KEY]).filter(Boolean))];
  const keys = order.filter(k => canUse(bname(k)));
  if (!keys.length) return { err: 'limit' };
  let last = { err: 'limit' };
  for (let i = 0; i < keys.length; i++) {
    const r = await fetchWith(kind, name, keys[i]);
    if (r.err === 'limit') { usage.off[bname(keys[i])] = 1; writeLater(USAGE_FILE, () => usage); last = r; continue; }
    if (r.err === 'key' && keys[i] !== order[0]) return { err: 'limit' }; // 대신 물어본 키로는 못 받으면 원래 이유(한도)로 알려 줌
    return r;
  }
  return last;
}

async function fetchWith(kind, name, key) {
  useOne(bname(key));
  const S = SVC[kind];
  const url = `${API_BASE}/api/subway/${encodeURIComponent(key)}/json/${S.path}/0/${S.n}/${encodeURIComponent(name)}`;
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    const j = await r.json();
    const em = j.errorMessage || j || {};
    const code = String(em.code || '');
    if (Array.isArray(j[S.list])) {
      const rows = j[S.list].map(x => {
        const o = {};
        S.keep.forEach(k => { if (x[k] != null) o[k] = String(x[k]); });
        o._t = recptnMs(x.recptnDt);
        return o;
      });
      return { at: Date.now(), rows };
    }
    if (code === 'INFO-200') return { at: Date.now(), rows: [] };                // 해당 데이터 없음
    if (code === 'INFO-100' || /인증키/.test(em.message || '')) return { err: 'key' }; // 인증키 문제
    if (code === 'ERROR-337') return { err: 'limit' };                             // 하루 한도 초과
    return { err: 'api', msg: String(em.message || code || r.status).slice(0, 120) };
  } catch (e) {
    return { err: 'net' };
  } finally {
    clearTimeout(tm);
  }
}

async function arrivals(st) {
  const names = (ALIAS[st] || [st]).filter(n => !STATIONS.size || STATIONS.has(n));
  if (!names.length) return { at: Date.now(), rows: [], none: true };
  const rs = await Promise.all(names.map(n => getOne('arr', n)));
  const ok = rs.filter(r => !r.err);
  if (!ok.length) return rs[0];
  const seen = new Set(), rows = [];
  ok.forEach(r => r.rows.forEach(x => {
    const k = [x.subwayId, x.btrainNo, x.updnLine, x.arvlCd].join('|');
    if (!seen.has(k)) { seen.add(k); rows.push(x); }
  }));
  return { at: Math.min(...ok.map(r => r.at)), rows, stale: ok.some(r => r.stale) };
}

async function getOne(kind, name) {
  const id = kind + '|' + name;
  const c = cache.get(id);
  if (c && Date.now() - c.at < (kind === 'pos' ? POS_TTL : TTL)) return c;
  if (!pending.has(id)) {
    pending.set(id, fetchApi(kind, name).then(res => {
      if (!res.err) cache.set(id, res);
      if (cache.size > 800) cache.delete(cache.keys().next().value);
      return res;
    }).finally(() => pending.delete(id)));
  }
  const res = await pending.get(id);
  if (res.err) {
    // 새로 못 받았으면 3분 안쪽의 예전 정보라도 돌려줌
    if (c && Date.now() - c.at < 180e3) return { ...c, stale: true };
    return res;
  }
  return res;
}

function outRows(rows) {
  const now = Date.now();
  return rows.map(({ _t, ...o }) => ({ ...o, _age: _t ? Math.max(0, Math.min(600, Math.round((now - _t) / 1000))) : 0 }));
}

// ---------- 실시간 혼잡: 서울시 실시간 도시데이터 ----------
// 서울 주요 121곳 중 지하철역이 있는 곳의 '실시간 인구 혼잡'과 '그 근처 역들의 최근 승하차 인원'(교통카드, 5분마다)을 받아 옴.
// 열린데이터광장 '일반 인증키'를 렌더 환경 변수 SEOUL_CITY_KEY에 넣으면 켜져요. 장소마다 10분 동안 저장해 두고 돌려써요.
// city-areas.json: 페이지 역 이름 → 물어볼 장소, 장소 → 그 장소에 묶인 역들 (승하차 인원은 이 역들 합계)
const CITY_KEY = (process.env.SEOUL_CITY_KEY || '').trim();
const CITY_BASE = (process.env.SEOUL_CITY_BASE || 'http://openapi.seoul.go.kr:8088').replace(/\/$/, '');
const CITY_TTL = Math.max(5, +process.env.CITY_MINUTES || 10) * 60e3;
const CITY_LIMIT = +process.env.CITY_LIMIT || 950; // 하루 호출 상한 (일반 인증키는 하루 1,000번 안팎)
const CITY = readJSON(path.join(ROOT, 'city-areas.json'), { st: {}, areas: {} });
const CITY_OWN = {}; // 장소 → 그 장소를 대표로 쓰는 역들
for (const [s, a] of Object.entries(CITY.st || {})) (CITY_OWN[a] = CITY_OWN[a] || []).push(s);
const cityCache = new Map(), cityPending = new Map();
const num = v => { const n = Number(String(v ?? '').replace(/,/g, '')); return v != null && v !== '' && Number.isFinite(n) ? n : null; };
const pair = (o, k) => { const lo = num(o[k + '_MIN']), hi = num(o[k + '_MAX']); return lo == null && hi == null ? null : [lo ?? hi, hi ?? lo]; };
const first = v => (Array.isArray(v) ? v[0] : v) || {};

async function cityFetch(area) {
  today();
  if (usage.off.city || (usage.n.city || 0) >= CITY_LIMIT) return { err: 'limit' };
  useOne('city');
  const url = `${CITY_BASE}/${encodeURIComponent(CITY_KEY)}/json/citydata/1/5/${encodeURIComponent(area)}`;
  const ctl = new AbortController();
  const tm = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    const j = await r.json();
    const c = j.CITYDATA;
    if (!c) {
      const R = j.RESULT || j;
      const code = String(R['RESULT.CODE'] || R.CODE || R.code || ''), msg = String(R['RESULT.MESSAGE'] || R.MESSAGE || R.message || '');
      if (code === 'INFO-100' || /인증키/.test(msg)) return { err: 'key' };
      if (/ERROR-33[67]|한도|초과/.test(code + msg)) { usage.off.city = 1; writeLater(USAGE_FILE, () => usage); return { err: 'limit' }; }
      return { err: 'api', msg: (code + ' ' + msg).trim().slice(0, 120) || String(r.status) };
    }
    const p = first(c.LIVE_PPLTN_STTS), s = first(c.LIVE_SUB_PPLTN);
    const sub = Object.keys(s).length ? {
      on30: pair(s, 'SUB_30WTHN_GTON_PPLTN'), off30: pair(s, 'SUB_30WTHN_GTOFF_PPLTN'),
      on10: pair(s, 'SUB_10WTHN_GTON_PPLTN'), off10: pair(s, 'SUB_10WTHN_GTOFF_PPLTN'),
      on5: pair(s, 'SUB_5WTHN_GTON_PPLTN'), off5: pair(s, 'SUB_5WTHN_GTOFF_PPLTN'),
      acOn: pair(s, 'SUB_ACML_GTON_PPLTN'), acOff: pair(s, 'SUB_ACML_GTOFF_PPLTN'),
      cnt: num(s.SUB_STN_CNT), t: String(s.SUB_STN_TIME || ''),
    } : null;
    return { at: Date.now(), lvl: String(p.AREA_CONGEST_LVL || ''), msg: String(p.AREA_CONGEST_MSG || '').slice(0, 200),
      ppl: pair(p, 'AREA_PPLTN'), ptime: String(p.PPLTN_TIME || ''), sub: sub && sub.on30 ? sub : null };
  } catch (e) {
    return { err: 'net' };
  } finally {
    clearTimeout(tm);
  }
}
async function cityGet(area) {
  const c = cityCache.get(area);
  if (c && Date.now() - c.at < CITY_TTL) return c;
  if (!cityPending.has(area)) cityPending.set(area, cityFetch(area).then(r => { if (!r.err) cityCache.set(area, r); return r; }).finally(() => cityPending.delete(area)));
  const r = await cityPending.get(area);
  if (r.err && c && Date.now() - c.at < 30 * 60e3) return { ...c, stale: true }; // 새로 못 받았으면 30분 안쪽 예전 값
  return r;
}

// ---------- 하차 알림: 정해진 시각에 휴대폰 알림 보내기 ----------
// 하차역을 정하면 페이지가 '알림 켰어요(바로) · 다음 역에서 내려요(내리기 전 역을 떠날 때) · 도착'을 언제 보낼지 알려 줌.
// 서버가 그 시각에 휴대폰으로 알림을 보내서, 화면이 꺼져 있거나 다른 앱을 보고 있어도 옴. 서버를 다시 켜면(새로 배포 등) 맡아 둔 알림은 사라짐
// 서명 키는 비밀값(VAPID_SECRET, 없으면 실시간 인증키)에서 늘 같은 값으로 만들어서 서버를 다시 켜도 그대로
const VAPID = push.vapid(process.env.VAPID_SECRET || KEY || POS_KEY || 'subway-realtime-local');
const PUSH = { ok: 0, fail: 0, last: '' };
const RIDES = new Map(); // id → { sub, timers }
// 알림 서비스 주소만 받음 (https, 이름 있는 주소. 이 서버나 내부 주소로는 안 보냄)
const pushHostOk = u => { try { const x = new URL(u); const h = x.hostname; return (x.protocol === 'https:' || (process.env.PUSH_TEST && x.protocol === 'http:')) && /\./.test(h) && !/^[\d.]+$|^\[|localhost|\.local$|\.internal$|onrender\.com$/i.test(h) || (process.env.PUSH_TEST && h === 'localhost'); } catch (e) { return false; } };
function rideClear(id) { const r = RIDES.get(id); if (r) { r.timers.forEach(clearTimeout); RIDES.delete(id); } }
async function pushOne(ride, e) {
  const body = JSON.stringify({ title: String(e.title || '').slice(0, 80), body: String(e.body || '').slice(0, 160), tag: e.tag === 'guide' ? 'guide' : 'ride', sticky: !!e.sticky,
    vib: Array.isArray(e.vib) ? e.vib.slice(0, 9).map(v => Math.max(0, Math.min(2000, +v || 0))) : undefined });
  try {
    const st = await push.send(ride.sub, body, VAPID, (process.env.RENDER_EXTERNAL_URL || 'https://subway-realtime.onrender.com').replace(/\/$/, ''));
    if (st >= 200 && st < 300) PUSH.ok++;
    else { PUSH.fail++; PUSH.last = String(st); if (st === 404 || st === 410) rideClear(ride.id); }
  } catch (x) { PUSH.fail++; PUSH.last = String(x && x.message || x).slice(0, 80); }
}
// 길 안내: 열차 위치·도착정보는 위에서 노선·역마다 잠깐 저장해 둔 걸 같이 씀
const REV = {}; for (const [pg, arr] of Object.entries(ALIAS)) for (const a of arr) REV[a] = pg; // 서울시 역 이름 → 페이지 역 이름
const GUIDE = makeGuide({ getPos: line => getOne('pos', line), getArr: st => arrivals(st).then(r => (r.err ? r : { rows: outRows(r.rows) })), pushTo: (G, e) => pushOne({ id: 'g:' + G.id, sub: G.sub }, e), REV });
function readBody(req, max) {
  return new Promise((ok, no) => { let n = 0; const a = [];
    req.on('data', c => { n += c.length; if (n > max) { no(new Error('big')); req.destroy(); } else a.push(c); });
    req.on('end', () => ok(Buffer.concat(a).toString('utf8'))); req.on('error', no); });
}

// ---------- 서버 ----------
const send = (res, code, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

http.createServer(async (req, res) => {
  try {
    const u = new URL(String(req.url || '/').replace(/^\/{2,}/, '/'), 'http://x'); // 주소 앞 '//'(빗금 두 개)도 첫 화면으로
    const p = u.pathname;

    if ((req.method === 'GET' || req.method === 'HEAD') && (p === '/' || p === '/index.html')) {
      return fs.readFile(PAGE, (e, buf) => e ? send(res, 500, 'index.html을 찾을 수 없어요', 'text/plain; charset=utf-8') : send(res, 200, patchPage(buf), 'text/html; charset=utf-8'));
    }

    // 실시간 기능 파일 (이것만 바꾸면 실시간 관련 수정이 반영돼요)
    if (req.method === 'GET' && p === '/rt.js') {
      return fs.readFile(path.join(ROOT, 'rt.js'), (e, buf) => e ? send(res, 404, '', 'text/javascript; charset=utf-8') : send(res, 200, buf, 'text/javascript; charset=utf-8'));
    }

    if (req.method === 'GET' && p === '/api/arrivals') {
      if (u.searchParams.has('ping')) { today(); return send(res, 200, { rt: true, key: !!KEY, city: !!CITY_KEY, push: { rides: RIDES.size, guides: GUIDE.GUIDES.size, ...PUSH }, today: { day: usage.day, n: usage.n, off: Object.keys(usage.off) } }); }
      const st = (u.searchParams.get('st') || '').trim().slice(0, 30);
      if (!st) return send(res, 400, { ok: false, reason: 'st' });
      if (!KEY) return send(res, 200, { ok: false, reason: 'nokey' });
      const r = await arrivals(st);
      if (r.err) return send(res, 200, { ok: false, reason: r.err, msg: r.msg });
      return send(res, 200, { ok: true, st, at: r.at, stale: !!r.stale, none: !!r.none, rows: outRows(r.rows) });
    }

    if (req.method === 'GET' && p === '/api/positions') {
      const line = (u.searchParams.get('line') || '').trim();
      if (!LINES.has(line)) return send(res, 400, { ok: false, reason: 'line' });
      if (!POS_KEY) return send(res, 200, { ok: false, reason: 'nokey' });
      const r = await getOne('pos', line);
      if (r.err) return send(res, 200, { ok: false, reason: r.err, msg: r.msg });
      return send(res, 200, { ok: true, line, at: r.at, stale: !!r.stale, rows: outRows(r.rows) });
    }

    if (req.method === 'GET' && p === '/api/crowd') {
      if (u.searchParams.has('list')) return send(res, 200, { ok: true, key: !!CITY_KEY, st: Object.keys(CITY.st || {}) });
      const st = (u.searchParams.get('st') || '').trim().slice(0, 30), area = (CITY.st || {})[st];
      if (!area) return send(res, 200, { ok: false, reason: 'none' });
      if (!CITY_KEY) return send(res, 200, { ok: false, reason: 'nokey' });
      const r = await cityGet(area);
      if (r.err) return send(res, 200, { ok: false, reason: r.err, msg: r.msg });
      const { at, ...o } = r;
      return send(res, 200, { ok: true, st, area, stns: CITY.areas[area] || [st], own: CITY_OWN[area] || [st], age: Math.round((Date.now() - at) / 1000), ...o });
    }

    if (req.method === 'GET' && p === '/api/push/key') return send(res, 200, { key: push.b64u(VAPID.pub) });

    if (req.method === 'POST' && p === '/api/ride') {
      let j; try { j = JSON.parse(await readBody(req, 8192)); } catch (e) { return send(res, 400, { ok: false, reason: 'body' }); }
      const id = String(j && j.id || '');
      if (!/^[a-z0-9]{6,64}$/i.test(id)) return send(res, 400, { ok: false, reason: 'id' });
      rideClear(id);
      if (j.cancel) return send(res, 200, { ok: true });
      const s = j.sub || {}, k = s.keys || {};
      if (!pushHostOk(s.endpoint) || !k.p256dh || !k.auth || String(s.endpoint).length > 1000) return send(res, 200, { ok: false, reason: 'sub' });
      if (RIDES.size >= 300) return send(res, 200, { ok: false, reason: 'busy' });
      const now = Date.now(), ev = (Array.isArray(j.ev) ? j.ev : []).slice(0, 4).filter(e => e && e.title && +e.at > now - 60e3 && +e.at < now + 4 * 3600e3);
      if (!ev.length) return send(res, 200, { ok: false, reason: 'ev' });
      const ride = { id, sub: { endpoint: String(s.endpoint), keys: { p256dh: String(k.p256dh), auth: String(k.auth) } }, timers: [] };
      RIDES.set(id, ride);
      let last = 0;
      for (const e of ev) { const w = Math.max(0, +e.at - now); last = Math.max(last, w); ride.timers.push(setTimeout(() => pushOne(ride, e), w)); }
      ride.timers.push(setTimeout(() => RIDES.delete(id), last + 60e3));
      return send(res, 200, { ok: true, n: ev.length });
    }

    if (p === '/api/guide') {
      if (req.method === 'GET') { const st = GUIDE.status(String(u.searchParams.get('id') || '')); return send(res, 200, st ? { ok: true, ...st } : { ok: false, reason: 'none' }); }
      if (req.method !== 'POST') return send(res, 405, { ok: false });
      let j; try { j = JSON.parse(await readBody(req, 16384)); } catch (e) { return send(res, 400, { ok: false, reason: 'body' }); }
      const id = String(j && j.id || '');
      if (!/^[a-z0-9]{6,64}$/i.test(id)) return send(res, 400, { ok: false, reason: 'id' });
      if (j.set) { const G = GUIDE.setK(id, j.K); return send(res, 200, G ? { ok: true, ...GUIDE.status(id) } : { ok: false, reason: 'none' }); }
      GUIDE.stop(id);
      if (j.cancel) return send(res, 200, { ok: true });
      if (GUIDE.GUIDES.size >= 200) return send(res, 200, { ok: false, reason: 'busy' });
      const s = j.sub || null, k = s && s.keys || {};
      const sub = s && pushHostOk(s.endpoint) && k.p256dh && k.auth && String(s.endpoint).length <= 1000 ? { endpoint: String(s.endpoint), keys: { p256dh: String(k.p256dh), auth: String(k.auth) } } : null;
      const G = GUIDE.start({ id, sub, legs: j.legs, train: j.train, dest: j.dest, tt: j.tt, K: j.K });
      return send(res, 200, G ? { ok: true, push: !!sub, ...GUIDE.status(id) } : { ok: false, reason: 'legs' });
    }

    if ((req.method === 'GET' || req.method === 'HEAD') && pwa(p, res)) return;

    // 주소 뒤에 다른 글자가 붙어서 온 경우(메신저가 링크에 글자를 붙이거나, 잘못 옮겨 적은 경우)에도 지도가 열리게 첫 화면으로 보냄.
    // 기능 주소(/api/...)나 파일처럼 생긴 주소(점이 있는 주소)만 '없음'으로 답함
    if ((req.method === 'GET' || req.method === 'HEAD') && !p.startsWith('/api/') && !/\.[A-Za-z0-9]{1,8}$/.test(p)) {
      res.writeHead(302, { Location: '/' + (u.search || ''), 'Cache-Control': 'no-store' });
      return res.end();
    }

    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, 500, { error: 'server' });
  }
}).listen(PORT, () => {
  console.log(`🚇 http://localhost:${PORT} 에서 열렸어요`);
  console.log(KEY ? '✅ 실시간 인증키가 들어 있어요' : '⚠️  SEOUL_API_KEY가 없어서 도착 정보는 계산값으로만 보여줘요 (.env 파일에 넣어 주세요)');
  if (POS_KEY && POS_KEY !== KEY) console.log('✅ 열차 위치용 인증키도 따로 들어 있어요 (하루 한도를 따로 써요)');
});

// 렌더 무료 서버는 15분 동안 아무도 안 들어오면 잠들어요. 렌더에서 돌 때는 10분마다 자기 주소를 한 번 불러서 깨워 둬요.
// (서버가 켜져 있는지만 묻는 거라 서울시 조회 한도는 안 써요. 끄려면 렌더 환경 변수에 KEEP_AWAKE=0)
const SELF = (process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '');
if (SELF && process.env.KEEP_AWAKE !== '0') {
  setInterval(() => { fetch(SELF + '/api/arrivals?ping=1', { cache: 'no-store' }).catch(() => {}); }, (+process.env.KEEP_AWAKE_MIN || 10) * 60e3);
}

// ---------- 페이지 고친 부분 덧입히기 ----------
// 저장소의 index.html이 page-patch.json에 적힌 예전 판(base)이면, 바뀐 부분만 덧입혀서 새 판으로 보내요.
// 결과가 적힌 새 판(result)과 똑같을 때만 쓰고, 조금이라도 다르면 원래 파일을 그대로 보내요.
// 새 index.html을 통째로 올리면 base와 달라지니 그 파일을 그대로 보내요 (page-patch.json은 지워도 돼요).
// 바뀐 부분이 크면 page-patch.json에 parts: ["page-patch-1.json", ...]로 조각 파일 이름을 적고, 조각마다 {"ops": [...]}를 넣어요.
// 나중에 또 고치면 steps: [{parts, result}, {parts, result}]로 앞 판 위에 작은 조각만 더 얹어요 (큰 조각을 다시 안 올려도 돼요).
const blobSha = b => require('crypto').createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');
let patched = null; // { from, buf }
function patchPage(buf) {
  try {
    if (patched && patched.from.equals(buf)) return patched.buf;
    const P = readJSON(path.join(ROOT, 'page-patch.json'), null);
    if (!P || blobSha(buf) !== P.base) return buf;
    // 단계(steps)가 있으면 차례로 덧입힘: 앞 단계 결과 위에 다음 단계의 바뀐 부분. 단계마다 결과가 적힌 판과 같아야 넘어감
    const steps = Array.isArray(P.steps) ? P.steps : [P];
    let cur = buf;
    for (const st of steps) {
      // 바뀐 부분이 크면 여러 파일로 나눠 둠 (parts). 순서대로 이어 붙여 씀. 하나라도 없으면 결과가 달라져서 원래 파일을 보냄
      const ops = Array.isArray(st.parts) ? st.parts.flatMap(f => (readJSON(path.join(ROOT, path.basename(String(f))), {}) || {}).ops || []) : st.ops;
      if (!Array.isArray(ops)) return buf;
      const out = []; let at = 0;
      for (const [s, e, r] of ops) {
        if (!(s >= at && e >= s && e <= cur.length)) return buf;
        out.push(cur.subarray(at, s), Buffer.from(r, 'utf8')); at = e;
      }
      out.push(cur.subarray(at));
      cur = Buffer.concat(out);
      if (blobSha(cur) !== st.result) return buf;
    }
    patched = { from: buf, buf: cur };
    return cur;
  } catch (e) {
    return buf;
  }
}

// ---------- 작은 도우미 ----------
function loadEnv(f) {
  try {
    fs.readFileSync(f, 'utf8').split(/\r?\n/).forEach(line => {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (m && !line.trim().startsWith('#') && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    });
  } catch (e) {}
}
function readJSON(f, d) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }
const timers = {};
function writeLater(f, get) {
  if (timers[f]) return;
  timers[f] = setTimeout(() => { timers[f] = null; fs.writeFile(f, JSON.stringify(get()), () => {}); }, 2000);
}
