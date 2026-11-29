import {
  BASE_RULES,
  deckForRules,
  type CardRef,
  type CardType,
  type GameRules,
} from './cards';
import { isValidAction } from './action-validation';
import { createRng, pickIndex, shuffle, type RngBox } from './rng';
import { scoreCards } from './scoring';
import { getStarterColor } from './starter';
import { PEPPER_EVENT_IDS, pepperEventSign } from './pepper';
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
const COLLECTION_CARD_TYPES = new Set<CardType>([
  'shell',
  'octopus',
  'penguin',
  'sailor',
  'seahorse',
]);

const TARGET_SCORES: Record<number, number> = { 2: 40, 3: 35, 4: 30 };
const DECLARE_THRESHOLD = 7;
export const STEAL_ARRANGE_MS = 18_000;
export const STEAL_CHOOSE_MS = 18_000;
export const STEAL_CONFIRM_MS = 10_000;

export interface CreateGameOptions {
  names: string[];
  seed: number;
  starterSeat?: number;
  rules?: GameRules;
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
    players: clonePlayers(state.players).map((player) => ({
      ...player,
      tableGroups: player.tableGroups ? player.tableGroups.map((group) => [...group]) : undefined,
    })),
    rules: state.rules ? { ...state.rules } : undefined,
    pepper: state.pepper
      ? {
          ...state.pepper,
          deck: [...state.pepper.deck],
          discard: [...state.pepper.discard],
          owners: [...state.pepper.owners],
          pendingChoice: state.pepper.pendingChoice
            ? {
                ...state.pepper.pendingChoice,
                options: [...state.pepper.pendingChoice.options],
              }
            : null,
        }
      : null,
    drawnChoices: state.drawnChoices ? [...state.drawnChoices] : null,
    pendingCrab: state.pendingCrab
      ? {
          ...state.pendingCrab,
          ...(state.pendingCrab.pickedFirst ? { pickedFirst: true } : {}),
        }
      : null,
    pendingLobster: state.pendingLobster
      ? { ...state.pendingLobster, options: [...state.pendingLobster.options] }
      : null,
    pendingSteal: state.pendingSteal
      ? { ...state.pendingSteal, order: [...state.pendingSteal.order] }
      : null,
    pendingRodeo: state.pendingRodeo
      ? {
          ...state.pendingRodeo,
          targetHand: state.pendingRodeo.targetHand
            ? [...state.pendingRodeo.targetHand]
            : undefined,
          groups: state.pendingRodeo.groups
            ? state.pendingRodeo.groups.map((group) => [...group])
            : undefined,
          options: state.pendingRodeo.options
            ? [...state.pendingRodeo.options]
            : undefined,
          targetTableGroup: state.pendingRodeo.targetTableGroup
            ? [...state.pendingRodeo.targetTableGroup]
            : undefined,
        }
      : null,
    declared: state.declared ? { ...state.declared } : null,
    lastChance: state.lastChance
      ? {
          declarerSeat: state.lastChance.declarerSeat,
          pendingSeats: [...state.lastChance.pendingSeats],
        }
      : null,
    playEvent: state.playEvent
      ? { ...state.playEvent, cards: [...state.playEvent.cards] }
      : null,
    playEventSeq: state.playEventSeq ?? 0,
  };
}

function topOf(pile: CardRef[]): CardRef | null {
  return pile.length > 0 ? (pile[pile.length - 1] as CardRef) : null;
}

function scoreOptionsFor(
  state: GameState,
  seat: number,
): Parameters<typeof scoreCards>[1] {
  const rules = state.rules ?? BASE_RULES;
  const pepper = state.pepper;
  const owned = pepper?.owners[seat] ?? null;
  const active = pepper?.active ?? null;
  const has = (id: NonNullable<typeof owned>) => active === id || owned === id;
  return {
    seahorse: rules.extraSalt,
    starfishTrioBonus: state.players[seat]?.starfishTrios ?? 0,
    shellDouble: has('dance-shells'),
    octopusOne: has('kraken'),
    mermaidsScore: !has('tornado'),
    waterRodeo: has('water-rodeo'),
  };
}

function cardPointsOf(player: PlayerState, state?: GameState): number {
  if (!state) {
    return scoreCards([...player.hand, ...player.table]).cardPoints;
  }
  return scoreCards(
    [...player.hand, ...player.table],
    scoreOptionsFor(state, player.seat),
  ).cardPoints;
}

function getDuoKind(
  cards: readonly CardRef[],
  rules: GameRules | undefined = BASE_RULES,
  waterRodeo = false,
): DuoKind | null {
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
  if (waterRodeo) {
    if (types === 'shark+shark') {
      return 'shark-pair';
    }
    if (types === 'swimmer+swimmer') {
      return 'swimmer-pair';
    }
  }
  if (rules?.extraSalt) {
    if (types === 'crab+lobster') {
      return 'lobster-crab';
    }
    if (types === 'jellyfish+swimmer') {
      return 'jellyfish-swimmer';
    }
  }
  return null;
}

