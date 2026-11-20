import { readEntryQuery } from './entry-query';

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
