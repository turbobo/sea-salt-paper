export interface EntryQuery {
  create: boolean;
  code: string | null;
  autoJoin: boolean;
  access: 'password' | null;
}

export function readEntryQuery(search: string, hash: string): EntryQuery {
  try {
    const searchParams = new URLSearchParams(search);
    const hashQueryIndex = hash.indexOf('?');
    const hashParams =
      hashQueryIndex >= 0 ? new URLSearchParams(hash.slice(hashQueryIndex + 1)) : null;
    const get = (key: string) => searchParams.get(key) ?? hashParams?.get(key) ?? null;
    const rawCode = get('code') ?? '';
    const code = /^\d{6}$/.test(rawCode) ? rawCode : null;
    return {
      create: get('create') === '1',
      code,
      autoJoin: Boolean(code) && get('join') === '1',
      access: get('access') === 'password' ? 'password' : null,
    };
  } catch (error) {
    return { create: false, code: null, autoJoin: false, access: null };
  }
}