function hasAnyDuo(player: PlayerState, rules?: GameRules, waterRodeo = false): boolean {
  const counts: Partial<Record<CardType, number>> = {};
  for (const card of player.hand) {
    counts[card.type] = (counts[card.type] ?? 0) + 1;
  }
  return (
    (counts.crab ?? 0) >= 2 ||
    (counts.boat ?? 0) >= 2 ||
    (counts.fish ?? 0) >= 2 ||
    ((counts.shark ?? 0) >= 1 && (counts.swimmer ?? 0) >= 1) ||
    Boolean(
      waterRodeo &&
        ((counts.shark ?? 0) >= 2 || (counts.swimmer ?? 0) >= 2),
    ) ||
    Boolean(
      rules?.extraSalt &&
        ((counts.jellyfish ?? 0) >= 1 && (counts.swimmer ?? 0) >= 1 ||
          (counts.lobster ?? 0) >= 1 && (counts.crab ?? 0) >= 1),
    )
  );
}

function hasPepperEffect(
  state: GameState,
  seat: number,
  eventId: NonNullable<GameState['pepper']>['active'],
): boolean {
  if (!state.pepper) {
    return false;
  }
  return state.pepper.active === eventId || state.pepper.owners[seat] === eventId;
}

function declareThreshold(state: GameState, seat: number): number {
  const pepper = state.pepper;
  const eventIds = new Set([pepper?.active, pepper?.owners[seat] ?? null].filter(Boolean));
  return eventIds.has('treasure-chest') ? 10 : DECLARE_THRESHOLD;
}

function isLastChanceSeat(state: GameState, seat: number): boolean {
  return Boolean(state.lastChance?.pendingSeats.includes(seat));
}

