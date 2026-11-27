const http = require('node:http');
const TLSSigAPIv2 = require('tls-sig-api-v2');

const SDK_APP_ID = Number(process.env.TENCENT_IM_SDKAPPID || '1600175749');
const SECRET_KEY = process.env.TENCENT_IM_SECRET_KEY || '';
const EXPIRE_SECONDS = Number(process.env.USER_SIG_EXPIRE_SECONDS || 7200);
const PORT = 9000;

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

  if (!/^seasp-[A-Za-z0-9_-]{3,30}$/.test(userId)) {
    sendJson(res, 400, {
      code: 'INVALID_USER_ID',
      message: 'userId 必须为 seasp- 开头，总长度不超过 32 字符',
    });
    return;
  }

  if (!/^\d{6}$/.test(roomId)) {
    sendJson(res, 400, {
      code: 'INVALID_ROOM_ID',
      message: 'roomId 必须是 6 位数字',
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
