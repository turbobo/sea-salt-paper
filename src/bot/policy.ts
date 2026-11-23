import type { CardRef } from '../core/cards';
import type { Action, DuoKind } from '../core/types';
import { scoreCards } from '../core/scoring';
import type { BotLevel, BotObservation } from './types';
import {
  cardGain,
  cardPointsOf,
  cardValue,
  partnerCount,
  pickDiscardPile,
  publicCardValue,
} from './valuation';
import {
  buildPublicKnowledge,
  cardThreat,
  opponentThreat,
  type PublicKnowledge,
} from './public-knowledge';

interface DuoOption {
  kind: DuoKind;
  cards: [CardRef, CardRef];
  priority: number;
}

function randomPick<T>(items: readonly T[], random: () => number): T | null {
  if (items.length === 0) {
    return null;
  }
  const index = Math.min(items.length - 1, Math.floor(random() * items.length));
  return items[index] ?? null;
}

function duoOptions(observation: BotObservation): DuoOption[] {
  const hand = observation.hand;
  const options: DuoOption[] = [];

  for (const type of ['crab', 'boat', 'fish'] as const) {
    const matches = hand.filter((card) => card.type === type);
    const first = matches[0];
    const second = matches[1];
    if (!first || !second) {
      continue;
    }
    const priority =
      type === 'boat'
        ? 3.2
        : type === 'crab'
          ? 2.4 + Math.max(
              observation.discards[0].top ? publicCardValue(observation.discards[0].top) : 0,
              observation.discards[1].top ? publicCardValue(observation.discards[1].top) : 0,
            )
          : 1.8;
    options.push({ kind: type, cards: [first, second], priority });
  }

  const shark = hand.find((card) => card.type === 'shark');
  const swimmer = hand.find((card) => card.type === 'swimmer');
  if (shark && swimmer) {
    options.push({ kind: 'shark-swimmer', cards: [shark, swimmer], priority: 1.6 });
  }

  return options.sort((left, right) => right.priority - left.priority);
}

function hardScarcity(observation: BotObservation, card: CardRef, knowledge: PublicKnowledge): number {
  const typeRemaining = knowledge.remainingByType[card.type];
  const typeBonus = typeRemaining === 0 ? 0.35 : typeRemaining === 1 ? 0.2 : 0;
  const colorBonus = knowledge.remainingByColor[card.color] <= 1 ? 0.1 : 0;
  const sameColor = [...observation.hand, ...observation.table].some(
    (item) => item.color === card.color,
  )
    ? 0.12
    : 0;
  return typeBonus + colorBonus + sameColor;
}

function hardCardValue(
  observation: BotObservation,
  card: CardRef,
  knowledge: PublicKnowledge,
): number {
  return cardValue(observation, card) + hardScarcity(observation, card, knowledge);
}

function hardDuoPriority(
  option: DuoOption,
  observation: BotObservation,
  knowledge: PublicKnowledge,
): number {
  if (option.kind === 'boat') {
    return 3.4;
  }
  if (option.kind === 'crab') {
    const topValue = observation.discards.reduce((best, pile) => {
      if (!pile.top) {
        return best;
      }
      return Math.max(best, hardCardValue(observation, pile.top, knowledge));
    }, 0);
    return 2.1 + topValue * 0.8;
  }
  if (option.kind === 'fish') {
    return observation.deckCount > 0 ? 1.5 + knowledge.unseenAverageValue * 0.5 : 0.4;
  }
  const targets = eligibleStealTargets(observation);
  const maxHand = targets.reduce((best, target) => Math.max(best, target.handCount), 0);
  return targets.length > 0 ? 1.3 + maxHand * 0.18 : 0.4;
}

function immediateDuoForCard(
  observation: BotObservation,
  card: CardRef,
  knowledge: PublicKnowledge,
): number {
  const projected: BotObservation = {
    ...observation,
    hand: [...observation.hand, card],
  };
  const options = duoOptions(projected)
    .filter((option) => option.cards.some((item) => item.cardId === card.cardId))
    .map((option) => ({
      ...option,
      priority: hardDuoPriority(option, observation, knowledge),
    }))
    .sort((left, right) => right.priority - left.priority);
  return options[0]?.priority ?? 0;
}

function hardKeepValue(
  observation: BotObservation,
  card: CardRef,
  knowledge: PublicKnowledge,
): number {
  const base = cardGain([...observation.hand, ...observation.table], card);
  const effect = immediateDuoForCard(observation, card, knowledge);
  return base + hardScarcity(observation, card, knowledge) + effect * 0.35;
}

