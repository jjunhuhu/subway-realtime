// 서울 지하철 실시간 도착정보 중계 서버 + 게임 전체 랭킹 저장
// Node.js 18 이상이면 따로 설치할 패키지 없이 `node server.js`로 바로 돌아가요.
//
//  GET  /                    → index.html (지하철 페이지. page-patch.json이 있으면 바뀐 부분을 덧입혀서)
//  GET  /rt.js                → 실시간 기능 코드 (페이지가 불러 씀)
//  GET  /manifest.webmanifest, /icon-*.png, /sw.js → 홈 화면에 추가했을 때 앱처럼 열리게
//  GET  /api/arrivals?st=강남  → 서울시 실시간 도착정보를 받아 그대로 넘겨줌 (역마다 잠깐 저장해 두고 돌려씀)
//  GET  /api/arrivals?ping=1  → 서버가 켜져 있는지, 인증키가 들어 있는지 (렌더에선 서버가 10분마다 스스로 불러서 안 잠들게 함)
//  GET  /api/positions?line=7호선 → 그 노선 열차들이 지금 어느 역에 있는지 (노선마다 잠깐 저장해 두고 돌려씀)
//  GET  /api/ranks            → 게임 전체 랭킹
//  POST /api/ranks            → 게임 기록 올리기
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const pwa = require('./pwa'); // 홈 화면에 추가했을 때 앱처럼 열리게 (앱 정보·아이콘)

const ROOT = __dirname;
loadEnv(path.join(ROOT, '.env'));

const PORT = +process.env.PORT || 8080;
const KEY = (process.env.SEOUL_API_KEY || '').trim();
// 열차 위치용 키를 따로 넣으면 위치 조회는 그 키로 해서 하루 한도를 따로 써요 (없으면 위 키를 같이 써요)
const POS_KEY = (process.env.SEOUL_POS_KEY || '').trim() || KEY;
const API_BASE = (process.env.SEOUL_API_BASE || 'http://swopenapi.seoul.go.kr').replace(/\/$/, '');
const TTL = Math.max(10, +process.env.CACHE_SECONDS || 30) * 1000; // 같은 역은 이 시간 동안 다시 묻지 않음
const LIMIT = +process.env.DAILY_LIMIT || 950;                       // 하루 1,000건 한도보다 조금 아래에서 멈춤
const PAGE = path.join(ROOT, 'index.html');
const RANKS_FILE = path.join(ROOT, 'ranks.json');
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
// 키마다 따로 셈: 'arr'(도착정보 키), 'pos'(위치 키를 따로 넣었을 때)
const bucket = kind => (kind === 'pos' && POS_KEY !== KEY ? 'pos' : 'arr');
let usage = readJSON(USAGE_FILE, null);
if (!usage || typeof usage.n !== 'object') usage = { day: kstDay(), n: {} };
function useOne(b) {
  const d = kstDay();
  if (usage.day !== d) usage = { day: d, n: {} };
  if ((usage.n[b] || 0) >= LIMIT) return false;
  usage.n[b] = (usage.n[b] || 0) + 1;
  writeLater(USAGE_FILE, () => usage);
  return true;
}

// ---------- 실시간 정보 받아 오기 ----------
const cache = new Map();   // '종류|이름' → { at, rows }
const pending = new Map(); // '종류|이름' → 진행 중인 요청

const recptnMs = s => { const t = Date.parse(String(s || '').trim().replace(' ', 'T').replace(/\.\d+$/, '') + '+09:00'); return isNaN(t) ? null : t; };

