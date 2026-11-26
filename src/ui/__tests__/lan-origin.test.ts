import { describe, expect, it } from 'vitest';
import { isLanOrigin } from '../lan-origin';

describe('lan origin', () => {
  it('rejects online HTTPS and non-LAN HTTP origins', () => {
    expect(isLanOrigin({ protocol: 'https:', hostname: 'example.com' })).toBe(false);
    expect(isLanOrigin({ protocol: 'http:', hostname: 'example.com' })).toBe(false);
    expect(isLanOrigin({ protocol: 'http:', hostname: 'example.com', port: '8787' })).toBe(true);
    expect(isLanOrigin({ protocol: 'https:', hostname: 'example.com', port: '8787' })).toBe(false);
    expect(isLanOrigin({ protocol: 'https:', hostname: '192.168.3.182' })).toBe(false);
  });

  it('accepts localhost and private IPv4 http origins', () => {
    expect(isLanOrigin({ protocol: 'http:', hostname: 'localhost' })).toBe(true);
    expect(isLanOrigin({ protocol: 'http:', hostname: '127.0.0.1' })).toBe(true);
    expect(isLanOrigin({ protocol: 'http:', hostname: '192.168.3.182' })).toBe(true);
    expect(isLanOrigin({ protocol: 'http:', hostname: '10.1.2.3' })).toBe(true);
    expect(isLanOrigin({ protocol: 'http:', hostname: '172.16.0.1' })).toBe(true);
    expect(isLanOrigin({ protocol: 'http:', hostname: '172.31.255.254' })).toBe(true);
  });

  it('accepts non-private IPv4 only on the LAN port', () => {
    expect(isLanOrigin({ protocol: 'http:', hostname: '172.32.0.1' })).toBe(false);
    expect(isLanOrigin({ protocol: 'http:', hostname: '172.15.0.1' })).toBe(false);
    expect(isLanOrigin({ protocol: 'http:', hostname: '30.113.2.228' })).toBe(false);
    expect(isLanOrigin({ protocol: 'http:', hostname: '30.113.2.228', port: '8787' })).toBe(true);
    expect(isLanOrigin({ protocol: 'http:', hostname: 'macbook.local' })).toBe(true);
  });
});
