// 홈 화면에 추가했을 때 앱처럼 열리게 하는 파일들 (앱 정보, 아이콘, 오프라인 안내)
// 아이콘은 그림 파일 없이 여기서 직접 그려서 만들어요.
'use strict';
const zlib = require('zlib');

const BLUE = [0, 82, 164];      // 1호선 파랑
const WHITE = [255, 255, 255];
const YELLOW = [255, 204, 0];

const MANIFEST = JSON.stringify({
  name: '지하철 실시간',
  short_name: '지하철 실시간',
  lang: 'ko',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  background_color: '#f6f7f9',
  theme_color: '#0052A4',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
});

// 인터넷이 끊겼을 때만 안내 문구를 보여 주고, 나머지는 평소처럼 서버에서 받아요 (예전 화면을 저장해 두지 않음)
const SW = `self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.mode!=='navigate')return;
 e.respondWith(fetch(e.request).catch(()=>new Response('<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>지하철 실시간</title><p style="font:16px system-ui,sans-serif;padding:32px 20px;line-height:1.6">인터넷에 연결되지 않았어요.<br>연결되면 다시 열어 주세요.</p>',{headers:{'Content-Type':'text/html; charset=utf-8'}})))});
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={body:e.data?e.data.text():''}}
 e.waitUntil(self.registration.showNotification(d.title||'지하철 실시간',{body:d.body||'',tag:d.tag||'ride',renotify:true,requireInteraction:!!d.sticky,silent:false,timestamp:Date.now(),icon:'/icon-192.png',badge:'/icon-192.png',vibrate:d.vib||[300,150,300],data:{url:'/'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{for(const c of cs)if('focus' in c)return c.focus();return self.clients.openWindow('/')}))});
`;
// ↑ push: 서버가 보낸 하차·길 안내 알림을 휴대폰 알림으로 띄움 (페이지를 닫아도 와요. 진동은 vib 패턴, 소리·진동 켜짐은 휴대폰 알림 설정을 따름). notificationclick: 알림을 누르면 열려 있는 지도 창으로 (없으면 새로 열기)

// ---------- 아이콘 그리기: 파란 바탕에 하얀 전동차 앞모습 ----------
function drawIcon(S, full) {
  const px = Buffer.alloc(S * S * 4);
  // 도형까지의 거리 (안쪽이면 음수). 좌표는 0~1
  const rrect = (x, y, x0, y0, x1, y1, r) => {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2 - r, hy = (y1 - y0) / 2 - r;
    const dx = Math.abs(x - cx) - hx, dy = Math.abs(y - cy) - hy;
    return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
  };
  const circ = (x, y, cx, cy, r) => Math.hypot(x - cx, y - cy) - r;
  // 꽉 찬 아이콘(maskable)은 가장자리가 잘려도 되게 전동차를 조금 작게 가운데에
  const k = full ? 0.78 : 1, o = (1 - k) / 2, T = v => o + v * k;
  const layers = [
    [BLUE, (x, y) => full ? -1 : rrect(x, y, 0, 0, 1, 1, 0.22)],
    [WHITE, (x, y) => rrect(x, y, T(0.27), T(0.17), T(0.73), T(0.76), 0.1 * k)],
    [BLUE, (x, y) => rrect(x, y, T(0.33), T(0.25), T(0.67), T(0.47), 0.045 * k)],
    [YELLOW, (x, y) => circ(x, y, T(0.375), T(0.6), 0.04 * k)],
    [YELLOW, (x, y) => circ(x, y, T(0.625), T(0.6), 0.04 * k)],
    [WHITE, (x, y) => rrect(x, y, T(0.2), T(0.82), T(0.8), T(0.86), 0.02 * k)],
  ];
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = (i + 0.5) / S, y = (j + 0.5) / S;
    let r = 0, g = 0, b = 0, a = 0;
    for (const [c, d] of layers) {
      const al = Math.min(1, Math.max(0, 0.5 - d(x, y) * S)); // 가장자리 1픽셀 부드럽게
      if (!al) continue;
      r = c[0] * al + r * (1 - al); g = c[1] * al + g * (1 - al); b = c[2] * al + b * (1 - al); a = al + a * (1 - al);
    }
    const p = (j * S + i) * 4;
    // 미리 곱해진 색을 원래 색으로
    px[p] = a ? Math.round(r / a) : 0; px[p + 1] = a ? Math.round(g / a) : 0; px[p + 2] = a ? Math.round(b / a) : 0; px[p + 3] = Math.round(a * 255);
  }
  return png(S, px);
}

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = buf => { let c = 0xffffffff; for (const v of buf) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(S, px) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(S, 0); head.writeUInt32BE(S, 4); head[8] = 8; head[9] = 6; // 8비트 RGBA
  const raw = Buffer.alloc(S * (S * 4 + 1));
  for (let j = 0; j < S; j++) { raw[j * (S * 4 + 1)] = 0; px.copy(raw, j * (S * 4 + 1) + 1, j * S * 4, (j + 1) * S * 4); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const ICONS = {};
const icon = (name, S, full) => ICONS[name] || (ICONS[name] = drawIcon(S, full));

// 요청이 이 파일들 중 하나면 보내 주고 true를 돌려줘요
module.exports = function pwa(p, res) {
  const out = (body, type, cache) => { res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache || 'public, max-age=86400' }); res.end(body); return true; };
  switch (p) {
    case '/manifest.webmanifest': return out(MANIFEST, 'application/manifest+json; charset=utf-8');
    case '/sw.js': return out(SW, 'text/javascript; charset=utf-8', 'no-cache');
    case '/icon-192.png': return out(icon('192', 192, false), 'image/png');
    case '/icon-512.png': return out(icon('512', 512, false), 'image/png');
    case '/icon-maskable-512.png': return out(icon('m512', 512, true), 'image/png');
    case '/apple-touch-icon.png': return out(icon('a180', 180, true), 'image/png');
    case '/favicon.ico': return out(icon('32', 32, false), 'image/png');
  }
  return false;
};
