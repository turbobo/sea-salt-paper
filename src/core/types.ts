import type { CardColor, CardRef, CardType } from './cards';
import type { ScoreBreakdown } from './scoring';

export type Phase =
  | 'turn-draw'
  | 'turn-choice'
  | 'turn-action'
  | 'pending-crab'
  | 'round-end'
  | 'game-over';

export type DeclareMode = 'stop' | 'last-chance';

export interface PlayerState {
  seat: number;
  name: string;
  hand: CardRef[];
  table: CardRef[];
  score: number;
  connected: boolean;
  revealed: boolean;
  protected: boolean;
}

export interface PendingCrab {
  seat: number;
  pileIndex: 0 | 1 | null;
}

export interface LastChanceState {
  declarerSeat: number;
  pendingSeats: number[];
}

export interface RoundEntry {
  seat: number;
  name: string;
  cardPoints: number;
  colorBonus: number;
  total: number;
  breakdown: ScoreBreakdown;
  scoreBefore: number;
  scoreAfter: number;
}

export type RoundEndReason = 'stop' | 'last-chance' | 'deck-empty';

export interface RoundResult {
  round: number;
  reason: RoundEndReason;
  enderSeat: number;
  entries: RoundEntry[];
}

export interface LastEffect {
  type: 'fish-draw' | 'steal' | 'crab-take';
  seat: number;
  card: CardRef;
  fromSeat?: number;
}

export interface PrivateStealEvent {
  id: number;
  round: number;
  actorSeat: number;
  victimSeat: number;
  card: CardRef;
}

export interface GameState {
  round: number;
  phase: Phase;
  deck: CardRef[];
  discards: [CardRef[], CardRef[]];
  players: PlayerState[];
  currentSeat: number;
  extraTurns: number;
  rngState: number;
  drawnChoices: CardRef[] | null;
  pendingCrab: PendingCrab | null;
  declared: { seat: number; mode: DeclareMode } | null;
  lastChance: LastChanceState | null;
  roundResult: RoundResult | null;
  readySeats?: number[];
  winnerSeat: number | null;
  lastEffect: LastEffect | null;
  /** 仅按座位下发的私密事件；公开状态会剔除。 */
  privateEvents?: PrivateStealEvent[];
  playEvent: PublicPlayEvent | null;
  playEventSeq: number;
  autoPlay: AutoPlayNotice | null;
  publicPick: PublicPickNotice | null;
  eventLog: GameLogEntry[];
  starterReveal: StarterReveal | null;
  emojiEvent: EmojiEvent | null;
}

export type DuoKind = 'crab' | 'boat' | 'fish' | 'shark-swimmer';

export type PublicPlayEffect =
  | 'crab'
  | 'crab-empty'
  | 'boat'
  | 'boat-no-extra'
  | 'fish'
  | 'fish-empty'
  | 'steal'
  | 'steal-none';

export interface PublicPlayEvent {
  id: number;
  seat: number;
  cards: [CardRef, CardRef];
  duo: DuoKind;
  effect: PublicPlayEffect;
  targetSeat?: number;
}

export interface AutoPlayNotice {
  id: number;
  seat: number;
}

export interface PublicPickNotice {
  id: number;
  seat: number;
  pile: 0 | 1;
  /** 取到原公开顶牌（或该堆唯一一张）时公开牌面；取深处牌时为 undefined */
  card?: CardRef;
}

export interface StarterReveal {
  seat: number;
  color: CardColor;
}

export interface EmojiEvent {
  id: number;
  seat: number;
  emoji: string;
}

export type GameLogKind =
  | 'take-discard'
  | 'draw-deck'
  | 'discard'
  | 'crab-pick'
  | 'play-duo'
  | 'declare'
  | 'auto-play';

export interface GameLogEntry {
  id: number;
  round: number;
  kind: GameLogKind;
  seat: number;
  card?: CardRef;
  pile?: 0 | 1;
  count?: number;
  duo?: DuoKind;
  effect?: PublicPlayEffect;
  targetSeat?: number;
  mode?: DeclareMode;
}

export type Action =
  | { kind: 'draw-deck' }
  | { kind: 'take-discard'; pile: 0 | 1 }
  | { kind: 'choose-keep'; cardId: string; pile: 0 | 1 }
  | { kind: 'play-duo'; cardIds: [string, string]; targetSeat?: number }
  | { kind: 'crab-open'; pile: 0 | 1 }
  | { kind: 'crab-pick'; cardId: string }
  | { kind: 'declare'; mode: DeclareMode }
  | { kind: 'send-emoji'; emoji: string }
  | { kind: 'ready'; seat: number }
  | { kind: 'confirm-starter' }
  | { kind: 'end-turn' }
  | { kind: 'next-round'; force?: boolean };

export interface ReduceResult {
  state: GameState;
  error?: string;
}

export interface PublicPlayer {
  seat: number;
  name: string;
  handCount: number;
  table: CardRef[];
  revealedHand: CardRef[] | null;
  score: number;
  connected: boolean;
  protected: boolean;
}

export interface PublicState {
  round: number;
  phase: Phase;
  currentSeat: number;
  deckCount: number;
  discards: [CardRef | null, CardRef | null];
  discardCounts: [number, number];
  players: PublicPlayer[];
  declared: { seat: number; mode: DeclareMode } | null;
  lastChancePendingSeats: number[];
  pendingCrabSeat: number | null;
  roundResult: RoundResult | null;
  readySeats: number[];
  winnerSeat: number | null;
  playEvent: PublicPlayEvent | null;
  autoPlay: AutoPlayNotice | null;
  publicPick: PublicPickNotice | null;
  eventLog: GameLogEntry[];
  starterReveal: StarterReveal | null;
  emojiEvent: EmojiEvent | null;
}

export type ActionKind =
  | 'draw-deck'
  | 'take-discard'
  | 'choose-keep'
  | 'play-duo'
  | 'crab-open'
  | 'crab-pick'
  | 'declare'
  | 'end-turn'
  | 'send-emoji'
  | 'ready'
  | 'confirm-starter'
  | 'next-round';

export interface PrivateState {
  seat: number;
  hand: CardRef[];
  legalActions: ActionKind[];
  drawnChoices: CardRef[] | null;
  crabOptions: CardRef[] | null;
  lastEffect: LastEffect | null;
  privateEvents: PrivateStealEvent[];
}

export interface ScoreLine {
  type: CardType;
  count: number;
  color: CardColor;
}
