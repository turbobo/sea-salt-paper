export type OnlineEntryAction = 'create' | 'join' | null;

export function readOnlineEntryAction(search: string, hash: string): OnlineEntryAction {
  try {
    const searchParams = new URLSearchParams(search);
    const hashQueryIndex = hash.indexOf('?');
    const hashParams =
      hashQueryIndex >= 0 ? new URLSearchParams(hash.slice(hashQueryIndex + 1)) : null;
    const get = (key: string) => searchParams.get(key) ?? hashParams?.get(key) ?? null;
    if (get('create') === '1') {
      return 'create';
    }
    const code = get('code');
    if (get('join') === '1' && code && code.length === 6) {
      return 'join';
    }
  } catch (error) {
    return null;
  }
  return null;
}