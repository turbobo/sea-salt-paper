import type { PublicPlayer } from '../core/types';
import type { CardRef } from '../core/cards';

export function getTableCardGroups(player: Pick<PublicPlayer, 'table' | 'tableGroups'>): CardRef[][] {
  const remaining = new Map(player.table.map((card) => [card.cardId, card]));
  const groups: CardRef[][] = [];
  for (const ids of player.tableGroups ?? []) {
    const group: CardRef[] = [];
    for (const id of ids) {
      const card = remaining.get(id);
      if (card) {
        group.push(card);
        remaining.delete(id);
      }
    }
    if (group.length > 0) groups.push(group);
  }
  const ungrouped = [...remaining.values()];
  for (let index = 0; index < ungrouped.length; index += 2) {
    groups.push(ungrouped.slice(index, index + 2));
  }
  return groups;
}
