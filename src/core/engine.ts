import { CARDS, type CardRef, type CardType } from './cards';
import { isValidAction } from './action-validation';
import { createRng, pickIndex, shuffle, type RngBox } from './rng';
import { scoreCards } from './scoring';
import { getStarterColor } from './starter';
import type {
  Action,
  ActionKind,
  DuoKind,
  GameLogEntry,
  GameState,
  PlayerState,
  ReduceResult,
  RoundEntry,
  RoundEndReason,
} from './types';

const MAX_LOG_ENTRIES = 200;
const MAX_PRIVATE_EVENTS = 60;

const TARGET_SCORES: Record<number, number> = { 2: 40, 3: 35, 4: 30 };
const DECLARE_THRESHOLD = 7;

export interface CreateGameOptions {
  names: string[];
  seed: number;
  starterSeat?: number;
}

export function getTargetScore(playerCount: number): number {
  return TARGET_SCORES[playerCount] ?? 40;
}

function requirePlayer(state: GameState, seat: number): PlayerState {
  const player = state.players[seat];
  if (!player) {
    throw new Error(`player ${seat} not found`);
  }
  return player;
}

function clonePlayers(players: PlayerState[]): PlayerState[] {
  return players.map((player) => ({
    ...player,
    hand: [...player.hand],
    table: [...player.table],
  }));
}

function cloneState(state: GameState): GameState {
  return {
    ...state,
    deck: [...state.deck],
    discards: [[...state.discards[0]], [...state.discards[1]]],
    players: clonePlayers(state.players),
    drawnChoices: state.drawnChoices ? [...state.drawnChoices] : null,
    pendingCrab: state.pendingCrab ? { ...state.pendingCrab } : null,
    declared: state.declared ? { ...state.declared } : null,
    lastChance: state.lastChance
      ? {
          declarerSeat: state.lastChance.declarerSeat,
          pendingSeats: [...state.lastChance.pendingSeats],
        }
      : null,
    playEvent: state.playEvent
      ? { ...state.playEvent, cards: [...state.playEvent.cards] as [CardRef, CardRef] }
      : null,
    playEventSeq: state.playEventSeq ?? 0,
  };
}

function topOf(pile: CardRef[]): CardRef | null {
  return pile.length > 0 ? (pile[pile.length - 1] as CardRef) : null;
}

function cardPointsOf(player: PlayerState): number {
  return scoreCards([...player.hand, ...player.table]).cardPoints;
}

function getDuoKind(cards: readonly CardRef[]): DuoKind | null {
  const first = cards[0];
  const second = cards[1];
  if (!first || !second) {
    return null;
  }
  const types = [first.type, second.type].sort().join('+');
  if (types === 'crab+crab') {
    return 'crab';
  }
  if (types === 'boat+boat') {
    return 'boat';
  }
  if (types === 'fish+fish') {
    return 'fish';
  }
  if (types === 'shark+swimmer') {
    return 'shark-swimmer';
  }
  return null;
}

function hasAnyDuo(player: PlayerState): boolean {
  const counts: Partial<Record<CardType, number>> = {};
  for (const card of player.hand) {
    counts[card.type] = (counts[card.type] ?? 0) + 1;
  }
  return (
    (counts.crab ?? 0) >= 2 ||
    (counts.boat ?? 0) >= 2 ||
    (counts.fish ?? 0) >= 2 ||
    ((counts.shark ?? 0) >= 1 && (counts.swimmer ?? 0) >= 1)
  );
}

function isLastChanceSeat(state: GameState, seat: number): boolean {
  return Boolean(state.lastChance?.pendingSeats.includes(seat));
}

function checkFourMermaids(draft: GameState, seat: number): boolean {
  const player = requirePlayer(draft, seat);
  const count = [...player.hand, ...player.table].filter(
    (card) => card.type === 'mermaid',
  ).length;
  if (count >= 4) {
    // 美人鱼即时终局跳过轮末结算，先亮出所有手牌，终局页才能展示每人成绩与牌。
    for (const item of draft.players) {
      item.revealed = true;
    }
    draft.phase = 'game-over';
    draft.winnerSeat = seat;
    return true;
  }
  return false;
}