function checkMermaidWin(draft: GameState, seat: number): boolean {
  const player = requirePlayer(draft, seat);
  const count = [...player.hand, ...player.table].filter(
    (card) => card.type === 'mermaid',
  ).length;
  const threshold = hasPepperEffect(draft, seat, 'dance-mermaids') ? 3 : 4;
  if (count >= threshold) {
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

function settlePepperAward(draft: GameState): void {
  const pepper = draft.pepper;
  if (!pepper?.active) {
    return;
  }
  const eventId = pepper.active;
  const sign = pepperEventSign(eventId);
  const scores = draft.players.map((player) => player.score);
  const targetScore = sign === '+' ? Math.max(...scores) : Math.min(...scores);
  const targets = draft.players.filter((player) => player.score === targetScore);
  const discard = [...pepper.discard];
  const owners = [...pepper.owners];

  // 旧持有者只有继续保持对应的最高/最低分，才保留事件卡。
  owners.forEach((held, seat) => {
    if (!held) {
      return;
    }
    const heldSign = pepperEventSign(held);
    const qualifies =
      heldSign === '+'
        ? draft.players[seat]?.score === Math.max(...scores)
        : draft.players[seat]?.score === Math.min(...scores);
    if (!qualifies) {
      discard.push(held);
      owners[seat] = null;
    }
  });

  if (targets.length !== 1) {
    discard.push(eventId);
    draft.pepper = {
      ...pepper,
      active: null,
      discard,
      owners,
      lastAward: { eventId, seat: null },
    };
    return;
  }

  const seat = targets[0]?.seat ?? 0;
  const existing = owners[seat] ?? null;
  if (existing) {
    draft.pepper = {
      ...pepper,
      active: null,
      discard,
      owners,
      pendingChoice: { seat, options: [existing, eventId] },
      lastAward: { eventId, seat },
    };
    return;
  }
  owners[seat] = eventId;
  draft.pepper = {
    ...pepper,
    active: null,
    discard,
    owners,
    lastAward: { eventId, seat },
  };
}

function finishRound(
  draft: GameState,
  reason: RoundEndReason,
  enderSeat: number,
): void {
  const sorted = draft.players.map((player) => ({
    player,
    breakdown: scoreCards(
      [...player.hand, ...player.table],
      scoreOptionsFor(draft, player.seat),
    ),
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
  settlePepperAward(draft);
  draft.phase = 'round-end';
  draft.readySeats = [];
  draft.drawnChoices = null;
  draft.pendingCrab = null;
  draft.pendingSteal = null;
  draft.lastEffect = null;
  draft.lastChance = null;
  draft.playEvent = null;
  draft.publicPick = null;
  draft.emojiEvent = null;
}

function resetRound(draft: GameState, starterSeat: number, box: RngBox): void {
  const deck = shuffle(deckForRules(draft.rules), box.rng);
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
  draft.pendingLobster = null;
  draft.pendingRodeo = null;
  draft.pendingSteal = null;
  draft.declared = null;
  draft.lastChance = null;
  draft.roundResult = null;
  draft.readySeats = [];
  draft.lastEffect = null;
  draft.playEvent = null;
  draft.publicPick = null;
  draft.starterReveal = null;
  draft.emojiEvent = null;
  if (draft.pepper) {
    let deck = [...draft.pepper.deck];
    let discard = [...draft.pepper.discard];
    if (deck.length === 0 && discard.length > 0) {
      deck = shuffle(discard, box.rng);
      discard = [];
    }
    const active = deck.pop() ?? null;
    draft.pepper = {
      ...draft.pepper,
      active,
      deck,
      discard,
      pendingChoice: null,
    };
  }
  draft.players = draft.players.map((player) => ({
    ...player,
    hand: [],
    table: [],
    tableGroups: [],
    revealed: false,
    protected: false,
    jellyfishLocked: false,
    starfishTrios: 0,
    coralShells: 0,
  }));
}

export function createGame({
  names,
  seed,
  starterSeat = 0,
  rules = BASE_RULES,
}: CreateGameOptions): GameState {
  if (names.length < 2 || names.length > 4) {
    throw new Error('game requires 2-4 players');
  }
  const box = createRng(seed);
  const deck = shuffle(deckForRules(rules), box.rng);
  const discardA = deck.pop();
  const discardB = deck.pop();
  if (!discardA || !discardB) {
    throw new Error('not enough cards for discard piles');
  }
  const pepperDeck = rules.extraPepper ? shuffle(PEPPER_EVENT_IDS, box.rng) : [];
  const activePepper = pepperDeck.pop() ?? null;

  return {
    round: 1,
    rules,
    pepper: rules.extraPepper
      ? {
          active: activePepper,
          deck: pepperDeck,
          discard: [],
          owners: names.map(() => null),
          pendingChoice: null,
          lastAward: null,
        }
      : null,
    phase: 'turn-draw',
    deck,
    discards: [[discardA], [discardB]],
    players: names.map((name, seat) => ({
      seat,
      name,
      hand: [],
      table: [],
      tableGroups: [],
      score: 0,
      connected: true,
      revealed: false,
      protected: false,
      jellyfishLocked: false,
      starfishTrios: 0,
      coralShells: 0,
    })),
    currentSeat: starterSeat % names.length,
    extraTurns: 0,
    rngState: box.getState(),
    drawnChoices: null,
    pendingCrab: null,
    pendingLobster: null,
    pendingRodeo: null,
    pendingSteal: null,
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

function isValidStealOrder(order: readonly number[], count: number): boolean {
  if (order.length !== count) {
    return false;
  }
  const seen = new Set<number>();
  for (const value of order) {
    if (!Number.isInteger(value) || value < 0 || value >= count || seen.has(value)) {
      return false;
    }
    seen.add(value);
  }
  return true;
}

function resolveRitualSteal(draft: GameState, slot: number): { error?: string } {
  const pending = draft.pendingSteal;
  if (!pending || pending.stage !== 'choose') {
    return { error: 'steal ritual is not choosing' };
  }
  if (!Number.isInteger(slot) || slot < 0 || slot >= pending.order.length) {
    return { error: 'invalid steal slot' };
  }
  const index = pending.order[slot];
  if (index === undefined) {
    return { error: 'invalid steal slot' };
  }
  const victim = requirePlayer(draft, pending.victimSeat);
  const thief = requirePlayer(draft, pending.thiefSeat);
  const stolen = victim.hand[index];
  if (!stolen) {
    return { error: 'stolen card not found' };
  }
  victim.hand.splice(index, 1);
  thief.hand.push(stolen);
  draft.lastEffect = {
    type: 'steal',
    seat: thief.seat,
    card: stolen,
    fromSeat: victim.seat,
  };
  draft.privateEvents = [
    ...(draft.privateEvents ?? []),
    {
      id: draft.playEventSeq,
      round: draft.round,
      actorSeat: thief.seat,
      victimSeat: victim.seat,
      card: stolen,
    },
  ].slice(-MAX_PRIVATE_EVENTS);
  draft.pendingSteal = null;
  draft.phase = 'turn-action';
  pushLog(draft, {
    kind: 'steal-result',
    seat: thief.seat,
    targetSeat: victim.seat,
  });
  checkMermaidWin(draft, thief.seat);
  return {};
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
      const count = Math.min(current.jellyfishLocked ? 1 : 2, draft.deck.length);
      const drawn = draft.deck.splice(draft.deck.length - count, count);
      pushLog(draft, { kind: 'draw-deck', seat: current.seat, count });
      if (count === 1) {
        const card = drawn[0];
        if (!card) {
          return { error: 'failed to draw' };
        }
        current.hand.push(card);
        draft.phase = 'turn-action';
        checkMermaidWin(draft, current.seat);
        return {};
      }
      draft.drawnChoices = drawn;
      draft.phase = 'turn-choice';
      return {};
    }

    case 'take-discard': {
      if (current.jellyfishLocked) {
        return { error: '水母效果：本回合只能从牌库抽 1 张' };
      }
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
      checkMermaidWin(draft, current.seat);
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
      // Extra Pepper: Dolphins —— 弃掉收集卡时从牌库顶补 1 张。
      if (
        hasPepperEffect(draft, current.seat, 'dolphins') &&
        COLLECTION_CARD_TYPES.has(discard.type) &&
        draft.deck.length > 0
      ) {
        const bonus = draft.deck.pop();
        if (bonus) {
          current.hand.push(bonus);
          draft.lastEffect = { type: 'dolphin-draw', seat: current.seat, card: bonus };
          pushLog(draft, { kind: 'dolphin-draw', seat: current.seat, count: 1 });
        }
      }
      checkMermaidWin(draft, current.seat);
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
      const waterRodeo = hasPepperEffect(draft, current.seat, 'water-rodeo');
      const duo = getDuoKind([first, second], draft.rules, waterRodeo);
      if (!duo) {
        return { error: 'cards do not form a duo' };
      }

      current.hand = current.hand.filter(
        (card) => card.cardId !== firstId && card.cardId !== secondId,
      );
      current.table.push(first, second);
      current.tableGroups = [...(current.tableGroups ?? []), [firstId, secondId]];
      draft.lastEffect = null;

      const playEventSeq = (draft.playEventSeq ?? 0) + 1;
      draft.playEventSeq = playEventSeq;
      const playEventBase = {
        id: playEventSeq,
        seat: current.seat,
        cards: [first, second] as CardRef[],
        duo,
      };

      if (duo === 'jellyfish-swimmer') {
        for (const player of draft.players) {
          // 珊瑚礁护盾免疫攻击（偷牌与水母封锁）。
          if (player.seat !== current.seat && (player.coralShells ?? 0) === 0) {
            player.jellyfishLocked = true;
          }
        }
        draft.playEvent = { ...playEventBase, effect: 'jellyfish' };
        pushLog(draft, { kind: 'play-duo', seat: current.seat, duo, effect: 'jellyfish' });
        return {};
      }
      if (duo === 'swimmer-pair') {
        const targetSeat = findStealTarget(draft, current.seat, action.targetSeat);
        draft.playEvent = {
          ...playEventBase,
          effect: 'water-rodeo',
          ...(targetSeat === null ? {} : { targetSeat }),
        };
        pushLog(draft, {
          kind: 'play-duo',
          seat: current.seat,
          duo,
          effect: 'water-rodeo',
          ...(targetSeat === null ? {} : { targetSeat }),
        });
        if (targetSeat === null) {
          return {};
        }
        const target = requirePlayer(draft, targetSeat);
        draft.pendingRodeo = {
          seat: current.seat,
          kind: 'swap',
          targetSeat,
          targetHand: [...target.hand],
        };
        draft.phase = 'pending-rodeo';
        return {};
      }
      if (duo === 'shark-pair') {
        const targetSeat = findSharkPairTarget(draft, current.seat, action.targetSeat);
        draft.playEvent = {
          ...playEventBase,
          effect: 'water-rodeo',
          ...(targetSeat === null ? {} : { targetSeat }),
        };
        pushLog(draft, {
          kind: 'play-duo',
          seat: current.seat,
          duo,
          effect: 'water-rodeo',
          ...(targetSeat === null ? {} : { targetSeat }),
        });
        if (targetSeat === null) {
          return {};
        }
        const target = requirePlayer(draft, targetSeat);
        draft.pendingRodeo = {
          seat: current.seat,
          kind: 'steal-pair',
          targetSeat,
          groups: tablePairGroups(target).map((group) => [...group]),
        };
        draft.phase = 'pending-rodeo';
        return {};
      }
      if (duo === 'lobster-crab') {
        const options = draft.deck.splice(Math.max(0, draft.deck.length - 5));
        options.reverse();
        if (options.length === 0) {
          draft.playEvent = { ...playEventBase, effect: 'lobster' };
          pushLog(draft, { kind: 'play-duo', seat: current.seat, duo, effect: 'lobster' });
          return {};
        }
        draft.pendingLobster = { seat: current.seat, options };
        draft.playEvent = { ...playEventBase, effect: 'lobster' };
        draft.phase = 'pending-lobster';
        pushLog(draft, { kind: 'play-duo', seat: current.seat, duo, effect: 'lobster' });
        return {};
      }
      if (duo === 'crab' && hasPepperEffect(draft, current.seat, 'hermit-crab')) {
        const noDiscards = draft.discards[0].length === 0 && draft.discards[1].length === 0;
        draft.playEvent = {
          ...playEventBase,
          effect: noDiscards ? 'crab-empty' : 'crab-hermit',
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
        draft.pendingCrab = { seat: current.seat, pileIndex: null, bothPiles: true };
        return {};
      }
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
        const sunfish = hasPepperEffect(draft, current.seat, 'sunfish');
        const drawn = sunfish
          ? draft.deck.splice(Math.max(0, draft.deck.length - 2), Math.min(2, draft.deck.length))
          : [draft.deck.pop()].filter((card): card is CardRef => Boolean(card));
        const card = drawn[0];
        draft.playEvent = {
          ...playEventBase,
          effect: card ? (sunfish ? 'fish-sunfish' : 'fish') : 'fish-empty',
        };
        // 抽到的牌面私密，日志只记动作与效果。
        pushLog(draft, {
          kind: 'play-duo',
          seat: current.seat,
          duo,
          effect: draft.playEvent.effect,
        });
        if (card) {
          current.hand.push(...drawn);
          draft.lastEffect = { type: 'fish-draw', seat: current.seat, card };
          checkMermaidWin(draft, current.seat);
        }
        return {};
      }

      const targetSeat = findStealTarget(draft, current.seat, action.targetSeat);
      const stealMode = draft.rules?.stealMode ?? 'random';
      const ritual = stealMode !== 'random' && targetSeat !== null;
      draft.playEvent = {
        ...playEventBase,
        effect:
          targetSeat === null
            ? 'steal-none'
            : ritual
              ? 'steal-ritual'
              : 'steal',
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
      if (ritual) {
        const target = requirePlayer(draft, targetSeat);
        draft.pendingSteal = {
          thiefSeat: current.seat,
          victimSeat: targetSeat,
          stage: 'arrange',
          order: target.hand.map((_, index) => index),
          orderVersion: 0,
          selectedSlot: null,
          deadlineAt: Date.now() + STEAL_ARRANGE_MS,
          reveal: stealMode === 'open' ? 'open' : 'veil',
        };
        draft.phase = 'pending-steal';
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
        checkMermaidWin(draft, current.seat);
      }
      return {};
    }

    case 'play-trio': {
      if (draft.phase !== 'turn-action') {
        return { error: 'not in action phase' };
      }
      const cards = action.cardIds
        .map((id) => current.hand.find((card) => card.cardId === id))
        .filter((card): card is CardRef => Boolean(card));
      if (cards.length !== 3 || new Set(action.cardIds).size !== 3) {
        return { error: 'trio requires three cards' };
      }
      const starfish = cards.find((card) => card.type === 'starfish');
      const duoCards = cards.filter((card) => card.type !== 'starfish');
      if (
        !starfish ||
        duoCards.length !== 2 ||
        !getDuoKind(
          duoCards,
          draft.rules,
          hasPepperEffect(draft, current.seat, 'water-rodeo'),
        )
      ) {
        return { error: 'trio needs a duo plus one starfish' };
      }
      current.hand = current.hand.filter((card) => !action.cardIds.includes(card.cardId));
      current.table.push(...cards);
      current.tableGroups = [...(current.tableGroups ?? []), [...action.cardIds]];
      current.starfishTrios = (current.starfishTrios ?? 0) + 1;
      const playEventSeq = (draft.playEventSeq ?? 0) + 1;
      draft.playEventSeq = playEventSeq;
      draft.playEvent = {
        id: playEventSeq,
        seat: current.seat,
        cards,
        duo: 'starfish-trio',
        effect: 'starfish',
      };
      pushLog(draft, { kind: 'play-trio', seat: current.seat, duo: 'starfish-trio', effect: 'starfish' });
      return {};
    }

    case 'crab-open': {
      if (draft.phase !== 'pending-crab' || !draft.pendingCrab) {
        return { error: 'not resolving a crab duo' };
      }
      const pending = draft.pendingCrab;
      if (pending.pileIndex !== null) {
        return { error: 'pile already opened' };
      }
      if (pending.bothPiles && pending.firstPile !== undefined && action.pile === pending.firstPile) {
        return { error: 'hermit crab: choose the other pile' };
      }
      if (draft.discards[action.pile].length === 0) {
        if (pending.bothPiles) {
          return { error: 'pile is empty' };
        }
        draft.pendingCrab = null;
        draft.phase = 'turn-action';
        return {};
      }
      pending.pileIndex = action.pile;
      return {};
    }

    case 'crab-pick': {
      if (!draft.pendingCrab || draft.pendingCrab.pileIndex === null) {
        return { error: 'no opened discard pile' };
      }
      const pending = draft.pendingCrab;
      const pileIndex: 0 | 1 = draft.pendingCrab.pileIndex;
      const pile = draft.discards[pileIndex];
      const index = pile.findIndex((card) => card.cardId === action.cardId);
      if (index < 0) {
        return { error: 'card not in opened pile' };
      }
      // 取牌前该堆顶牌是公开信息；取到顶牌（或该堆唯一一张）时不得把公开牌面藏回去。
      const wasPublicTop = pile[pile.length - 1]?.cardId === action.cardId;
      const [card] = pile.splice(index, 1);
      if (!card) {
        return { error: 'failed to take card' };
      }
      current.hand.push(card);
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
      if (pending.bothPiles && !pending.pickedFirst) {
        const otherPile: 0 | 1 = pileIndex === 0 ? 1 : 0;
        if (draft.discards[otherPile].length > 0) {
          pending.pickedFirst = true;
          pending.firstPile = pileIndex;
          pending.pileIndex = null;
        } else {
          draft.pendingCrab = null;
          draft.phase = 'turn-action';
        }
      } else {
        draft.pendingCrab = null;
        draft.phase = 'turn-action';
      }
      checkMermaidWin(draft, current.seat);
      return {};
    }

    case 'lobster-pick': {
      if (draft.phase !== 'pending-lobster' || !draft.pendingLobster) {
        return { error: 'not resolving a lobster duo' };
      }
      const options = draft.pendingLobster.options;
      const index = options.findIndex((card) => card.cardId === action.cardId);
      if (index < 0) {
        return { error: 'card not in lobster options' };
      }
      const [card] = options.splice(index, 1);
      if (!card) {
        return { error: 'failed to take lobster card' };
      }
      draft.deck.push(...options);
      current.hand.push(card);
      draft.pendingLobster = null;
      draft.phase = 'turn-action';
      draft.lastEffect = { type: 'lobster-take', seat: current.seat, card };
      pushLog(draft, { kind: 'lobster-pick', seat: current.seat });
      checkMermaidWin(draft, current.seat);
      return {};
    }

    case 'coral-shell': {
      if (draft.phase !== 'turn-action') {
        return { error: 'not in action phase' };
      }
      if (!hasPepperEffect(draft, current.seat, 'coral-reef')) {
        return { error: 'coral reef event is not active for you' };
      }
      const shell = current.hand.find(
        (card) => card.cardId === action.cardId && card.type === 'shell',
      );
      if (!shell) {
        return { error: 'shell not in hand' };
      }
      current.hand = current.hand.filter((card) => card.cardId !== shell.cardId);
      current.coralShells = (current.coralShells ?? 0) + 1;
      pushLog(draft, { kind: 'coral-shell', seat: current.seat });
      return {};
    }

    case 'rodeo-swap': {
      if (draft.phase !== 'pending-rodeo' || !draft.pendingRodeo) {
        return { error: 'not resolving water rodeo' };
      }
      const rodeo = draft.pendingRodeo;
      if (rodeo.kind !== 'swap' || rodeo.targetSeat === undefined) {
        return { error: 'water rodeo is not a swap' };
      }
      const target = requirePlayer(draft, rodeo.targetSeat);
      const ownIndex = current.hand.findIndex((card) => card.cardId === action.cardId);
      const targetIndex = target.hand.findIndex(
        (card) => card.cardId === action.targetCardId,
      );
      if (ownIndex < 0 || targetIndex < 0) {
        return { error: 'swap cards are not available' };
      }
      const ownCard = current.hand.splice(ownIndex, 1)[0];
      const targetCard = target.hand.splice(targetIndex, 1)[0];
      if (!ownCard || !targetCard) {
        return { error: 'failed to swap cards' };
      }
      current.hand.push(targetCard);
      target.hand.push(ownCard);
      draft.pendingRodeo = null;
      draft.phase = 'turn-action';
      draft.lastEffect = {
        type: 'rodeo-swap',
        seat: current.seat,
        card: targetCard,
        fromSeat: rodeo.targetSeat,
      };
      pushLog(draft, {
        kind: 'rodeo-swap',
        seat: current.seat,
        targetSeat: rodeo.targetSeat,
      });
      checkMermaidWin(draft, current.seat);
      return {};
    }

    case 'rodeo-steal': {
      if (draft.phase !== 'pending-rodeo' || !draft.pendingRodeo) {
        return { error: 'not resolving water rodeo' };
      }
      const rodeo = draft.pendingRodeo;
      if (rodeo.kind !== 'steal-pair' || rodeo.targetSeat === undefined) {
        return { error: 'water rodeo is not a pair steal' };
      }
      const group = rodeo.groups?.[action.groupIndex];
      if (!group) {
        return { error: 'pair is not available' };
      }
      const target = requirePlayer(draft, rodeo.targetSeat);
      const ids = group.map((card) => card.cardId);
      if (!group.every((card) => target.table.some((item) => item.cardId === card.cardId))) {
        return { error: 'pair is no longer on the table' };
      }
      target.table = target.table.filter((card) => !ids.includes(card.cardId));
      if (target.tableGroups) {
        target.tableGroups = target.tableGroups.filter(
          (candidate) =>
            !(candidate.length === ids.length && candidate.every((id) => ids.includes(id))),
        );
      }
      current.table.push(...group);
      current.tableGroups = [...(current.tableGroups ?? []), ids];
      draft.pendingRodeo = null;
      draft.phase = 'turn-action';
      pushLog(draft, {
        kind: 'rodeo-steal',
        seat: current.seat,
        targetSeat: rodeo.targetSeat,
      });
      return {};
    }

    case 'angelfish-take': {
      if (draft.phase !== 'pending-angelfish') {
        return { error: 'angelfish is not pending' };
      }
      const pile = draft.discards[action.pile];
      const otherPile = draft.discards[action.pile === 0 ? 1 : 0];
      const card = topOf(pile);
      const other = topOf(otherPile);
      if (!card || !other || card.color !== other.color) {
        return { error: 'discard piles do not show the same color' };
      }
      pile.pop();
      current.hand.push(card);
      pushLog(draft, { kind: 'angelfish-take', seat: current.seat, pile: action.pile, card });
      draft.phase = 'turn-action';
      if (!checkMermaidWin(draft, current.seat)) {
        finishTurn(draft);
      }
      return {};
    }

    case 'steal-preview': {
      const pending = draft.pendingSteal;
      if (!pending || pending.stage !== 'arrange') {
        return { error: 'not arranging a steal' };
      }
      if (pending.victimSeat !== action.seat) {
        return { error: 'not your steal arrangement' };
      }
      if (!isValidStealOrder(action.order, pending.order.length)) {
        return { error: 'invalid steal order' };
      }
      const changed = action.order.some((value, index) => value !== pending.order[index]);
      draft.pendingSteal = {
        ...pending,
        order: [...action.order],
        orderVersion: pending.orderVersion + (changed ? 1 : 0),
      };
      return {};
    }

    case 'steal-ready': {
      const pending = draft.pendingSteal;
      if (!pending || pending.stage !== 'arrange') {
        return { error: 'not arranging a steal' };
      }
      if (pending.victimSeat !== action.seat) {
        return { error: 'not your steal arrangement' };
      }
      // 封牌是“我整理完了”的单向意图；联机 preview 可能晚到/丢失，
      // 旧 order 不阻塞封牌，直接采用房主当前已同步的排布。
      const sealedOrder = isValidStealOrder(action.order, pending.order.length)
        ? action.order
        : pending.order;
      const changed = sealedOrder.some((value, index) => value !== pending.order[index]);
      draft.pendingSteal = {
        ...pending,
        order: [...sealedOrder],
        orderVersion: pending.orderVersion + (changed ? 1 : 0),
        stage: 'choose',
        selectedSlot: null,
        deadlineAt: Date.now() + STEAL_CHOOSE_MS,
      };
      return {};
    }

    case 'steal-pick': {
      const pending = draft.pendingSteal;
      if (!pending || pending.stage !== 'choose') {
        return { error: 'steal ritual is not choosing' };
      }
      if (pending.thiefSeat !== action.seat) {
        return { error: 'not your steal choice' };
      }
      if (!Number.isInteger(action.slot) || action.slot < 0 || action.slot >= pending.order.length) {
        return { error: 'invalid steal slot' };
      }
      draft.pendingSteal = {
        ...pending,
        selectedSlot: action.slot,
        deadlineAt: Date.now() + STEAL_CONFIRM_MS,
      };
      return {};
    }

    case 'steal-confirm': {
      const pending = draft.pendingSteal;
      if (!pending || pending.stage !== 'choose') {
        return { error: 'steal ritual is not choosing' };
      }
      if (pending.thiefSeat !== action.seat) {
        return { error: 'not your steal choice' };
      }
      return resolveRitualSteal(draft, action.slot);
    }

    case 'steal-emote': {
      const pending = draft.pendingSteal;
      if (!pending) {
        return { error: 'no steal ritual is active' };
      }
      if (action.seat !== pending.thiefSeat && action.seat !== pending.victimSeat) {
        return { error: 'not a steal participant' };
      }
      if (!action.emoji || action.emoji.length > 8) {
        return { error: 'invalid emoji' };
      }
      draft.emojiEvent = {
        id: (draft.emojiEvent?.id ?? 0) + 1,
        seat: action.seat,
        emoji: action.emoji,
      };
      return {};
    }

    case 'pepper-keep': {
      if (draft.phase !== 'round-end' || !draft.pepper?.pendingChoice) {
        return { error: 'no pepper event choice is pending' };
      }
      const choice = draft.pepper.pendingChoice;
      if (!choice.options.includes(action.eventId)) {
        return { error: 'event is not available' };
      }
      const owners = [...draft.pepper.owners];
      const discard = [...draft.pepper.discard];
      for (const eventId of choice.options) {
        if (eventId !== action.eventId) {
          discard.push(eventId);
        }
      }
      owners[choice.seat] = action.eventId;
      draft.pepper = {
        ...draft.pepper,
        owners,
        discard,
        pendingChoice: null,
      };
      pushLog(draft, { kind: 'pepper-keep', seat: current.seat });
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
      if (cardPointsOf(current, draft) < declareThreshold(draft, current.seat)) {
        return { error: 'need enough card points to declare' };
      }

      if (action.mode === 'stop') {
        if (hasPepperEffect(draft, current.seat, 'diodon-fish')) {
          return { error: '河豚事件：本轮只能用 LAST CHANCE 结束' };
        }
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

      // Extra Pepper: Angelfish —— 回合结束时两堆顶同色，必须拿走其中一张。
      if (
        hasPepperEffect(draft, draft.currentSeat, 'angelfish') &&
        topColorsMatch(draft.discards)
      ) {
        draft.phase = 'pending-angelfish';
        return {};
      }

      finishTurn(draft);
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
      if (draft.pepper?.pendingChoice) {
        return { error: 'pepper event choice is pending' };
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
    // 已摊牌的玩家（如 LAST CHANCE 宣言者）不能再被偷；珊瑚礁护盾免疫攻击。
    if (
      !target ||
      target.hand.length === 0 ||
      target.protected ||
      target.revealed ||
      (target.coralShells ?? 0) > 0
    ) {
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
      !candidate.revealed &&
      (candidate.coralShells ?? 0) === 0
    ) {
      return candidate.seat;
    }
  }
  return null;
}

function tablePairGroups(player: PlayerState): CardRef[][] {
  const groups: CardRef[][] = [];
  if (player.tableGroups && player.tableGroups.length > 0) {
    for (const group of player.tableGroups) {
      const cards = group
        .map((cardId) => player.table.find((card) => card.cardId === cardId))
        .filter((card): card is CardRef => Boolean(card));
      if (cards.length === 2) {
        groups.push(cards);
      }
    }
    return groups;
  }
  for (let index = 0; index + 1 < player.table.length; index += 2) {
    groups.push(player.table.slice(index, index + 2));
  }
  return groups;
}

function findSharkPairTarget(
  state: GameState,
  seat: number,
  requested: number | undefined,
): number | null {
  const eligible = (candidate: PlayerState | undefined): candidate is PlayerState =>
    Boolean(
      candidate &&
        candidate.seat !== seat &&
        (candidate.coralShells ?? 0) === 0 &&
        tablePairGroups(candidate).length > 0,
    );
  if (requested !== undefined) {
    const target = state.players[requested];
    return eligible(target) ? requested : null;
  }
  for (let offset = 1; offset < state.players.length; offset += 1) {
    const candidate = state.players[(seat + offset) % state.players.length];
    if (eligible(candidate)) {
      return candidate.seat;
    }
  }
  return null;
}

function topColorsMatch(discards: [CardRef[], CardRef[]]): boolean {
  const first = topOf(discards[0]);
  const second = topOf(discards[1]);
  return Boolean(first && second && first.color === second.color);
}

function finishTurn(draft: GameState): void {
  const current = requirePlayer(draft, draft.currentSeat);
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
      return;
    }
    finishRound(draft, 'last-chance', draft.lastChance.declarerSeat);
    return;
  }

  if (draft.extraTurns > 0) {
    draft.extraTurns -= 1;
    draft.phase = 'turn-draw';
    draft.drawnChoices = null;
    draft.lastEffect = null;
    return;
  }

  current.jellyfishLocked = false;
  draft.currentSeat = (draft.currentSeat + 1) % draft.players.length;
  draft.phase = 'turn-draw';
  draft.drawnChoices = null;
  draft.lastEffect = null;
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
    const actions: ActionKind[] = ['ready'];
    if (state.pepper?.pendingChoice?.seat === seat) {
      actions.push('pepper-keep');
    }
    return actions;
  }
  if (state.phase === 'pending-steal' && state.pendingSteal) {
    const pending = state.pendingSteal;
    const actions: ActionKind[] = [];
    if (seat === pending.victimSeat) {
      if (pending.stage === 'arrange') {
        actions.push('steal-preview', 'steal-ready');
      }
      actions.push('steal-emote');
    }
    if (seat === pending.thiefSeat) {
      if (pending.stage === 'choose') {
        actions.push('steal-pick', 'steal-confirm');
      }
      actions.push('steal-emote');
    }
    return actions;
  }
  if (seat !== state.currentSeat) {
    return [];
  }
  if (state.starterReveal) {
    return ['confirm-starter'];
  }
  switch (state.phase) {
    case 'turn-draw': {
      const player = requirePlayer(state, seat);
      const actions: ActionKind[] = [];
      if (state.deck.length > 0) {
        actions.push('draw-deck');
      }
      if (!player.jellyfishLocked && (state.discards[0].length > 0 || state.discards[1].length > 0)) {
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
      const waterRodeo = hasPepperEffect(state, seat, 'water-rodeo');
      const actions: ActionKind[] = ['end-turn'];
      if (state.extraTurns > 0) {
        if (state.deck.length > 0) {
          actions.push('draw-deck');
        }
        if (state.discards[0].length > 0 || state.discards[1].length > 0) {
          actions.push('take-discard');
        }
      }
      if (!player.jellyfishLocked && hasAnyDuo(player, state.rules, waterRodeo)) {
        actions.push('play-duo');
        if (player.hand.some((card) => card.type === 'starfish')) {
          actions.push('play-trio');
        }
      }
      if (
        !player.jellyfishLocked &&
        hasPepperEffect(state, seat, 'coral-reef') &&
        player.hand.some((card) => card.type === 'shell')
      ) {
        actions.push('coral-shell');
      }
      if (
        !player.jellyfishLocked &&
        !isLastChanceSeat(state, seat) &&
        cardPointsOf(player, state) >= declareThreshold(state, seat)
      ) {
        actions.push('declare');
      }
      return actions;
    }
    case 'pending-lobster':
      return ['lobster-pick'];
    case 'pending-rodeo':
      return state.pendingRodeo?.kind === 'steal-pair' ? ['rodeo-steal'] : ['rodeo-swap'];
    case 'pending-angelfish':
      return ['angelfish-take'];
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