function chooseDuo(
  observation: BotObservation,
  level: BotLevel,
  random: () => number,
  knowledge: PublicKnowledge | null,
): DuoOption | null {
  let options = duoOptions(observation);
  if (level === 'hard' && knowledge) {
    options = options
      .map((option) => ({
        ...option,
        priority: hardDuoPriority(option, observation, knowledge),
      }))
      .sort((left, right) => right.priority - left.priority);
  }
  if (level === 'easy' && options.length > 1 && random() < 0.35) {
    return randomPick(options, random);
  }
  return options[0] ?? null;
}

function eligibleStealTargets(observation: BotObservation) {
  return observation.players.filter(
    (player) =>
      player.seat !== observation.seat &&
      player.handCount > 0 &&
      !player.protected,
  );
}

function chooseStealTarget(
  observation: BotObservation,
  level: BotLevel,
  knowledge: PublicKnowledge | null,
): number | undefined {
  const targets = eligibleStealTargets(observation).sort((left, right) => {
    if (level === 'hard' && knowledge) {
      if (right.handCount !== left.handCount) {
        return right.handCount - left.handCount;
      }
      const threatDelta = opponentThreat(right, knowledge) - opponentThreat(left, knowledge);
      if (threatDelta !== 0) {
        return threatDelta;
      }
    }
    return right.score - left.score;
  });
  return targets[0]?.seat;
}

function actionForDuo(
  option: DuoOption,
  observation: BotObservation,
  level: BotLevel,
  knowledge: PublicKnowledge | null,
): Action {
  if (option.kind === 'shark-swimmer') {
    const targetSeat = chooseStealTarget(observation, level, knowledge);
    return {
      kind: 'play-duo',
      cardIds: [option.cards[0].cardId, option.cards[1].cardId],
      ...(targetSeat === undefined ? {} : { targetSeat }),
    };
  }
  return {
    kind: 'play-duo',
    cardIds: [option.cards[0].cardId, option.cards[1].cardId],
  };
}

