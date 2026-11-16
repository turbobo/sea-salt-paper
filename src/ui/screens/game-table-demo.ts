import type { CardColor, CardType } from '../../core/cards';

export type DemoPhase = 'my-turn' | 'waiting' | 'opponent-shown' | 'last-chance';

export interface DemoPhaseMeta {
  id: DemoPhase;
  label: string;
}

export const DEMO_PHASES: DemoPhaseMeta[] = [
  { id: 'my-turn', label: '我的回合' },
  { id: 'waiting', label: '等待对手' },
  { id: 'opponent-shown', label: '对手已摊牌' },
  { id: 'last-chance', label: '最后机会' },
];

export interface DemoCard {
  type: CardType;
  color: CardColor;
  num: string;
}

export type SeatStatus = 'idle' | 'turn' | 'shown';

export interface DemoSeat {
  id: string;
  name: string;
  score: number;
  handCount: number;
  status: SeatStatus;
  shownHand?: DemoCard[];
}

export const DEMO_SEATS: DemoSeat[] = [
  { id: 'afu', name: '阿福', score: 12, handCount: 4, status: 'idle' },
  {
    id: 'xiaomei',
    name: '小美',
    score: 9,
    handCount: 3,
    status: 'shown',
    shownHand: [
      { type: 'fish', color: 'yellow', num: '02/07' },
      { type: 'crab', color: 'deepBlue', num: '01/09' },
    ],
  },
  { id: 'dazhuang', name: '大壮', score: 6, handCount: 5, status: 'idle' },
];

export const DEMO_HAND: DemoCard[] = [
  { type: 'shell', color: 'lightOrange', num: '03/06' },
  { type: 'shell', color: 'lightOrange', num: '05/06' },
  { type: 'mermaid', color: 'white', num: '02/04' },
  { type: 'fish', color: 'yellow', num: '02/07' },
  { type: 'octopus', color: 'purple', num: '02/05' },
];

export const DEMO_PAIRS: DemoCard[][] = [
  [
    { type: 'crab', color: 'deepBlue', num: '' },
    { type: 'crab', color: 'deepBlue', num: '' },
  ],
  [
    { type: 'fish', color: 'yellow', num: '' },
    { type: 'fish', color: 'yellow', num: '' },
  ],
];

export const DEMO_PILES: DemoCard[] = [
  { type: 'shell', color: 'lightOrange', num: '' },
  { type: 'octopus', color: 'purple', num: '' },
];

export const DEMO_DECK_COUNT = 23;
export const DEMO_SCORE = 8;
export const DEMO_COLOR_BONUS = 3;
export const DECLARE_THRESHOLD = 7;

export interface DemoLogEntry {
  actor: string;
  text: string;
}

export const DEMO_JOURNAL: DemoLogEntry[] = [
  { actor: '你', text: '抽 2 选 1，留下「贝壳」' },
  { actor: '小美', text: '打出 鱼×2，抽了 1 张' },
  { actor: '阿福', text: '打出 螃蟹×2，翻看弃牌堆①' },
  { actor: '小美', text: '宣言 LAST CHANCE（已摊牌）' },
  { actor: '—', text: '第 2 轮开始' },
];

export interface PhaseView {
  turnText: string;
  waitingFor: string | null;
  canDeclare: boolean;
  primaryAction: 'draw' | 'wait' | 'end-last-chance';
}

export function getPhaseView(phase: DemoPhase): PhaseView {
  switch (phase) {
    case 'my-turn':
      return {
        turnText: '你的回合 · 拿一张牌',
        waitingFor: null,
        canDeclare: DEMO_SCORE >= DECLARE_THRESHOLD,
        primaryAction: 'draw',
      };
    case 'waiting':
      return {
        turnText: '等待大壮行动',
        waitingFor: '大壮',
        canDeclare: false,
        primaryAction: 'wait',
      };
    case 'opponent-shown':
      return {
        turnText: '小美已摊牌 · 等待大壮行动',
        waitingFor: '大壮',
        canDeclare: false,
        primaryAction: 'wait',
      };
    case 'last-chance':
      return {
        turnText: 'LAST CHANCE · 你的最后一个回合',
        waitingFor: null,
        canDeclare: false,
        primaryAction: 'end-last-chance',
      };
  }
}

export function seatTurnId(phase: DemoPhase): string | null {
  if (phase === 'waiting' || phase === 'opponent-shown') {
    return 'dazhuang';
  }
  return null;
}
