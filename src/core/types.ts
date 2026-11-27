import type { CardColor, CardRef, CardType, GameRules } from './cards';
import type { ScoreBreakdown } from './scoring';

export type Phase =
  | 'turn-draw'
  | 'turn-choice'
  | 'turn-action'
  | 'pending-crab'
  | 'pending-lobster'
  | 'pending-rodeo'
  | 'pending-angelfish'
  | 'pending-steal'
  | 'round-end'
  | 'game-over';

export type DeclareMode = 'stop' | 'last-chance';

export interface PlayerState {
  seat: number;
  name: string;
  hand: CardRef[];
  table: CardRef[];
  /** 扩展版桌面展示分组；基础版可不填，按两张一组推导。 */
  tableGroups?: string[][];
  score: number;
  connected: boolean;
  revealed: boolean;
  protected: boolean;
  jellyfishLocked?: boolean;
  starfishTrios?: number;
  coralShells?: number;
}

export type PepperEventId =
  | 'hermit-crab'
  | 'sunfish'
  | 'water-rodeo'
  | 'dance-shells'
  | 'kraken'
  | 'tornado'
  | 'dance-mermaids'
  | 'treasure-chest'
  | 'diodon-fish'
  | 'angelfish'
  | 'dolphins'
  | 'coral-reef';

export interface PepperState {
  active: PepperEventId | null;
  deck: PepperEventId[];
  discard: PepperEventId[];
  /** 按座位保存的事件卡，最多一张。 */
  owners: Array<PepperEventId | null>;
  pendingChoice: { seat: number; options: PepperEventId[] } | null;
  lastAward?: { eventId: PepperEventId; seat: number | null } | null;
}

export interface PendingCrab {
  seat: number;
  pileIndex: 0 | 1 | null;
  /** Hermit Crab: 需要从两个弃牌堆各取一张。 */
  bothPiles?: boolean;
  pickedFirst?: boolean;
  /** Hermit Crab: 第一张来自哪一堆，第二张只能选另一堆。 */
  firstPile?: 0 | 1;
}

export interface PendingLobster {
  seat: number;
  options: CardRef[];
}

export interface PendingSteal {
  thiefSeat: number;
  victimSeat: number;
  stage: 'arrange' | 'choose';
  /** 原手牌索引的排列；只传索引，不传 cardId/牌面。 */
  order: number[];
  /** 每次有效换位 +1；用于对手端动画与“已换 N 次”展示。 */
  orderVersion: number;
  selectedSlot: number | null;
  deadlineAt: number;
  reveal: 'veil' | 'open';
}

export interface PendingRodeo {
  seat: number;
  kind: 'swap' | 'steal-pair';
  targetSeat?: number;
  /** Water Rodeo 交换：对手手牌（仅对发起者可见）。 */
  targetHand?: CardRef[];
  /** Water Rodeo 鲨鱼对：对手桌面上可夺取的两张组。 */
  groups?: CardRef[][];
  /** 兼容旧字段。 */
  options?: CardRef[];
  targetTableGroup?: CardRef[];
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
  type: 'fish-draw' | 'steal' | 'crab-take' | 'lobster-take' | 'dolphin-draw' | 'rodeo-swap';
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
  rules?: GameRules;
  pepper?: PepperState | null;
  phase: Phase;
  deck: CardRef[];
  discards: [CardRef[], CardRef[]];
  players: PlayerState[];
  currentSeat: number;
  extraTurns: number;
  rngState: number;
  drawnChoices: CardRef[] | null;
  pendingCrab: PendingCrab | null;
  pendingLobster?: PendingLobster | null;
  pendingRodeo?: PendingRodeo | null;
  pendingSteal?: PendingSteal | null;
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

export type DuoKind =
  | 'crab'
  | 'boat'
  | 'fish'
  | 'shark-swimmer'
  | 'jellyfish-swimmer'
  | 'lobster-crab'
  | 'swimmer-pair'
  | 'shark-pair'
  | 'starfish-trio';

export type PublicPlayEffect =
  | 'crab'
  | 'crab-empty'
  | 'crab-hermit'
  | 'boat'
  | 'boat-no-extra'
  | 'fish'
  | 'fish-empty'
  | 'fish-sunfish'
  | 'steal-ritual'
  | 'steal'
  | 'steal-none'
  | 'jellyfish'
  | 'lobster'
  | 'starfish'
  | 'water-rodeo';

export interface PublicPlayEvent {
  id: number;
  seat: number;
  cards: CardRef[];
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
  | 'play-trio'
  | 'lobster-pick'
  | 'pepper-keep'
  | 'coral-shell'
  | 'angelfish-take'
  | 'rodeo-swap'
  | 'rodeo-steal'
  | 'dolphin-draw'
  | 'steal-result'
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
  | { kind: 'play-trio'; cardIds: [string, string, string] }
  | { kind: 'lobster-pick'; cardId: string }
  | { kind: 'pepper-keep'; eventId: PepperEventId }
  | { kind: 'coral-shell'; cardId: string }
  | { kind: 'rodeo-swap'; cardId: string; targetCardId: string }
  | { kind: 'rodeo-steal'; groupIndex: number }
  | { kind: 'angelfish-take'; pile: 0 | 1 }
  | { kind: 'steal-preview'; seat: number; order: number[] }
  | { kind: 'steal-ready'; seat: number; order: number[] }
  | { kind: 'steal-pick'; seat: number; slot: number }
  | { kind: 'steal-confirm'; seat: number; slot: number }
  | { kind: 'steal-emote'; seat: number; emoji: string }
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
  tableGroups?: string[][];
  revealedHand: CardRef[] | null;
  score: number;
  connected: boolean;
  protected: boolean;
  jellyfishLocked?: boolean;
  starfishTrios?: number;
  coralShells?: number;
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
  pendingLobsterSeat?: number | null;
  pendingRodeoSeat?: number | null;
  pendingSteal?: {
    thiefSeat: number;
    victimSeat: number;
    stage: 'arrange' | 'choose';
    order: number[];
    orderVersion: number;
    selectedSlot: number | null;
    deadlineAt: number;
    reveal: 'veil' | 'open';
  } | null;
  roundResult: RoundResult | null;
  readySeats: number[];
  winnerSeat: number | null;
  playEvent: PublicPlayEvent | null;
  autoPlay: AutoPlayNotice | null;
  publicPick: PublicPickNotice | null;
  eventLog: GameLogEntry[];
  starterReveal: StarterReveal | null;
  emojiEvent: EmojiEvent | null;
  rules?: GameRules;
  pepper?: PepperState | null;
}

export type ActionKind =
  | 'draw-deck'
  | 'take-discard'
  | 'choose-keep'
  | 'play-duo'
  | 'crab-open'
  | 'crab-pick'
  | 'play-trio'
  | 'lobster-pick'
  | 'pepper-keep'
  | 'coral-shell'
  | 'rodeo-swap'
  | 'rodeo-steal'
  | 'angelfish-take'
  | 'steal-preview'
  | 'steal-ready'
  | 'steal-pick'
  | 'steal-confirm'
  | 'steal-emote'
  | 'steal-result'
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
  crab?: PendingCrab | null;
  lobsterOptions?: CardRef[] | null;
  rodeoOptions?: PendingRodeo | null;
  stealHand?: CardRef[] | null;
  pepperChoice?: { seat: number; options: PepperEventId[] } | null;
  lastEffect: LastEffect | null;
  privateEvents: PrivateStealEvent[];
}

export interface ScoreLine {
  type: CardType;
  count: number;
  color: CardColor;
}
