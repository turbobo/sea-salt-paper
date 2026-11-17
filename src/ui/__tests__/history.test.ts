import { describe, expect, it } from 'vitest';
import { addHistoryEntry, type HistoryEntry } from '../history';

function entry(id: string): HistoryEntry {
  return {
    id,
    time: Number(id),
    players: [
      { name: '你', score: 30 },
      { name: '阿福', score: 20 },
    ],
    winnerName: '你',
  };
}

describe('history entries', () => {
  it('prepends new entries and keeps the newest first', () => {
    const list = addHistoryEntry([entry('2'), entry('1')], entry('3'));
    expect(list.map((item) => item.id)).toEqual(['3', '2', '1']);
  });

  it('caps the list at 20 entries', () => {
    let list: HistoryEntry[] = [];
    for (let index = 1; index <= 25; index += 1) {
      list = addHistoryEntry(list, entry(String(index)));
    }
    expect(list).toHaveLength(20);
    expect(list[0]?.id).toBe('25');
    expect(list[19]?.id).toBe('6');
  });
});
