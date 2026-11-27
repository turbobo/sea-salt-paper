const http = require('node:http');
const TLSSigAPIv2 = require('tls-sig-api-v2');

const SDK_APP_ID = Number(process.env.TENCENT_IM_SDKAPPID || '1600175749');
const SECRET_KEY = process.env.TENCENT_IM_SECRET_KEY || '';
const EXPIRE_SECONDS =
  Number(process.env.USER_SIG_EXPIRE_SECONDS || 86400) || 86400;
const PORT = 9000;
const ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGINS || '*')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_PER_IP =
  Number(process.env.USERSIG_RATE_LIMIT_PER_IP || 60) || 60;
const RATE_LIMIT_PER_USER =
  Number(process.env.USERSIG_RATE_LIMIT_PER_USER || 30) || 30;
const HOST_ID_PATTERN = /^seasp-h-(\d{6})$/;
const GUEST_ID_PATTERN = /^seasp-p-[a-z0-9]{8,12}$/;
const rateBuckets = new Map();

// CORS 由 CloudBase HTTP 网关统一处理，函数内不能再写 ACAO，否则网关会追加
// 第二个值，浏览器判定 MultipleAllowOriginValues 并拒绝响应。
function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 32 * 1024) {
        reject(new Error('BODY_TOO_LARGE'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (error) {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function originAllowed(req) {
  if (ALLOWED_ORIGINS.includes('*')) {
    return true;
  }
  const origin = req.headers.origin;
  return typeof origin === 'string' && ALLOWED_ORIGINS.includes(origin);
}

function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function rateLimit(key, max) {
  const now = Date.now();
  const current = rateBuckets.get(key);
  if (!current || now - current.start >= RATE_LIMIT_WINDOW_MS) {
    rateBuckets.set(key, { start: now, count: 1 });
    return true;
  }
  if (current.count >= max) {
    return false;
  }
  current.count += 1;
  return true;
}

function cleanupRateBuckets() {
  if (rateBuckets.size < 2000) {
    return;
  }
  const now = Date.now();
  for (const [key, bucket] of rateBuckets) {
    if (now - bucket.start >= RATE_LIMIT_WINDOW_MS) {
      rateBuckets.delete(key);
    }
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const pathName = req.url.split('?')[0];
  if (req.method === 'GET' && pathName.endsWith('/health')) {
    sendJson(res, 200, { ok: true, service: 'tencent-usersig' });
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { code: 'METHOD_NOT_ALLOWED', message: '使用 POST' });
    return;
  }

  if (!originAllowed(req)) {
    sendJson(res, 403, {
      code: 'ORIGIN_NOT_ALLOWED',
      message: '当前来源不允许获取登录凭证',
    });
    return;
  }

  if (!SECRET_KEY) {
    sendJson(res, 500, {
      code: 'MISSING_SECRET_KEY',
      message: 'CloudBase 未配置 TENCENT_IM_SECRET_KEY',
    });
    return;
  }

  let payload;
  try {
    payload = await readJson(req);
  } catch (error) {
    sendJson(res, 400, {
      code: error.message === 'BODY_TOO_LARGE' ? 'BODY_TOO_LARGE' : 'INVALID_JSON',
      message: '请求体必须是 JSON',
    });
    return;
  }

  const userId = String(payload?.userId || '').trim();
  const roomId = String(payload?.roomId || '').trim();
  const hostMatch = HOST_ID_PATTERN.exec(userId);
  const guestId = GUEST_ID_PATTERN.test(userId);

  if (!/^\d{6}$/.test(roomId)) {
    sendJson(res, 400, {
      code: 'INVALID_ROOM_ID',
      message: 'roomId 必须是 6 位数字',
    });
    return;
  }

  if (!hostMatch && !guestId) {
    sendJson(res, 400, {
      code: 'INVALID_USER_ID',
      message: 'userId 必须是房主 seasp-h-<房间码> 或访客 seasp-p-<8-12 位小写字母数字>',
    });
    return;
  }

  if (hostMatch && hostMatch[1] !== roomId) {
    sendJson(res, 400, {
      code: 'USER_ROOM_MISMATCH',
      message: '房主 userId 必须与 roomId 一致',
    });
    return;
  }

  cleanupRateBuckets();
  if (
    !rateLimit(`ip:${clientIp(req)}`, RATE_LIMIT_PER_IP) ||
    !rateLimit(`user:${userId}`, RATE_LIMIT_PER_USER)
  ) {
    sendJson(res, 429, {
      code: 'RATE_LIMITED',
      message: '获取登录凭证过于频繁，请稍后再试',
    });
    return;
  }

  try {
    const api = new TLSSigAPIv2.Api(SDK_APP_ID, SECRET_KEY);
    const userSig = api.genSig(userId, EXPIRE_SECONDS);
    sendJson(res, 200, {
      userId,
      sdkAppId: SDK_APP_ID,
      userSig,
      expireAt: Math.floor(Date.now() / 1000) + EXPIRE_SECONDS,
    });
  } catch (error) {
    sendJson(res, 500, {
      code: 'USER_SIG_FAILED',
      message: '生成 UserSig 失败',
    });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`tencent-usersig listening on ${PORT}`);
});