function finishRound(
  draft: GameState,
  reason: RoundEndReason,
  enderSeat: number,
): void {
  const sorted = draft.players.map((player) => ({
    player,
    breakdown: scoreCards([...player.hand, ...player.table]),
  }));

  const entries: RoundEntry[] = [];
  const declarerSeat = draft.declared?.seat ?? draft.currentSeat;
  const declarer = sorted.find((item) => item.player.seat === declarerSeat);
  const others = sorted.filter((item) => item.player.seat !== declarerSeat);
  const maxOther = others.reduce(
    (best, item) => Math.max(best, item.breakdown.cardPoints),
    0,
  );
  const declarerWins = declarer
    ? declarer.breakdown.cardPoints >= maxOther
    : false;

  for (const item of sorted) {
    const { player, breakdown } = item;
    let total = 0;
    if (reason === 'stop') {
      total = breakdown.cardPoints;
    } else if (reason === 'last-chance') {
      if (player.seat === declarerSeat) {
        total = declarerWins
          ? breakdown.cardPoints + breakdown.colorBonus
          : breakdown.colorBonus;
      } else {
        total = declarerWins ? breakdown.colorBonus : breakdown.cardPoints;
      }
    }
    const scoreBefore = player.score;
    player.score = scoreBefore + total;
    player.revealed = true;
    entries.push({
      seat: player.seat,
      name: player.name,
      cardPoints: reason === 'deck-empty' ? 0 : breakdown.cardPoints,
      colorBonus: reason === 'deck-empty' ? 0 : breakdown.colorBonus,
      total,
      breakdown,
      scoreBefore,
      scoreAfter: player.score,
    });
  }

  draft.roundResult = {
    round: draft.round,
    reason,
    enderSeat,
    entries,
  };
  draft.phase = 'round-end';
  draft.readySeats = [];
  draft.drawnChoices = null;
  draft.pendingCrab = null;
  draft.lastEffect = null;
  draft.lastChance = null;
  draft.playEvent = null;
  draft.publicPick = null;
  draft.emojiEvent = null;
}

function resetRound(draft: GameState, starterSeat: number, box: RngBox): void {
  const deck = shuffle(CARDS, box.rng);
  const discardA = deck.pop();
  const discardB = deck.pop();
  if (!discardA || !discardB) {
    throw new Error('not enough cards for discard piles');
  }
  draft.round += 1;
  draft.deck = deck;
  draft.discards = [[discardA], [discardB]];
  draft.currentSeat = starterSeat;
  draft.phase = 'turn-draw';
  draft.extraTurns = 0;
  draft.drawnChoices = null;
  draft.pendingCrab = null;
  draft.declared = null;
  draft.lastChance = null;
  draft.roundResult = null;
  draft.readySeats = [];
  draft.lastEffect = null;
  draft.playEvent = null;
  draft.publicPick = null;
  draft.starterReveal = null;
  draft.emojiEvent = null;
  draft.players = draft.players.map((player) => ({
    ...player,
    hand: [],
    table: [],
    revealed: false,
    protected: false,
  }));
}

export function createGame({ names, seed, starterSeat = 0 }: CreateGameOptions): GameState {
  if (names.length < 2 || names.length > 4) {
    throw new Error('game requires 2-4 players');
  }
  const box = createRng(seed);
  const deck = shuffle(CARDS, box.rng);
  const discardA = deck.pop();
  const discardB = deck.pop();
  if (!discardA || !discardB) {
    throw new Error('not enough cards for discard piles');
  }

  return {
    round: 1,
    phase: 'turn-draw',
    deck,
    discards: [[discardA], [discardB]],
    players: names.map((name, seat) => ({
      seat,
      name,
      hand: [],
      table: [],
      score: 0,
      connected: true,
      revealed: false,
      protected: false,
    })),
    currentSeat: starterSeat % names.length,
    extraTurns: 0,
    rngState: box.getState(),
    drawnChoices: null,
    pendingCrab: null,
    declared: null,
    lastChance: null,
    roundResult: null,
    readySeats: [],
    winnerSeat: null,
    lastEffect: null,
    privateEvents: [],
    playEvent: null,
    playEventSeq: 0,
    autoPlay: null,
    publicPick: null,
    eventLog: [],
    starterReveal: {
      seat: starterSeat % names.length,
      color: getStarterColor(starterSeat % names.length),
    },
    emojiEvent: null,
  };
}

function pushLog(
  draft: GameState,
  entry: Omit<GameLogEntry, 'id' | 'round'>,
): void {
  const log = draft.eventLog ?? [];
  const id = log.length > 0 ? (log[log.length - 1]?.id ?? 0) + 1 : 1;
  draft.eventLog = [...log, { id, round: draft.round, ...entry }].slice(-MAX_LOG_ENTRIES);
}

