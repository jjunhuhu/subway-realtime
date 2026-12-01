// 휴대폰 알림(웹 푸시) 보내기. 따로 설치할 패키지 없이 Node 기본 암호 기능만 씀.
// 하차 알림처럼 '정해진 시각에' 알림을 보내야 할 때, 화면이 꺼져 있거나 다른 앱을 보고 있어도 오게 서버가 보냄.
//  - VAPID: 이 서버가 보낸 알림이라는 서명 (키는 비밀값에서 늘 같은 값으로 만들어서, 서버를 다시 켜도 그대로)
//  - 내용 암호화: RFC 8291 (aes128gcm). 알림 내용은 받는 폰만 풀 수 있음
'use strict';
const crypto = require('crypto');

const b64u = b => Buffer.from(b).toString('base64url');
const unb64u = s => Buffer.from(String(s), 'base64url');
const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
const P256_N = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');

// 비밀값 → 서명 키 (P-256). 비밀값이 같으면 늘 같은 키
function vapid(secret) {
  const h = crypto.createHash('sha256').update('subway-realtime-vapid|' + secret).digest();
  const d = BigInt('0x' + h.toString('hex')) % (P256_N - 1n) + 1n;
  const db = Buffer.from(d.toString(16).padStart(64, '0'), 'hex');
  const ec = crypto.createECDH('prime256v1');
  ec.setPrivateKey(db);
  const pub = ec.getPublicKey();
  const key = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: b64u(db), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)) }, format: 'jwk' });
  return { pub, key };
}

// 알림 서비스에 내미는 서명 (12시간짜리)
function jwt(aud, sub, key) {
  const h = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const c = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub }));
  const sig = crypto.sign('sha256', Buffer.from(h + '.' + c), { key, dsaEncoding: 'ieee-p1363' });
  return h + '.' + c + '.' + b64u(sig);
}

// 알림 내용 암호화 (RFC 8291). opt.salt, opt.senderPriv는 시험할 때만
function encrypt(payload, p256dh, auth, opt = {}) {
  const ua = unb64u(p256dh), au = unb64u(auth);
  const ec = crypto.createECDH('prime256v1');
  if (opt.senderPriv) ec.setPrivateKey(opt.senderPriv); else ec.generateKeys();
  const as = ec.getPublicKey(), shared = ec.computeSecret(ua), salt = opt.salt || crypto.randomBytes(16);
  const prkKey = hmac(au, shared);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from('WebPush: info\0', 'latin1'), ua, as, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01', 'latin1')).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01', 'latin1')).subarray(0, 12);
  const ci = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ct = Buffer.concat([ci.update(Buffer.concat([Buffer.from(payload, 'utf8'), Buffer.from([2])])), ci.final(), ci.getAuthTag()]);
  const head = Buffer.alloc(21);
  salt.copy(head, 0); head.writeUInt32BE(4096, 16); head[20] = as.length;
  return Buffer.concat([head, as, ct]);
}

// 알림 하나 보내기. 알림 서비스가 답한 상태 번호를 돌려줌 (201이면 받음, 404·410이면 그 폰 구독이 없어짐)
async function send(sub, payload, V, contact, opt = {}) {
  const u = new URL(sub.endpoint);
  const body = encrypt(payload, sub.keys.p256dh, sub.keys.auth);
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 10000);
  try {
    const r = await fetch(sub.endpoint, {
      method: 'POST', signal: ctl.signal, body,
      headers: { 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(opt.ttl || 600), Urgency: 'high',
        Authorization: `vapid t=${jwt(u.origin, contact, V.key)}, k=${b64u(V.pub)}` },
    });
    return r.status;
  } finally { clearTimeout(tm); }
}

module.exports = { vapid, jwt, encrypt, send, b64u, unb64u };
