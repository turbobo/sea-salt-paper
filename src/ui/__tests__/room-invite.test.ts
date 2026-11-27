import { describe, expect, it } from 'vitest';
import { buildRoomInviteUrl } from '../room-invite';

describe('room invite url', () => {
  it('clears old query and hash while preserving the deployment path', () => {
    expect(
      buildRoomInviteUrl(
        'https://example.com/app/index.html?old=1#/online',
        'online',
        '482598',
        { autoJoin: true },
      ),
    ).toBe('https://example.com/app/index.html?code=482598&join=1#/online');
  });

  it('creates a password link without a join flag or plaintext password', () => {
    const url = buildRoomInviteUrl(
      'https://example.com/?code=old#/online',
      'online',
      '482598',
      { access: 'password' },
    );
    expect(url).toBe('https://example.com/?code=482598&access=password#/online');
    expect(url).not.toContain('1234');
  });

  it('keeps the LAN origin used by the host', () => {
    expect(
      buildRoomInviteUrl('http://192.168.1.5:8787', 'lan', '482598', {
        autoJoin: true,
      }),
    ).toBe('http://192.168.1.5:8787/?code=482598&join=1#/lan');
  });

  it('supports the hash route in the hash query format', () => {
    expect(
      buildRoomInviteUrl('https://example.com/sub/#/lan?old=1', 'lan', '482598', {
        autoJoin: true,
      }),
    ).toBe('https://example.com/sub/?code=482598&join=1#/lan');
  });

  it('keeps the selected online provider in the invite', () => {
    expect(
      buildRoomInviteUrl('https://example.com/', 'online', '482598', {
        autoJoin: true,
        provider: 'tencent',
      }),
    ).toBe(
      'https://example.com/?code=482598&join=1&provider=tencent#/online',
    );
  });

  it('adds the Tencent host id for direct guest routing', () => {
    expect(
      buildRoomInviteUrl('https://example.com/', 'online', '482598', {
        autoJoin: true,
        provider: 'tencent',
        host: 'seasp-h-482598',
      }),
    ).toBe(
      'https://example.com/?code=482598&join=1&provider=tencent&host=seasp-h-482598#/online',
    );
  });
});