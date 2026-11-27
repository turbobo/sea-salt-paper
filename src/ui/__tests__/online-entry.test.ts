import { describe, expect, it } from 'vitest';
import {
  readOnlineEntryAction,
  readOnlineHostHint,
  readOnlineProviderHint,
} from '../online-entry';

describe('online entry action', () => {
  it('detects create from search or hash query', () => {
    expect(readOnlineEntryAction('?create=1', '#/online')).toBe('create');
    expect(readOnlineEntryAction('', '#/online?create=1')).toBe('create');
  });

  it('detects join only with a 6-digit code', () => {
    expect(readOnlineEntryAction('', '#/online?join=1&code=123456')).toBe('join');
    expect(readOnlineEntryAction('?join=1&code=123456', '#/online')).toBe('join');
    expect(readOnlineEntryAction('?join=1&code=12345', '#/online')).toBeNull();
  });

  it('does not auto-join from an invite code alone', () => {
    expect(readOnlineEntryAction('', '#/online?code=123456')).toBeNull();
  });

  it('returns null for empty or malformed input', () => {
    expect(readOnlineEntryAction('', '#/online')).toBeNull();
    expect(readOnlineEntryAction('?create=0', '#/online')).toBeNull();
  });
});

describe('online provider hint', () => {
  it('reads provider from search or hash query', () => {
    expect(readOnlineProviderHint('?provider=tencent', '#/online')).toBe(
      'tencent',
    );
    expect(readOnlineProviderHint('', '#/online?provider=goeasy')).toBe('goeasy');
  });

  it('ignores unknown providers', () => {
    expect(readOnlineProviderHint('?provider=other', '#/online')).toBeNull();
    expect(readOnlineProviderHint('', '')).toBeNull();
  });
});

describe('online host hint', () => {
  it('reads a valid Tencent host id from search or hash query', () => {
    expect(readOnlineHostHint('?host=seasp-h-123456', '#/online')).toBe(
      'seasp-h-123456',
    );
    expect(readOnlineHostHint('', '#/online?host=seasp-h-654321')).toBe(
      'seasp-h-654321',
    );
  });

  it('ignores malformed host ids', () => {
    expect(readOnlineHostHint('?host=evil', '#/online')).toBeNull();
    expect(readOnlineHostHint('?host=seasp-h-12', '#/online')).toBeNull();
    expect(readOnlineHostHint('', '')).toBeNull();
  });
});