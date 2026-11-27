const DEFAULT_UPSTREAM =
  'https://civil-marlin-d7g8u8phifbf7e367-1308816350.ap-shanghai.app.tcloudbase.com/tencent-usersig';
const UPSTREAM_TIMEOUT_MS = 10_000;

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

export async function onRequest(context) {
  const { request, env, clientIp } = context;
  if (request.method !== 'POST') {
    return jsonResponse(405, {
      code: 'METHOD_NOT_ALLOWED',
      message: '使用 POST',
    });
  }

  const upstreamUrl = env?.TENCENT_USERSIG_UPSTREAM || DEFAULT_UPSTREAM;
  const headers = {
    'Content-Type': request.headers.get('content-type') || 'application/json',
  };
  const origin = request.headers.get('origin');
  if (origin) {
    headers.Origin = origin;
  }
  if (clientIp) {
    headers['X-Forwarded-For'] = clientIp;
  }

  try {
    const upstream = await fetch(upstreamUrl, {
      method: 'POST',
      headers,
      body: await request.text(),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: {
        'Content-Type':
          upstream.headers.get('content-type') ||
          'application/json; charset=utf-8',
      },
    });
  } catch (error) {
    const timeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    return jsonResponse(timeout ? 504 : 502, {
      code: timeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNREACHABLE',
      message: timeout ? 'UserSig 服务响应超时' : 'UserSig 服务暂时不可用',
    });
  }
}