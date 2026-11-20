import { describe, expect, it } from 'vitest';
import { readEntryQuery } from '../entry-query';

describe('entry query', () => {
  it('reads create, code and auto-join from search or hash', () => {
    expect(readEntryQuery('?create=1', '#/online')).toEqual({
      create: true,
      code: null,
      autoJoin: false,
      access: null,
    });
    expect(readEntryQuery('?code=123456&join=1', '#/online')).toEqual({
      create: false,
      code: '123456',
      autoJoin: true,
      access: null,
    });
    expect(readEntryQuery('', '#/online?code=123456&join=1')).toEqual({
      create: false,
      code: '123456',
      autoJoin: true,
      access: null,
    });
  });

  it('requires a six-digit code for prefill and auto-join', () => {
    expect(readEntryQuery('?code=12345&join=1', '#/online')).toMatchObject({
      code: null,
      autoJoin: false,
    });
    expect(readEntryQuery('?code=123456', '#/online')).toMatchObject({
      code: '123456',
      autoJoin: false,
    });
  });

  it('detects password invite links without auto-joining', () => {
    expect(readEntryQuery('?code=123456&access=password', '#/online')).toEqual({
      create: false,
      code: '123456',
      autoJoin: false,
      access: 'password',
    });
  });

  it('falls back safely for malformed input', () => {
    expect(readEntryQuery('', '')).toEqual({
      create: false,
      code: null,
      autoJoin: false,
      access: null,
    });
  });
});