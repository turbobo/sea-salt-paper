import { describe, expect, it } from 'vitest';
import {
  DECLARE_THRESHOLD,
  DEMO_HAND,
  DEMO_PAIRS,
  DEMO_PHASES,
  DEMO_PILES,
  DEMO_SCORE,
  DEMO_SEATS,
  getPhaseView,
  seatTurnId,
} from '../game-table-demo';

describe('game table demo data', () => {
  it('provides a complete demo state', () => {
    expect(DEMO_SEATS).toHaveLength(3);
    expect(DEMO_HAND).toHaveLength(5);
    expect(DEMO_PAIRS).toHaveLength(2);
    expect(DEMO_PILES).toHaveLength(2);
    expect(DEMO_PHASES).toHaveLength(4);
  });

  it('shows the shown seat with revealed cards', () => {
    const shown = DEMO_SEATS.find((seat) => seat.status === 'shown');
    expect(shown).toBeTruthy();
    expect(shown?.shownHand?.length).toBeGreaterThan(0);
  });

  it('drives actions from the phase', () => {
    expect(getPhaseView('my-turn').primaryAction).toBe('draw');
    expect(getPhaseView('my-turn').canDeclare).toBe(DEMO_SCORE >= DECLARE_THRESHOLD);
    expect(getPhaseView('waiting').primaryAction).toBe('wait');
    expect(getPhaseView('opponent-shown').turnText).toContain('已摊牌');
    expect(getPhaseView('last-chance').primaryAction).toBe('end-last-chance');
  });

  it('assigns the turn to the acting seat only while waiting', () => {
    expect(seatTurnId('my-turn')).toBeNull();
    expect(seatTurnId('waiting')).toBe('dazhuang');
    expect(seatTurnId('opponent-shown')).toBe('dazhuang');
    expect(seatTurnId('last-chance')).toBeNull();
  });
});
