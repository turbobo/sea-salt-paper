import { readEntryQuery } from './entry-query';
import type { OnlineProvider } from '../net/online-transport';

export type OnlineEntryAction = 'create' | 'join' | null;

export function readOnlineEntryAction(search: string, hash: string): OnlineEntryAction {
  const query = readEntryQuery(search, hash);
  if (query.create) {
    return 'create';
  }
  if (query.autoJoin) {
    return 'join';
  }
  return null;
}

export function readOnlineProviderHint(
  search: string,
  hash: string,
): OnlineProvider | null {
  try {
    const searchParams = new URLSearchParams(search);
    const hashQueryIndex = hash.indexOf('?');
    const hashParams =
      hashQueryIndex >= 0 ? new URLSearchParams(hash.slice(hashQueryIndex + 1)) : null;
    const value = searchParams.get('provider') ?? hashParams?.get('provider');
    return value === 'leancloud' || value === 'goeasy' ? value : null;
  } catch (error) {
    return null;
  }
}
