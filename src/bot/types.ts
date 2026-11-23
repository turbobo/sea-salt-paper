import type { CardRef } from '../core/cards';
import type { ActionKind, DeclareMode, Phase } from '../core/types';

export type BotLevel = 'easy' | 'normal' | 'hard';

export interface BotPlayerObservation {
  seat: number;
  name: string;
  handCount: number;
  table: CardRef[];
  revealedHand: CardRef[] | null;
  score: number;
  protected: boolean;
}

export interface BotDiscardObservation {
  top: CardRef | null;
  count: number;
}

/**
 * 电脑能看到的全部信息：公开桌面 + 自己的私密手牌。
 * 不包含牌库顺序、其他玩家手牌或其他人的二选一候选。
 */
export interface BotObservation {
  seat: number;
  round: number;
  phase: Phase;
  targetScore: number;
  deckCount: number;
  discards: [BotDiscardObservation, BotDiscardObservation];
  hand: CardRef[];
  table: CardRef[];
  score: number;
  players: BotPlayerObservation[];
  legalActions: ActionKind[];
  drawnChoices: CardRef[] | null;
  crabOptions: CardRef[] | null;
  /** 本局公开出现过的牌：桌面、弃牌记录、公开顶牌、摊牌手牌 */
  seenCards: CardRef[];
  declared: { seat: number; mode: DeclareMode } | null;
  lastChancePendingSeats: number[];
}