function chooseDrawAction(
  observation: BotObservation,
  level: BotLevel,
  random: () => number,
  knowledge: PublicKnowledge | null,
): Action | null {
  const takeOptions = observation.discards
    .map((pile, index) => {
      if (!pile.top) {
        return null;
      }
      return {
        pile: index as 0 | 1,
        value:
          level === 'hard' && knowledge
            ? hardCardValue(observation, pile.top, knowledge)
            : cardValue(observation, pile.top),
        pairs: partnerCount(observation.hand, pile.top) > 0,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .sort((left, right) => right.value - left.value);

  const bestTake = takeOptions[0] ?? null;
  const drawThreshold = level === 'easy' ? 2.3 : level === 'hard' ? 1.45 : 1.8;

  if (observation.deckCount === 0) {
    if (bestTake) {
      return { kind: 'take-discard', pile: bestTake.pile };
    }
    return observation.legalActions.includes('end-turn') ? { kind: 'end-turn' } : null;
  }

  if (bestTake && (bestTake.value >= drawThreshold || bestTake.pairs)) {
    return { kind: 'take-discard', pile: bestTake.pile };
  }

  if (level === 'easy' && bestTake && random() < 0.25) {
    return { kind: 'take-discard', pile: bestTake.pile };
  }

  return observation.legalActions.includes('draw-deck') ? { kind: 'draw-deck' } : null;
}

function chooseHardDiscardPile(
  observation: BotObservation,
  knowledge: PublicKnowledge,
): 0 | 1 {
  const [left, right] = observation.discards;
  if (left.count === 0) {
    return 0;
  }
  if (right.count === 0) {
    return 1;
  }
  const nextPlayer = observation.players[knowledge.nextSeat];
  const threatOf = (pile: (typeof observation.discards)[number]): number =>
    pile.top ? cardThreat(pile.top, nextPlayer, knowledge) : -1;
  return threatOf(right) > threatOf(left) ? 1 : 0;
}

function chooseKeepAction(
  observation: BotObservation,
  level: BotLevel,
  random: () => number,
  knowledge: PublicKnowledge | null,
): Action | null {
  const choices = observation.drawnChoices ?? [];
  const first = choices[0];
  const second = choices[1];
  if (!first || !second) {
    return null;
  }

  let firstValue = cardValue(observation, first);
  let secondValue = cardValue(observation, second);
  if (level === 'hard' && knowledge) {
    const nextPlayer = observation.players[knowledge.nextSeat];
    const exposure = (card: CardRef): number =>
      cardThreat(card, nextPlayer, knowledge) * 0.5;
    firstValue = hardKeepValue(observation, first, knowledge) - exposure(second);
    secondValue = hardKeepValue(observation, second, knowledge) - exposure(first);
  }

  let keep = firstValue >= secondValue ? first : second;
  if (level === 'easy' && random() < 0.3) {
    keep = keep.cardId === first.cardId ? second : first;
  }
  const discard = keep.cardId === first.cardId ? second : first;
  return {
    kind: 'choose-keep',
    cardId: keep.cardId,
    pile:
      level === 'hard' && knowledge
        ? chooseHardDiscardPile(observation, knowledge)
        : pickDiscardPile(observation, discard),
  };
}

function chooseCrabOpen(
  observation: BotObservation,
  level: BotLevel,
  random: () => number,
  knowledge: PublicKnowledge | null,
): Action | null {
  const options = observation.discards
    .map((pile, index) => {
      if (pile.count === 0) {
        return null;
      }
      const topValue =
        level === 'hard' && knowledge && pile.top
          ? hardCardValue(observation, pile.top, knowledge)
          : pile.top
            ? publicCardValue(pile.top)
            : 0;
      return {
        pile: index as 0 | 1,
        value: topValue + Math.min(pile.count, 8) * 0.05,
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  if (options.length === 0) {
    // 两堆皆空时引擎会把翻堆解析回行动阶段，选 0 可以继续推进。
    return { kind: 'crab-open', pile: 0 };
  }
  const selected =
    level === 'easy' && random() < 0.35
      ? randomPick(options, random)
      : [...options].sort((left, right) => right.value - left.value)[0];
  return selected ? { kind: 'crab-open', pile: selected.pile } : null;
}

function chooseCrabPick(
  observation: BotObservation,
  level: BotLevel,
  knowledge: PublicKnowledge | null,
): Action | null {
  const options = observation.crabOptions ?? [];
  const best = options
    .map((card) => ({
      card,
      value:
        level === 'hard' && knowledge
          ? hardKeepValue(observation, card, knowledge)
          : cardValue(observation, card),
    }))
    .sort((left, right) => right.value - left.value)[0];
  return best ? { kind: 'crab-pick', cardId: best.card.cardId } : null;
}

function chooseDeclare(
  observation: BotObservation,
  level: BotLevel,
  knowledge: PublicKnowledge | null,
): Action | null {
  if (!observation.legalActions.includes('declare')) {
    return null;
  }

  const ownCards = [...observation.hand, ...observation.table];
  const ownPoints = cardPointsOf(ownCards);
  if (level !== 'hard') {
    return { kind: 'declare', mode: 'stop' };
  }

  // 挑战难度只在明显领先、颜色奖励高且总分仍落后时尝试最后一搏。
  const opponents = observation.players.filter((player) => player.seat !== observation.seat);
  const estimatedOpponent = opponents.reduce((best, player) => {
    if (knowledge) {
      return Math.max(best, opponentThreat(player, knowledge));
    }
    const tablePoints = scoreCards(player.table).cardPoints;
    return Math.max(best, tablePoints + Math.min(player.handCount, 4) * 1.2);
  }, 0);
  const colorBonus = scoreCards(ownCards).colorBonus;
  if (
    observation.score + ownPoints < observation.targetScore &&
    ownPoints >= estimatedOpponent + 3 &&
    colorBonus >= 4
  ) {
    return { kind: 'declare', mode: 'last-chance' };
  }
  return { kind: 'declare', mode: 'stop' };
}

export function chooseBotAction(
  observation: BotObservation,
  level: BotLevel,
  random: () => number = Math.random,
): Action | null {
  const legal = new Set(observation.legalActions);
  const knowledge = level === 'hard' ? buildPublicKnowledge(observation) : null;

  if (legal.has('confirm-starter')) {
    return { kind: 'confirm-starter' };
  }
  if (legal.has('choose-keep')) {
    return chooseKeepAction(observation, level, random, knowledge);
  }
  if (legal.has('crab-open')) {
    return chooseCrabOpen(observation, level, random, knowledge);
  }
  if (legal.has('crab-pick')) {
    return chooseCrabPick(observation, level, knowledge);
  }
  if (observation.phase === 'turn-draw') {
    const drawAction = chooseDrawAction(observation, level, random, knowledge);
    if (drawAction) {
      return drawAction;
    }
  }
  if (legal.has('play-duo')) {
    const duo = chooseDuo(observation, level, random, knowledge);
    if (duo) {
      return actionForDuo(duo, observation, level, knowledge);
    }
  }
  if (legal.has('declare')) {
    return chooseDeclare(observation, level, knowledge);
  }
  if (legal.has('end-turn')) {
    return { kind: 'end-turn' };
  }
  if (legal.has('ready')) {
    return { kind: 'ready', seat: observation.seat };
  }
  return null;
}
