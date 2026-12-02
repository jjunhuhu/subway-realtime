// 길 안내 (네이버지도처럼): 길찾기로 고른 경로를 따라, 형이 탄 열차를 열차 번호로 붙잡아 실시간 위치를 계속 확인하고
// 내리기 전 역을 떠날 때 · 내릴 역(또는 갈아탈 역)에 닿을 때 휴대폰 알림을 보냄. 갈아타는 역에서는 갈아탈 열차도 실시간으로 골라 줌.
// 실시간 위치가 안 잡히면(열차가 안 보이거나 실시간이 없는 노선) 페이지가 알려 준 시간표 시각대로 보냄.
// 언제 울릴지는 형이 고름(K): 내릴 역 K정거장 전 역을 떠날 때 한 번 → 다음 역이 내릴 역일 때 한 번 → 도착할 때 한 번 (K=1이면 다음 역·도착 두 번)
'use strict';

const GUIDES = new Map(); // id → 안내 하나
const TICK = 5000;        // 5초마다 확인 (열차 위치는 노선마다 5초 동안 저장해 두고 같이 써서, 사람이 늘어도 서울시 조회는 그대로)

// 받침 따라 조사: 강남이에요/청량리예요, 5호선으로/2호선으로
const jong = w => { const c = String(w).charCodeAt(String(w).length - 1) - 0xAC00; return c >= 0 && c < 11172 ? c % 28 : -1; };
const ieyo = w => w + (jong(w) === 0 ? '예요' : '이에요');
const euro = w => { const j = jong(w); return w + (j <= 0 || j === 8 ? '로' : '으로'); };
const sameNo = (a, b) => String(a || '').replace(/^0+/, '') === String(b || '').replace(/^0+/, '') && String(a || '') !== '';
const KMAX = 5, kOf = v => Math.max(1, Math.min(KMAX, Math.round(+v) || 1));
// 진동: 갈수록 길고 세게
const VIB = { k: [300, 150, 300], next: [500, 200, 500, 200, 500], arr: [800, 200, 800, 200, 800, 200, 800] };
const secOf = x => { const b = +x.barvlDt || 0, cd = String(x.arvlCd); if (cd === '0' || cd === '1') return 0; if (b > 0) return b; const m = /(\d+)분\s*(\d+)?초?/.exec(x.arvlMsg2 || ''); return m ? +m[1] * 60 + (+m[2] || 0) : 9e3; };