async function fetchApi(kind, name) {
  const b = bucket(kind);
  if (!useOne(b)) return { err: 'limit' };
  const S = SVC[kind];
  const url = `${API_BASE}/api/subway/${encodeURIComponent(kind === 'pos' ? POS_KEY : KEY)}/json/${S.path}/0/${S.n}/${encodeURIComponent(name)}`;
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
    if (code === 'ERROR-337') { usage.n[b] = LIMIT; return { err: 'limit' }; }       // 하루 한도 초과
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
  if (c && Date.now() - c.at < TTL) return c;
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

// ---------- 게임 랭킹 ----------
let ranks = readJSON(RANKS_FILE, {});
const better = (a, b, ty) => !b || (ty ? a.t < b.t : (a.s > b.s || (a.s == b.s && (a.t ?? 1e9) < (b.t ?? 1e9))));
const num = v => (typeof v === 'number' && isFinite(v) ? v : null);

function postRank(b) {
  if (!b || typeof b.id !== 'string' || !/^[a-z0-9]{2,24}$/i.test(b.id)) return 'bad id';
  if (!ranks[b.id] && Object.keys(ranks).length >= 5000) return 'full';
  const d = ranks[b.id] = ranks[b.id] || { id: b.id };
  d.n = String(b.n || '승객').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 12) || '승객';
  if (b.cat != null) {
    if (typeof b.cat !== 'string' || !/^[a-z][a-z0-9]{0,7}$/.test(b.cat) || !b.e) return 'bad cat';
    const e = { s: num(b.e.s), t: num(b.e.t), cpm: num(b.e.cpm), acc: num(b.e.acc) };
    const ty = b.cat[0] === 't';
    if (ty ? e.t == null : e.s == null) return 'bad record';
    if (better(e, d[b.cat], ty)) d[b.cat] = e;
  }
  writeLater(RANKS_FILE, () => ranks);
  return null;
}

// ---------- 서버 ----------
const send = (res, code, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    const p = u.pathname;

    if (req.method === 'GET' && (p === '/' || p === '/index.html')) {
      return fs.readFile(PAGE, (e, buf) => e ? send(res, 500, 'index.html을 찾을 수 없어요', 'text/plain; charset=utf-8') : send(res, 200, patchPage(buf), 'text/html; charset=utf-8'));
    }

    // 실시간 기능 파일 (이것만 바꾸면 실시간 관련 수정이 반영돼요)
    if (req.method === 'GET' && p === '/rt.js') {
      return fs.readFile(path.join(ROOT, 'rt.js'), (e, buf) => e ? send(res, 404, '', 'text/javascript; charset=utf-8') : send(res, 200, buf, 'text/javascript; charset=utf-8'));
    }

    if (req.method === 'GET' && p === '/api/arrivals') {
      if (u.searchParams.has('ping')) return send(res, 200, { rt: true, key: !!KEY });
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

    if (p === '/api/ranks') {
      if (req.method === 'GET') return send(res, 200, { ranks: Object.values(ranks) });
      if (req.method === 'POST') {
        let body = '';
        for await (const ch of req) { body += ch; if (body.length > 4096) return send(res, 413, { error: 'too big' }); }
        let b; try { b = JSON.parse(body); } catch (e) { return send(res, 400, { error: 'bad json' }); }
        const err = postRank(b);
        if (err) return send(res, 400, { error: err });
        return send(res, 200, { ranks: Object.values(ranks) });
      }
    }

    if (req.method === 'GET' && pwa(p, res)) return;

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
const blobSha = b => require('crypto').createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');
let patched = null; // { from, buf }
function patchPage(buf) {
  try {
    if (patched && patched.from.equals(buf)) return patched.buf;
    const P = readJSON(path.join(ROOT, 'page-patch.json'), null);
    if (!P || !Array.isArray(P.ops) || blobSha(buf) !== P.base) return buf;
    const out = []; let at = 0;
    for (const [s, e, r] of P.ops) {
      if (!(s >= at && e >= s && e <= buf.length)) return buf;
      out.push(buf.subarray(at, s), Buffer.from(r, 'utf8')); at = e;
    }
    out.push(buf.subarray(at));
    const nb = Buffer.concat(out);
    if (blobSha(nb) !== P.result) return buf;
    patched = { from: buf, buf: nb };
    return nb;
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
