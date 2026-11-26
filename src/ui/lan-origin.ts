export interface LanOriginLocation {
  protocol: string;
  hostname: string;
  port?: string;
}

function isPrivateIpv4(hostname: string): boolean {
  if (/^10\./.test(hostname)) {
    return true;
  }
  if (/^192\.168\./.test(hostname)) {
    return true;
  }
  const match = /^172\.(\d{1,2})\./.exec(hostname);
  if (match) {
    const second = Number(match[1]);
    return second >= 16 && second <= 31;
  }
  return false;
}

/** 局域网入口只在电脑本机/同一 Wi-Fi 的 HTTP 地址下可用。 */
export function isLanOrigin(
  locationLike: LanOriginLocation = window.location,
): boolean {
  if (locationLike.protocol !== 'http:') {
    return false;
  }
  const hostname = locationLike.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '[::1]' ||
    hostname.endsWith('.local')
  ) {
    return true;
  }
  if (isPrivateIpv4(hostname)) {
    return true;
  }
  // 本机 en0 可能拿到 30.x 等非 RFC1918 地址；局域网服务固定用 8787 端口，
  // 仅凭 HTTP + 8787 放行，避免把在线 HTTPS 域名误判为局域网。
  return locationLike.port === '8787';
}