module.exports = function makeGuide({ getPos, getArr, pushTo, REV }) {
  // 서울시 역 이름 → 이 경로의 역 이름 (괄호·별칭 맞추기)
  const idxIn = (name, st) => {
    const n = String(name || '').trim(), c = [REV[n], n, n.replace(/\(.*?\)/g, '').trim(), (/\((.*?)\)/.exec(n) || [])[1], n.replace(/역$/, ''), n + '역'];
    for (const v of c) { if (!v) continue; const i = st.indexOf(v); if (i >= 0) return i; }
    return -1;
  };
  const leg = G => G.legs[G.li];
  const send = (G, title, body, o = {}) => { if (G.sub) pushTo(G, { title, body, tag: 'guide', sticky: !!o.sticky, vib: o.vib }); G.log.push({ t: Date.now(), title, body, vib: o.vib || null }); if (G.log.length > 20) G.log.splice(0, G.log.length - 20); };

  // 이 다리(한 노선 구간)에서 탈 열차 고르기: 출발역에 들어오는 열차 중 가는 방면이 맞고, 갈아타는 거면 걸어갈 시간 뒤에 오는 첫 열차
  async function pick(G, wait) {
    const L = leg(G); if (!L.rt) return null;
    let rows = []; try { const r = await getArr(L.st[0]); rows = r && !r.err ? r.rows : []; } catch (e) {}
    const ok = rows.filter(x => L.sid.includes(String(x.subwayId)) && String(x.arvlCd) !== '2').filter(x => {
      const b = String(x.trainLineNm || '').split(/\s+-\s+/)[1] || ''; return idxIn(b.replace(/방면$/, ''), L.st) === 1;
    }).map(x => ({ no: x.btrainNo, dest: String(x.bstatnNm || '').replace(/\(.*?\)/g, ''), sec: secOf(x) - (+x._age || 0) })).filter(x => x.no && x.sec >= wait).sort((a, b) => a.sec - b.sec);
    return ok[0] || null;
  }

  async function step(G) {
    const now = Date.now(), L = leg(G); if (!L) return;
    const n = L.st.length, last = G.li === G.legs.length - 1, nx = G.legs[G.li + 1];
    // 이 다리가 끝났을 때: 마지막이면 도착, 아니면 갈아타기 안내 후 다음 다리로
    const arrive = () => {
      const X = L.st[n - 1];
      if (last) send(G, `${X} 도착`, '여기서 내리세요', { sticky: true, vib: VIB.arr });
      else send(G, `${X}에서 갈아타세요`, `${nx.walk ? `${nx.st[0]}까지 걸어가서 ` : ''}${euro(nx.line)} 갈아타요 (${nx.st[1]} 방면)`, { sticky: true, vib: VIB.arr });
      G.li++; G.train = null; G.dest = ''; G.sent = {}; G.at = null; G.seen = 0; G.lost = 0; G.since = now; G.mode = leg(G) && leg(G).rt ? 'rt' : 'tt';
      if (G.li >= G.legs.length) { G.done = now; }
    };
    // 남은 정거장(rem: 마지막으로 떠난 역에서 내릴 역까지)에 따라: K정거장 전 한 번, 다음 역일 때 한 번
    const near = rem => {
      const X = L.st[n - 1], what = last ? '내릴 준비하세요' : `${X}에서 ${euro(nx.line)} 갈아타요`;
      if (rem <= 1) { if (!G.sent.w1) { G.sent.w1 = G.sent.w = 1; send(G, `다음 역은 ${ieyo(X)}`, what, { sticky: true, vib: VIB.next }); } }
      else if (rem <= G.K && !G.sent.w) { G.sent.w = 1; send(G, `${X}까지 ${rem}정거장 남았어요`, what, { vib: VIB.k }); }
    };
    // 실시간: 탄 열차를 열차 번호로 찾음. 시간표로 넘어갔어도 열차가 다시 보이면 실시간으로 돌아옴
    if (G.mode === 'rt' || (L.rt && G.train)) {
      if (!G.train) {
        const p = await pick(G, G.li ? (L.walk ? 300 : 120) : 0);
        if (p) { G.train = p.no; G.dest = p.dest; G.seen = 0; if (G.li) send(G, `갈아탈 열차: ${L.line} ${p.dest}행`, `${L.st[0]}에서 ${p.sec < 60 ? '곧' : Math.round(p.sec / 60) + '분 뒤'} 들어와요 (${p.no}열차)`); }
        else if (now - G.since > 6 * 60e3) G.mode = 'tt';
        if (!G.train) return;
      }
      let rows = []; try { const r = await getPos(L.line); rows = r && !r.err ? r.rows : []; } catch (e) {}
      const x = rows.find(r => L.sid.includes(String(r.subwayId)) && sameNo(r.trainNo, G.train));
      if (x) {
        const i = idxIn(x.statnNm, L.st), s = String(x.trainSttus); G.mode = 'rt';
        if (i >= 0) {
          G.at = { i, s, name: L.st[i], t: now }; G.seen = now;
          if (i === n - 1 && (s === '0' || s === '1' || s === '2')) return arrive(); // 내릴 역에 들어오는 중(진입)부터 '도착' 알림 → 문 열릴 때쩤 폰에 옴
          const d = s === '2' ? i : i - 1; // 마지막으로 떠난 역: 출발(2)이면 그 역, 진입·도착·전역 출발이면 그 앞 역
          if (d >= 0) near(n - 1 - d); // 타는 역을 떠난 뒤부터만
        } else if (G.at && G.at.i >= n - 2) return arrive(); // 내릴 역을 이미 지나감 (그 사이 보고를 놓침)
        else if (G.at && G.at.i >= 0) G.at.t = now;
        else G.at = { i: -1, s, name: String(x.statnNm || '').replace(/\(.*?\)/g, ''), t: now }; // 아직 출발역 전 (열차가 오는 중)
        G.lost = 0;
      } else if (G.mode === 'rt' && now - (G.seen || G.since) > 4 * 60e3) G.mode = 'tt'; // 4분 넘게 안 보이면 시간표로
    }
    if (G.mode === 'tt') {
      // 시간표: dp[j] = j번째 역을 떠나는 시각. 지금까지 떠난 마지막 역으로 남은 정거장을 셈 (예전 페이지는 w만 보냄)
      const T = G.tt[G.li] || { dp: [] };
      if (T.a && now >= T.a) return arrive();
      if (T.dp.length) { let d = -1; for (let j = 0; j < T.dp.length && j < n - 1; j++) if (T.dp[j] && now >= T.dp[j]) d = j;
        // 실시간으로 본 마지막 자리보다 뒤로 가지는 않게
        const A = G.at, dr = A && !A.tt && A.i >= 0 ? (A.s === '2' ? A.i : A.i - 1) : -1;
        if (d > dr) G.at = { i: d, s: '2', name: L.st[d], t: now, tt: 1 };
        d = Math.max(d, dr); if (d >= 0) near(n - 1 - d); }
      else if (T.w && now >= T.w) near(1);
    }
  }

  setInterval(() => {
    const now = Date.now();
    for (const [id, G] of GUIDES) {
      if (G.done && now - G.done > 10 * 60e3 || now - G.created > 4 * 3600e3) { GUIDES.delete(id); continue; }
      if (!G.done && !G.busy) { G.busy = true; step(G).catch(() => {}).finally(() => { G.busy = false; }); }
    }
  }, TICK).unref?.();

  return {
    GUIDES,
    // 안내 시작: legs [{line, sid:[subwayId], st:[역...], rt, walk}], train(첫 열차 번호, 없으면 서버가 고름), tt [{dp:[역을 떠나는 시각...], w, a}] 시간표 시각, K(몇 정거장 전 1~5)
    start(o) {
      const legs = (Array.isArray(o.legs) ? o.legs : []).slice(0, 6).map(l => ({ line: String(l.line || '').slice(0, 20), sid: (Array.isArray(l.sid) ? l.sid : []).slice(0, 4).map(String),
        st: (Array.isArray(l.st) ? l.st : []).slice(0, 80).map(v => String(v).slice(0, 30)), rt: !!l.rt, walk: !!l.walk })).filter(l => l.st.length >= 2);
      if (!legs.length) return null;
      const now = Date.now();
      const G = { id: o.id, sub: o.sub || null, legs, li: 0, train: o.train ? String(o.train).slice(0, 10) : null, dest: String(o.dest || '').slice(0, 20), at: null, sent: {}, seen: 0, since: now, created: now,
        mode: legs[0].rt ? 'rt' : 'tt', K: kOf(o.K), log: [], done: 0,
        tt: (Array.isArray(o.tt) ? o.tt : []).slice(0, 6).map(t => ({ w: +(t && t.w) || 0, a: +(t && t.a) || 0, dp: (Array.isArray(t && t.dp) ? t.dp : []).slice(0, 80).map(v => +v || 0) })) };
      GUIDES.set(o.id, G);
      const L = legs[0], end = legs[legs.length - 1].st.slice(-1)[0];
      send(G, '🧭 길 안내를 시작했어요', `${L.line} ${G.train ? G.train + '열차 · ' : ''}${end}까지 ${legs.reduce((a, l) => a + l.st.length - 1, 0)}역${legs.length > 1 ? ` · 환승 ${legs.length - 1}번` : ''} · ${G.K > 1 ? G.K + '정거장 전부터' : '다음 역일 때'} 알려요`);
      step(G).catch(() => {});
      return G;
    },
    stop(id) { GUIDES.delete(id); },
    // 안내 중에 '몇 정거장 전'을 바꿈 (이미 지난 단계는 다시 안 울림)
    setK(id, k) { const G = GUIDES.get(id); if (!G) return null; G.K = kOf(k); return G; },
    _step: step, // 시험용
    // 지금 어디쯤인지 (페이지의 안내 바가 10초마다 물어봄)
    status(id) {
      const G = GUIDES.get(id); if (!G) return null; const L = leg(G);
      return { li: G.li, legs: G.legs.length, line: L ? L.line : '', from: L ? L.st[0] : '', to: L ? L.st[L.st.length - 1] : '', n: L ? L.st.length : 0, train: G.train, dest: G.dest, mode: G.mode, K: G.K,
        at: G.at ? { i: G.at.i, s: G.at.s, name: G.at.name, age: Math.round((Date.now() - G.at.t) / 1000), tt: !!G.at.tt } : null, done: !!G.done, log: G.log.slice(-4) };
    },
  };
};