function applyAction(
  draft: GameState,
  action: Action,
  box: RngBox,
): { error?: string } {
  const current = requirePlayer(draft, draft.currentSeat);

  switch (action.kind) {
    case 'confirm-starter': {
      if (!draft.starterReveal) {
        return { error: 'starter already confirmed' };
      }
      if (draft.phase !== 'turn-draw') {
        return { error: 'starter is not pending' };
      }
      draft.starterReveal = null;
      return {};
    }

    case 'draw-deck': {
      const startExtraTurn = draft.phase === 'turn-action' && draft.extraTurns > 0;
      if (draft.phase !== 'turn-draw' && !startExtraTurn) {
        return { error: 'not in draw phase' };
      }
      if (draft.deck.length === 0) {
        return { error: 'deck is empty' };
      }
      if (startExtraTurn) {
        draft.extraTurns -= 1;
        draft.drawnChoices = null;
        draft.lastEffect = null;
      }
      const count = Math.min(2, draft.deck.length);
      const drawn = draft.deck.splice(draft.deck.length - count, count);
      pushLog(draft, { kind: 'draw-deck', seat: current.seat, count });
      if (count === 1) {
        const card = drawn[0];
        if (!card) {
          return { error: 'failed to draw' };
        }
        current.hand.push(card);
        draft.phase = 'turn-action';
        checkFourMermaids(draft, current.seat);
        return {};
      }
      draft.drawnChoices = drawn;
      draft.phase = 'turn-choice';
      return {};
    }

    case 'take-discard': {
      const startExtraTurn = draft.phase === 'turn-action' && draft.extraTurns > 0;
      if (draft.phase !== 'turn-draw' && !startExtraTurn) {
        return { error: 'not in draw phase' };
      }
      const pile = draft.discards[action.pile];
      const card = topOf(pile);
      if (!card) {
        return { error: 'discard pile is empty' };
      }
      if (startExtraTurn) {
        draft.extraTurns -= 1;
        draft.drawnChoices = null;
        draft.lastEffect = null;
      }
      pile.pop();
      current.hand.push(card);
      draft.phase = 'turn-action';
      pushLog(draft, { kind: 'take-discard', seat: current.seat, card, pile: action.pile });
      checkFourMermaids(draft, current.seat);
      return {};
    }

    case 'choose-keep': {
      if (draft.phase !== 'turn-choice' || !draft.drawnChoices) {
        return { error: 'not choosing a card' };
      }
      const keep = draft.drawnChoices.find((card) => card.cardId === action.cardId);
      const discard = draft.drawnChoices.find((card) => card.cardId !== action.cardId);
      if (!keep || !discard) {
        return { error: 'card not in drawn choices' };
      }
      let pile = action.pile;
      const emptyZero = draft.discards[0].length === 0;
      const emptyOne = draft.discards[1].length === 0;
      if (emptyZero && !emptyOne) {
        pile = 0;
      } else if (emptyOne && !emptyZero) {
        pile = 1;
      }
      current.hand.push(keep);
      draft.discards[pile].push(discard);
      draft.drawnChoices = null;
      draft.phase = 'turn-action';
      // 保留的那张来自牌库、保持私密；弃掉的那张进弃牌堆顶、公开记录。
      pushLog(draft, { kind: 'discard', seat: current.seat, card: discard, pile });
      checkFourMermaids(draft, current.seat);
      return {};
    }

    case 'play-duo': {
      if (draft.phase !== 'turn-action') {
        return { error: 'not in action phase' };
      }
      const [firstId, secondId] = action.cardIds;
      if (firstId === secondId) {
        return { error: 'duo requires two different cards' };
      }
      const first = current.hand.find((card) => card.cardId === firstId);
      const second = current.hand.find((card) => card.cardId === secondId);
      if (!first || !second) {
        return { error: 'cards not in hand' };
      }
      const duo = getDuoKind([first, second]);
      if (!duo) {
        return { error: 'cards do not form a duo' };
      }

      current.hand = current.hand.filter(
        (card) => card.cardId !== firstId && card.cardId !== secondId,
      );
      current.table.push(first, second);
      draft.lastEffect = null;

      const playEventSeq = (draft.playEventSeq ?? 0) + 1;
      draft.playEventSeq = playEventSeq;
      const playEventBase = {
        id: playEventSeq,
        seat: current.seat,
        cards: [first, second] as [CardRef, CardRef],
        duo,
      };

      if (duo === 'crab') {
        const noDiscards = draft.discards[0].length === 0 && draft.discards[1].length === 0;
        draft.playEvent = {
          ...playEventBase,
          effect: noDiscards ? 'crab-empty' : 'crab',
        };
        pushLog(draft, {
          kind: 'play-duo',
          seat: current.seat,
          duo,
          effect: draft.playEvent.effect,
        });
        if (noDiscards) {
          return {};
        }
        draft.phase = 'pending-crab';
        draft.pendingCrab = { seat: current.seat, pileIndex: null };
        return {};
      }
      if (duo === 'boat') {
        const extraTurnAllowed = draft.lastChance === null;
        draft.playEvent = {
          ...playEventBase,
          effect: extraTurnAllowed ? 'boat' : 'boat-no-extra',
        };
        pushLog(draft, {
          kind: 'play-duo',
          seat: current.seat,
          duo,
          effect: draft.playEvent.effect,
        });
        if (extraTurnAllowed) {
          draft.extraTurns += 1;
        }
        return {};
      }
      if (duo === 'fish') {
        const card = draft.deck.pop();
        draft.playEvent = {
          ...playEventBase,
          effect: card ? 'fish' : 'fish-empty',
        };
        // 抽到的牌面私密，日志只记动作与效果。
        pushLog(draft, {
          kind: 'play-duo',
          seat: current.seat,
          duo,
          effect: draft.playEvent.effect,
        });
        if (card) {
          current.hand.push(card);
          draft.lastEffect = { type: 'fish-draw', seat: current.seat, card };
          checkFourMermaids(draft, current.seat);
        }
        return {};
      }

      const targetSeat = findStealTarget(draft, current.seat, action.targetSeat);
      draft.playEvent = {
        ...playEventBase,
        effect: targetSeat === null ? 'steal-none' : 'steal',
        ...(targetSeat === null ? {} : { targetSeat }),
      };
      // 偷到的牌面私密，日志只记动作、效果与目标。
      pushLog(draft, {
        kind: 'play-duo',
        seat: current.seat,
        duo,
        effect: draft.playEvent.effect,
        ...(targetSeat === null ? {} : { targetSeat }),
      });
      if (targetSeat === null) {
        return {};
      }
      const target = requirePlayer(draft, targetSeat);
      const index = pickIndex(target.hand.length, box.rng);
      const stolen = target.hand.splice(index, 1)[0];
      if (stolen) {
        current.hand.push(stolen);
        draft.lastEffect = {
          type: 'steal',
          seat: current.seat,
          card: stolen,
          fromSeat: targetSeat,
        };
        draft.privateEvents = [
          ...(draft.privateEvents ?? []),
          {
            id: playEventSeq,
            round: draft.round,
            actorSeat: current.seat,
            victimSeat: targetSeat,
            card: stolen,
          },
        ].slice(-MAX_PRIVATE_EVENTS);
        checkFourMermaids(draft, current.seat);
      }
      return {};
    }

    case 'crab-open': {
      if (draft.phase !== 'pending-crab' || !draft.pendingCrab) {
        return { error: 'not resolving a crab duo' };
      }
      if (draft.pendingCrab.pileIndex !== null) {
        return { error: 'pile already opened' };
      }
      draft.pendingCrab.pileIndex = action.pile;
      if (draft.discards[action.pile].length === 0) {
        draft.pendingCrab = null;
        draft.phase = 'turn-action';
      }
      return {};
    }

    case 'crab-pick': {
      if (!draft.pendingCrab || draft.pendingCrab.pileIndex === null) {
        return { error: 'no opened discard pile' };
      }
      const pile = draft.discards[draft.pendingCrab.pileIndex];
      const index = pile.findIndex((card) => card.cardId === action.cardId);
      if (index < 0) {
        return { error: 'card not in opened pile' };
      }
      const pileIndex = draft.pendingCrab.pileIndex;
      // 取牌前该堆顶牌是公开信息；取到顶牌（或该堆唯一一张）时不得把公开牌面藏回去。
      const wasPublicTop = pile[pile.length - 1]?.cardId === action.cardId;
      const [card] = pile.splice(index, 1);
      if (!card) {
        return { error: 'failed to take card' };
      }
      current.hand.push(card);
      draft.pendingCrab = null;
      draft.phase = 'turn-action';
      draft.lastEffect = { type: 'crab-take', seat: current.seat, card };
      draft.publicPick = {
        id: (draft.publicPick?.id ?? 0) + 1,
        seat: current.seat,
        pile: pileIndex,
        ...(wasPublicTop ? { card } : {}),
      };
      pushLog(draft, {
        kind: 'crab-pick',
        seat: current.seat,
        pile: pileIndex,
        ...(wasPublicTop ? { card } : {}),
      });
      checkFourMermaids(draft, current.seat);
      return {};
    }

    case 'send-emoji': {
      if (draft.phase === 'game-over') {
        return { error: 'game is over' };
      }
      if (!action.emoji || action.emoji.length > 8) {
        return { error: 'invalid emoji' };
      }
      draft.emojiEvent = {
        id: (draft.emojiEvent?.id ?? 0) + 1,
        seat: current.seat,
        emoji: action.emoji,
      };
      return {};
    }

    case 'declare': {
      if (draft.phase !== 'turn-action') {
        return { error: 'cannot declare now' };
      }
      if (isLastChanceSeat(draft, current.seat)) {
        return { error: 'cannot declare during last chance' };
      }
      if (cardPointsOf(current) < DECLARE_THRESHOLD) {
        return { error: 'need at least 7 card points' };
      }

      if (action.mode === 'stop') {
        draft.declared = { seat: current.seat, mode: 'stop' };
        pushLog(draft, { kind: 'declare', seat: current.seat, mode: 'stop' });
        finishRound(draft, 'stop', current.seat);
        return {};
      }

      draft.declared = { seat: current.seat, mode: 'last-chance' };
      pushLog(draft, { kind: 'declare', seat: current.seat, mode: 'last-chance' });
      current.revealed = true;
      current.protected = true;
      const pendingSeats: number[] = [];
      for (let offset = 1; offset < draft.players.length; offset += 1) {
        pendingSeats.push((current.seat + offset) % draft.players.length);
      }
      draft.lastChance = { declarerSeat: current.seat, pendingSeats };
      draft.extraTurns = 0;
      draft.drawnChoices = null;
      draft.pendingCrab = null;
      draft.lastEffect = null;
      if (pendingSeats.length === 0) {
        finishRound(draft, 'last-chance', current.seat);
        return {};
      }
      draft.currentSeat = pendingSeats[0] as number;
      draft.phase = 'turn-draw';
      return {};
    }

    case 'end-turn': {
      if (draft.phase !== 'turn-action' && draft.phase !== 'turn-draw') {
        return { error: 'cannot end turn now' };
      }
      if (draft.phase === 'turn-draw') {
        const noCards =
          draft.deck.length === 0 &&
          draft.discards[0].length === 0 &&
          draft.discards[1].length === 0;
        if (!noCards) {
          return { error: 'must take a card first' };
        }
      }

      if (draft.deck.length === 0) {
        finishRound(draft, 'deck-empty', draft.currentSeat);
        return {};
      }

      if (isLastChanceSeat(draft, draft.currentSeat) && draft.lastChance) {
        current.revealed = true;
        current.protected = true;
        draft.lastChance.pendingSeats = draft.lastChance.pendingSeats.filter(
          (seat) => seat !== draft.currentSeat,
        );
        const nextSeat = draft.lastChance.pendingSeats[0];
        if (nextSeat !== undefined) {
          draft.currentSeat = nextSeat;
          draft.phase = 'turn-draw';
          return {};
        }
        finishRound(draft, 'last-chance', draft.lastChance.declarerSeat);
        return {};
      }

      if (draft.extraTurns > 0) {
        draft.extraTurns -= 1;
        draft.phase = 'turn-draw';
        draft.drawnChoices = null;
        draft.lastEffect = null;
        return {};
      }

      draft.currentSeat = (draft.currentSeat + 1) % draft.players.length;
      draft.phase = 'turn-draw';
      draft.drawnChoices = null;
      draft.lastEffect = null;
      return {};
    }

    case 'ready': {
      if (draft.phase !== 'round-end') {
        return { error: 'round is not over' };
      }
      if (!draft.players[action.seat]) {
        return { error: 'invalid seat' };
      }
      const readySeats = draft.readySeats ?? [];
      if (!readySeats.includes(action.seat)) {
        draft.readySeats = [...readySeats, action.seat];
      }
      return {};
    }

    case 'next-round': {
      if (draft.phase !== 'round-end') {
        return { error: 'round is not over' };
      }
      const readySeats = draft.readySeats ?? [];
      const allReady = draft.players.every((player) => readySeats.includes(player.seat));
      if (!allReady && action.force !== true) {
        return { error: 'players are not ready' };
      }
      const target = getTargetScore(draft.players.length);
      const ender = draft.roundResult?.enderSeat ?? draft.currentSeat;
      const reached = draft.players.some((player) => player.score >= target);
      if (reached) {
        const maxScore = Math.max(...draft.players.map((player) => player.score));
        const winners = draft.players.filter((player) => player.score === maxScore);
        if (winners.length > 1) {
          const lastRound = draft.roundResult?.entries ?? [];
          const lastScores = winners.map(
            (winner) =>
              lastRound.find((entry) => entry.seat === winner.seat)?.total ?? 0,
          );
          const bestLast = Math.max(...lastScores);
          const tieBreak = winners.filter(
            (_, index) => (lastScores[index] ?? 0) === bestLast,
          );
          draft.winnerSeat = tieBreak[0]?.seat ?? winners[0]?.seat ?? 0;
        } else {
          draft.winnerSeat = winners[0]?.seat ?? 0;
        }
        draft.phase = 'game-over';
        return {};
      }

      resetRound(draft, (ender + 1) % draft.players.length, box);
      return {};
    }

    default:
      return { error: 'unknown action' };
  }
}

