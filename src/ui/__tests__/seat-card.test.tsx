import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { PublicPlayer } from '../../core/types';
import { SeatCard } from '../components/SeatCard';

const player: PublicPlayer = {
  seat: 1,
  name: '阿福',
  handCount: 3,
  table: [
    { cardId: 'boat_01', type: 'boat', color: 'deepBlue' },
    { cardId: 'boat_02', type: 'boat', color: 'lightBlue' },
  ],
  revealedHand: null,
  score: 4,
  connected: true,
  protected: false,
};

describe('SeatCard table affordance', () => {
  it('shows a visible table hint only when the table is openable', () => {
    const clickable = renderToStaticMarkup(
      <SeatCard player={player} isTurn={false} onOpenTable={() => {}} />,
    );
    expect(clickable).toContain('桌面 ›');
    expect(clickable).toContain('role="button"');

    const plain = renderToStaticMarkup(<SeatCard player={player} isTurn={false} />);
    expect(plain).not.toContain('桌面 ›');
    expect(plain).not.toContain('role="button"');
  });
});