function findStealTarget(
  state: GameState,
  seat: number,
  requested: number | undefined,
): number | null {
  if (requested !== undefined) {
    if (requested === seat) {
      return null;
    }
    const target = state.players[requested];
    // 已摊牌的玩家（如 LAST CHANCE 宣言者）不能再被偷
    if (!target || target.hand.length === 0 || target.protected || target.revealed) {
      return null;
    }
    return requested;
  }
  for (let offset = 1; offset < state.players.length; offset += 1) {
    const candidate = state.players[(seat + offset) % state.players.length];
    if (
      candidate &&
      candidate.hand.length > 0 &&
      !candidate.protected &&
      !candidate.revealed
    ) {
      return candidate.seat;
    }
  }
  return null;
}

export function reduce(state: GameState, action: Action): ReduceResult {
  if (state.phase === 'game-over') {
    return { state, error: 'game is over' };
  }
  if (!isValidAction(action)) {
    return { state, error: 'invalid action' };
  }
  const draft = cloneState(state);
  const box = createRng(state.rngState);
  const result = applyAction(draft, action, box);
  if (result.error) {
    return { state, error: result.error };
  }
  draft.rngState = box.getState();
  return { state: draft };
}

export function getLegalActions(state: GameState, seat: number): ActionKind[] {
  if (state.phase === 'game-over') {
    return [];
  }
  if (state.phase === 'round-end') {
    return ['ready'];
  }
  if (seat !== state.currentSeat) {
    return [];
  }
  if (state.starterReveal) {
    return ['confirm-starter'];
  }
  switch (state.phase) {
    case 'turn-draw': {
      const actions: ActionKind[] = [];
      if (state.deck.length > 0) {
        actions.push('draw-deck');
      }
      if (state.discards[0].length > 0 || state.discards[1].length > 0) {
        actions.push('take-discard');
      }
      if (
        state.deck.length === 0 &&
        state.discards[0].length === 0 &&
        state.discards[1].length === 0
      ) {
        actions.push('end-turn');
      }
      return actions;
    }
    case 'turn-choice':
      return ['choose-keep'];
    case 'turn-action': {
      const player = requirePlayer(state, seat);
      const actions: ActionKind[] = ['end-turn'];
      if (state.extraTurns > 0) {
        if (state.deck.length > 0) {
          actions.push('draw-deck');
        }
        if (state.discards[0].length > 0 || state.discards[1].length > 0) {
          actions.push('take-discard');
        }
      }
      if (hasAnyDuo(player)) {
        actions.push('play-duo');
      }
      if (!isLastChanceSeat(state, seat) && cardPointsOf(player) >= DECLARE_THRESHOLD) {
        actions.push('declare');
      }
      return actions;
    }
    case 'pending-crab':
      return state.pendingCrab?.pileIndex === null ? ['crab-open'] : ['crab-pick'];
    default:
      return [];
  }
}

export { DECLARE_THRESHOLD };
export { topOf as topOfDiscard };
export { cardPointsOf };
export { getDuoKind };
export { isLastChanceSeat };
