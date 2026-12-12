import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { CardView } from '../components/CardView';
import { CardPreview } from '../components/CardPreview';
import { getStarterColor } from '../../core/starter';
import { CompassMark } from '../components/CompassMark';
import { HandoffOverlay } from '../components/HandoffOverlay';
import { TurnStamp } from '../components/TurnStamp';
import { MyCardsSheet } from '../components/MyCardsSheet';
import { TurnNotice } from '../components/TurnNotice';
import { SeatCard } from '../components/SeatCard';
import { PileView, DeckPile } from '../components/PileView';
import { HandFan } from '../components/HandFan';
import { PublicPlayNotice } from '../components/PublicPlayNotice';
import { RulesSheet } from '../components/RulesSheet';
import { GameLogSheet } from '../components/GameLogSheet';
import { GameLogTicker, PileLogBar } from '../components/GameLogTicker';
import { CardFlight, type CardFlightSpec } from '../components/CardFlight';
import { StealFx, type StealFxSpec } from '../components/StealFx';
import { ScrollAffordance, useScrollAffordance } from '../components/ScrollAffordance';
import { findNewPair, formatScoreDelta, planFlight, prefersReducedMotion } from '../motion';
import { StarterDraw } from '../components/StarterDraw';
import { EmojiPanel } from '../components/EmojiPanel';
import { ToolsMenu } from '../components/ToolsMenu';
import { StealRitual } from '../components/StealRitual';
import { StealPrepSheet } from '../components/StealPrepSheet';
import {
  hasSeenStealIntro,
  markStealIntroSeen,
  type StealIntroRole,
} from '../steal-novice';
import { readEmojiMuted, writeEmojiMuted } from '../emoji';
import { addHistoryEntry, readHistory, writeHistory, type HistoryEntry } from '../history';
import { formatActionNotice, type ActionNoticeCopy } from '../action-copy';
import {
  AngelfishSheet,
  CoralShellSheet,
  CrabSheet,
  DeclareSheet,
  LobsterSheet,
  GameOverSheet,
  RodeoStealSheet,
  RodeoSwapSheet,
  RoundResultSheet,
  SharkTargetSheet,
  PublicTableSheet,
} from '../components/TableSheets';
import { DrawTray, type DrawTarget } from '../components/DrawTray';
import { useGameView } from '../hooks/useGameView';
import { createHotseatSession, type GameSession } from '../../net/game-session';
import { getDuoKind } from '../../core/engine';
import { readExtraMode, readStealMode, rulesForMode } from '../game-mode';
import { scoreCardsWithSources } from '../../core/scoring';
import { getCardDetail } from '../card-details';
import {
  duoEffectText,
  duoPartners,
  duoShortName,
  duoTargetNotice,
  findDuo,
  isMixedDuo,
} from '../duo-hints';
import { getStealTargets, getPairStealTargets, hasTablePair } from '../shark-targets';
import { PEPPER_EVENTS } from '../../core/pepper';
import { toUserError } from '../error-copy';
import { formatPrivateEffect } from '../effect-copy';
import { playSound, readSoundEnabled, writeSoundEnabled } from '../sound';
import { getGoalProgress, getNextStarterName } from '../round-goal';
import { getTurnNotice, type TurnNoticeMode, type TurnSnapshot } from '../turn-notice-state';
import { getLastChanceRemaining, getWaitingHint, isNextSeat, needsEndTurnConfirmation } from '../turn-actions';
import { markNetLogIncident, netLog } from '../../net/net-log';
import { getDrawChoiceHint, getForcedDiscardPile } from '../draw-choice-hints';
import { findObtainedCard, resolveObtainedTag } from '../obtain-source';
import type {
  Action,
  AutoPlayNotice,
  DuoKind,
  EmojiEvent,
  PepperEventId,
  Phase,
  PublicPickNotice,
  PublicPlayEvent,
  PublicPlayer,
} from '../../core/types';
import { CARD_COLORS, type CardRef } from '../../core/cards';
import { UI, CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';

const PLAYER_NAMES = ['你', '阿福', '小美', '大壮'];

const DUO_LABELS: Record<DuoKind, string> = {
  crab: '翻堆取牌',
  boat: '额外回合',
  fish: '抽 1 张',
  'shark-swimmer': '偷一张',
  'jellyfish-swimmer': '水母锁对手',
  'lobster-crab': '顶 5 选 1',
  'swimmer-pair': 'Water Rodeo',
  'shark-pair': 'Water Rodeo',
  'starfish-trio': '海星三人组',
};

function readPlayerCount(): number {
  try {
    const value = Number(new URLSearchParams(window.location.search).get('players'));
    return value >= 2 && value <= 4 ? value : 3;
  } catch (error) {
    return 3;
  }
}

function chunk<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

export function GameTable({
  session,
  title,
  onExit,
  connectionNotice,
  remoteNotice,
  skipExitGuard = false,
  declareHint,
  tutorialMode = false,
  tutorialCoach,
  diagnostics = false,
}: {
  session: GameSession;
  title?: string;
  onExit?: () => void;
  connectionNotice?: string;
  remoteNotice?: { id: number; text: string };
  skipExitGuard?: boolean;
  declareHint?: string;
  tutorialMode?: boolean;
  tutorialCoach?: ReactNode;
  diagnostics?: boolean;
}) {
  const view = useGameView(session);
  const { publicState, privateState } = view;
  const viewSeat = privateState.seat;
  const me = publicState.players[viewSeat];
  const playerCount = publicState.players.length;
  const goal = getGoalProgress(me?.score ?? 0, playerCount);
  const targetScore = goal.target;
  const currentPlayer = publicState.players[publicState.currentSeat];
  const isMyTurn = publicState.currentSeat === viewSeat;
  const botSeats = view.local?.botSeats ?? [];
  const botThinkingSeat = view.local?.thinkingSeat ?? null;
  const currentBotThinking = botThinkingSeat === publicState.currentSeat;
  const phase = publicState.phase;
  const opponents = publicState.players.filter((player) => player.seat !== viewSeat);
  const [selected, setSelected] = useState<string[]>([]);
  const [previewCardId, setPreviewCardId] = useState<string | null>(null);
  const [drawKeepId, setDrawKeepId] = useState('');
  const [drawSelectedId, setDrawSelectedId] = useState<string | null>(null);
  const [drawTarget, setDrawTarget] = useState<DrawTarget | null>(null);
  const [drawTraySlot, setDrawTraySlot] = useState<{
    top: number;
    maxHeight: number;
    left?: number;
    width?: number;
  } | null>(null);
  const [declareOpen, setDeclareOpen] = useState(false);
  const [coralOpen, setCoralOpen] = useState(false);
  const [myCardsOpen, setMyCardsOpen] = useState(false);
  const [endTurnArmed, setEndTurnArmed] = useState(false);
  const endTurnArmedAtRef = useRef(0);
  const drawCommitAtRef = useRef(0);
  const [sharkTargetOpen, setSharkTargetOpen] = useState(false);
  const [pendingSharkDuo, setPendingSharkDuo] = useState<[string, string] | null>(null);
  const [sharkTargeting, setSharkTargeting] = useState(false);
  const [publicPlayQueue, setPublicPlayQueue] = useState<PublicPlayEvent[]>([]);
  const [activePublicPlay, setActivePublicPlay] = useState<PublicPlayEvent | null>(null);
  const [opponentTableSeat, setOpponentTableSeat] = useState<number | null>(null);
  const seenPublicPlayRef = useRef<number | null>(null);
  const publicPlayInitRef = useRef(false);
  const [logOpen, setLogOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiMuted, setEmojiMuted] = useState(readEmojiMuted);
  const [activeEmojis, setActiveEmojis] = useState<Record<number, EmojiEvent>>({});
  const emojiTimersRef = useRef(new Map<number, number>());
  const seenEmojiRef = useRef<number | null>(null);
  const emojiInitRef = useRef(false);
  const emojiEventId = publicState.emojiEvent?.id ?? null;

  const clearEmojiTimer = (seat: number) => {
    const timer = emojiTimersRef.current.get(seat);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      emojiTimersRef.current.delete(seat);
    }
  };

  useEffect(() => {
    if (!emojiInitRef.current) {
      emojiInitRef.current = true;
      seenEmojiRef.current = emojiEventId;
      return;
    }
    const event = publicState.emojiEvent;
    if (!event) {
      seenEmojiRef.current = null;
      for (const timer of emojiTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      emojiTimersRef.current.clear();
      setActiveEmojis({});
      return;
    }
    if (event.id === seenEmojiRef.current) {
      return;
    }
    seenEmojiRef.current = event.id;
    if (event.seat !== viewSeat && emojiMuted) {
      return;
    }
    setActiveEmojis((previous) => ({ ...previous, [event.seat]: event }));
    clearEmojiTimer(event.seat);
    const timer = window.setTimeout(() => {
      setActiveEmojis((previous) => {
        if (previous[event.seat]?.id !== event.id) {
          return previous;
        }
        const next = { ...previous };
        delete next[event.seat];
        return next;
      });
      emojiTimersRef.current.delete(event.seat);
    }, 1800);
    emojiTimersRef.current.set(event.seat, timer);
  }, [emojiEventId, emojiMuted, viewSeat]);

  useEffect(() => {
    if (!emojiMuted) {
      return;
    }
    setActiveEmojis((previous) => {
      const next: Record<number, EmojiEvent> = {};
      if (previous[viewSeat]) {
        next[viewSeat] = previous[viewSeat];
      }
      return next;
    });
  }, [emojiMuted, viewSeat]);

  useEffect(() => {
    const timers = emojiTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        window.clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);
  const [starterDrawVisible, setStarterDrawVisible] = useState(
    () => publicState.round === 1 && publicState.starterReveal !== null,
  );
  useEffect(() => {
    // 房主重开一局时访客不会走本地 restart，必须跟随新视图重新打开抽签浮层。
    if (publicState.starterReveal) {
      setStarterDrawVisible(true);
    }
  }, [publicState.starterReveal]);
  const [rulesOpen, setRulesOpen] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('rules') === 'open';
    } catch (error) {
      return false;
    }
  });
  const [error, setError] = useState('');
  useEffect(() => {
    if (!error) {
      return;
    }
    const timer = window.setTimeout(() => setError(''), 3500);
    return () => window.clearTimeout(timer);
  }, [error]);
  useEffect(() => {
    if (remoteNotice) {
      setError(remoteNotice.text);
    }
  }, [remoteNotice]);
  useEffect(() => {
    if (!endTurnArmed) {
      return;
    }
    const timer = window.setTimeout(() => setEndTurnArmed(false), 3500);
    return () => window.clearTimeout(timer);
  }, [endTurnArmed]);
  useEffect(() => {
    setEndTurnArmed(false);
    setSharkTargetOpen(false);
    setPendingSharkDuo(null);
    setOpponentTableSeat(null);
  }, [phase, viewSeat, publicState.round]);
  useEffect(() => {
    const event = publicState.playEvent;
    if (!publicPlayInitRef.current) {
      publicPlayInitRef.current = true;
      seenPublicPlayRef.current = event?.id ?? null;
      return;
    }
    if (!event) {
      seenPublicPlayRef.current = null;
      setActivePublicPlay(null);
      setPublicPlayQueue([]);
      return;
    }
    if (event.id === seenPublicPlayRef.current) {
      return;
    }
    seenPublicPlayRef.current = event.id;
    setPublicPlayQueue((previous) => [...previous, event].slice(-3));
  }, [publicState.playEvent]);
  useEffect(() => {
    if (activePublicPlay || publicPlayQueue.length === 0) {
      return;
    }
    const [next, ...rest] = publicPlayQueue;
    setActivePublicPlay(next ?? null);
    setPublicPlayQueue(rest);
  }, [activePublicPlay, publicPlayQueue]);
  useEffect(() => {
    if (!activePublicPlay) {
      return;
    }
    const timer = window.setTimeout(() => setActivePublicPlay(null), 2200);
    return () => window.clearTimeout(timer);
  }, [activePublicPlay]);
  useEffect(() => {
    if (phase === 'round-end' || phase === 'game-over') {
      setActivePublicPlay(null);
      setPublicPlayQueue([]);
    }
  }, [phase]);
  const historyWrittenRef = useRef(false);
  useEffect(() => {
    if (phase !== 'game-over' || publicState.winnerSeat === null) {
      historyWrittenRef.current = false;
      return;
    }
    if (historyWrittenRef.current) {
      return;
    }
    historyWrittenRef.current = true;
    const winner = publicState.players[publicState.winnerSeat];
    const entry: HistoryEntry = {
      id: `${Date.now()}-${publicState.winnerSeat}`,
      time: Date.now(),
      players: publicState.players.map((player) => ({
        name: player.name,
        score: player.score,
      })),
      winnerName: winner?.name ?? '?',
    };
    writeHistory(addHistoryEntry(readHistory(), entry));
  }, [phase, publicState.winnerSeat, publicState.players]);
  const [autoPlayNotice, setAutoPlayNotice] = useState<AutoPlayNotice | null>(null);
  const seenAutoPlayRef = useRef<number | null>(null);
  const autoPlayInitRef = useRef(false);
  const autoPlayId = publicState.autoPlay?.id ?? null;
  useEffect(() => {
    if (!autoPlayInitRef.current) {
      autoPlayInitRef.current = true;
      seenAutoPlayRef.current = autoPlayId;
      return;
    }
    const event = publicState.autoPlay;
    if (!event) {
      seenAutoPlayRef.current = null;
      setAutoPlayNotice(null);
      return;
    }
    if (event.id !== seenAutoPlayRef.current) {
      seenAutoPlayRef.current = event.id;
      setAutoPlayNotice(event);
    }
    const timer = window.setTimeout(() => setAutoPlayNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [autoPlayId]);
  const [publicPickNotice, setPublicPickNotice] = useState<PublicPickNotice | null>(null);
  const seenPublicPickRef = useRef<number | null>(null);
  const publicPickInitRef = useRef(false);
  const publicPickId = publicState.publicPick?.id ?? null;
  useEffect(() => {
    if (!publicPickInitRef.current) {
      publicPickInitRef.current = true;
      seenPublicPickRef.current = publicPickId;
      return;
    }
    const event = publicState.publicPick;
    if (!event) {
      seenPublicPickRef.current = null;
      setPublicPickNotice(null);
      return;
    }
    if (event.id !== seenPublicPickRef.current) {
      seenPublicPickRef.current = event.id;
      setPublicPickNotice(event);
    }
    const timer = window.setTimeout(() => setPublicPickNotice(null), 3200);
    return () => window.clearTimeout(timer);
  }, [publicPickId]);
  const [actionNotice, setActionNotice] = useState<ActionNoticeCopy | null>(null);
  const [recentPile, setRecentPile] = useState<0 | 1 | null>(null);
  const seenLogIdRef = useRef<number | null>(null);
  const actionInitRef = useRef(false);
  const lastLog = publicState.eventLog[publicState.eventLog.length - 1] ?? null;
  const lastLogId = lastLog?.id ?? null;
  useEffect(() => {
    if (!actionInitRef.current) {
      actionInitRef.current = true;
      seenLogIdRef.current = lastLogId;
      return;
    }
    if (!lastLog || lastLog.id === seenLogIdRef.current) {
      if (!lastLog) {
        setActionNotice(null);
      }
      return;
    }
    seenLogIdRef.current = lastLog.id;
    // 只给其他玩家提示拿牌/弃牌动作（操作者自己刚点过，不重复打扰）
    if (lastLog.seat === viewSeat) {
      return;
    }
    const copy = formatActionNotice(lastLog, publicState.players);
    if (!copy) {
      return;
    }
    setActionNotice(copy);
    if (copy.pile !== undefined) {
      setRecentPile(copy.pile);
      window.setTimeout(() => setRecentPile(null), 900);
    }
    const timer = window.setTimeout(() => setActionNotice(null), 1600);
    return () => window.clearTimeout(timer);
  }, [lastLogId]);
  const requiresHandoff = session.requiresHandoff === true;
  const [handoffSeat, setHandoffSeat] = useState<number | null>(
    requiresHandoff ? viewSeat : null,
  );
  const handoffKeyRef = useRef<string | null>(null);
  const [turnNotice, setTurnNotice] = useState<TurnNoticeMode | null>(null);
  const turnSnapshotRef = useRef<TurnSnapshot | null>(null);
  const [privateNotice, setPrivateNotice] = useState<{ seat: number; text: string } | null>(null);
  const privateEffectKeyRef = useRef<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(readSoundEnabled);

  useLayoutEffect(() => {
    if (!requiresHandoff) {
      return;
    }
    const key = `${publicState.round}:${viewSeat}`;
    if (handoffKeyRef.current !== key) {
      handoffKeyRef.current = key;
      setHandoffSeat(viewSeat);
    }
  }, [requiresHandoff, publicState.round, viewSeat]);

  useEffect(() => {
    const next: TurnSnapshot = {
      active: isMyTurn,
      seat: viewSeat,
      round: publicState.round,
      phase,
    };
    const mode = getTurnNotice(turnSnapshotRef.current, next);
    turnSnapshotRef.current = next;
    if (!mode || (requiresHandoff && mode !== 'extra')) {
      return;
    }
    setTurnNotice(mode);
    playSound('turn');
  }, [isMyTurn, viewSeat, publicState.round, phase, requiresHandoff]);

  useEffect(() => {
    if (!turnNotice) {
      return;
    }
    const timer = window.setTimeout(() => setTurnNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [turnNotice]);

  const lastEffect = privateState.lastEffect;
  const stolenNotice =
    privateNotice !== null &&
    lastEffect?.type === 'steal' &&
    lastEffect.fromSeat === viewSeat;
  const effectKey = lastEffect
    ? `${lastEffect.type}:${lastEffect.seat}:${lastEffect.card.cardId}:${lastEffect.fromSeat ?? ''}`
    : null;
  useEffect(() => {
    if (!lastEffect || !effectKey) {
      setPrivateNotice(null);
      return;
    }
    if (privateEffectKeyRef.current === effectKey) {
      return;
    }
    privateEffectKeyRef.current = effectKey;
    setPrivateNotice({
      seat: viewSeat,
      text: formatPrivateEffect(lastEffect, viewSeat, publicState.players),
    });
    const timer = window.setTimeout(() => setPrivateNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [effectKey]);

  useEffect(() => {
    if (requiresHandoff) {
      return;
    }
    const originalTitle = document.title;
    let changed = false;
    const syncTitle = () => {
      if (document.visibilityState === 'hidden' && isMyTurn) {
        document.title = '轮到你 · 海盐折纸';
        changed = true;
      } else if (changed) {
        document.title = originalTitle;
        changed = false;
      }
    };
    syncTitle();
    document.addEventListener('visibilitychange', syncTitle);
    return () => {
      document.removeEventListener('visibilitychange', syncTitle);
      if (changed) {
        document.title = originalTitle;
      }
    };
  }, [isMyTurn, requiresHandoff]);

  const myCards = privateState.hand;
  const myTable = me?.table ?? [];
  const pepper = publicState.pepper;
  const pepperHas = (eventId: NonNullable<typeof pepper>['active']) =>
    pepper?.active === eventId || pepper?.owners[viewSeat] === eventId;
  const waterRodeo = pepperHas('water-rodeo');
  const activePepper = pepper?.active ? PEPPER_EVENTS[pepper.active] : null;
  const awardedPepper = pepper?.lastAward
    ? PEPPER_EVENTS[pepper.lastAward.eventId]
    : null;
  const pepperOwners: Array<{ seat: number; eventId: PepperEventId }> = [];
  (pepper?.owners ?? []).forEach((eventId, seat) => {
    if (eventId) {
      pepperOwners.push({ seat, eventId });
    }
  });
  const scoreOptions = {
    seahorse: Boolean(publicState.rules?.extraSalt),
    starfishTrioBonus: me?.starfishTrios ?? 0,
    shellDouble: pepperHas('dance-shells'),
    octopusOne: pepperHas('kraken'),
    mermaidsScore: !pepperHas('tornado'),
    waterRodeo,
  };
  const myTableGroups =
    me?.tableGroups?.map((group) =>
      group
        .map((cardId) => myTable.find((card) => card.cardId === cardId))
        .filter((card): card is CardRef => Boolean(card)),
    ).filter((group) => group.length > 0) ?? chunk(myTable, 2);
  const { breakdown: myScore, byCard: myCardScores } = scoreCardsWithSources(
    [...myCards, ...myTable],
    scoreOptions,
    myTableGroups,
  );
  const pairSlots: Array<CardRef[] | null> = Array.from(
    { length: 4 },
    (_, index) => myTableGroups[index] ?? null,
  );
  const pairsScroll = useScrollAffordance<HTMLDivElement>({
    itemSelector: '.gt-pair--chip',
    stepSelector: '.gt-pair--chip',
    gap: 8,
    updateKey: myTable.length,
  });
  const maxColorCount = Math.max(
    ...CARD_COLORS.map((color) => myScore.colorCounts[color]),
    0,
  );
  const declareThreshold = pepperHas('treasure-chest') ? 10 : 7;
  const declareProgress = Math.min(
    100,
    Math.round((myScore.cardPoints / declareThreshold) * 100),
  );
  const selectedCards = selected
    .map((id) => myCards.find((card) => card.cardId === id))
    .filter((card): card is NonNullable<typeof card> => Boolean(card));
  const duo = selectedCards.length === 2
    ? getDuoKind(selectedCards, publicState.rules, waterRodeo)
    : null;
  const ownCards = [...myCards, ...myTable];
  const drawnChoices = privateState.drawnChoices ?? [];
  const drawChoiceHints = new Map(
    drawnChoices.map((card) => [
      card.cardId,
      getDrawChoiceHint(card, myCards, ownCards, {
        rules: publicState.rules,
        waterRodeo,
        scoreOptions,
        mermaidWinAt: pepperHas('dance-mermaids') ? 3 : 4,
      }),
    ]),
  );
  const previewCard = previewCardId
    ? ([
        ...ownCards,
        ...drawnChoices,
        ...publicState.discards.filter((card): card is CardRef => Boolean(card)),
      ].find((card) => card.cardId === previewCardId) ?? null)
    : null;
  const opponentTablePlayer =
    opponentTableSeat === null
      ? null
      : (publicState.players.find((player) => player.seat === opponentTableSeat) ?? null);
  const selectedDetail =
    selectedCards.length === 1 && selectedCards[0]
      ? getCardDetail(selectedCards[0], ownCards)
      : null;
  const firstSelected = selectedCards[0] ?? null;
  const lockedByJellyfish = Boolean(me?.jellyfishLocked);
  const availableDuo =
    isMyTurn && phase === 'turn-action' && !lockedByJellyfish
      ? findDuo(myCards, publicState.rules, { waterRodeo })
      : null;
  const canDeclare = privateState.legalActions.includes('declare');
  const availableDuoName =
    availableDuo?.kind === 'shark-swimmer'
      ? '鲨鱼 + 游泳者'
      : availableDuo?.kind === 'jellyfish-swimmer'
        ? '水母 + 游泳者'
        : availableDuo?.kind === 'lobster-crab'
          ? '龙虾 + 螃蟹'
          : availableDuo?.kind === 'swimmer-pair'
            ? '游泳者 ×2'
            : availableDuo?.kind === 'shark-pair'
              ? '鲨鱼 ×2'
              : availableDuo
                ? CARD_NAMES[availableDuo.cards[0].type]
                : '';
  const availableDuoShortName = availableDuo ? duoShortName(availableDuo.kind) : '';
  const selectedDuoName = duo ? duoShortName(duo) : '';
  const selectedDuoAria =
    duo === 'shark-swimmer'
      ? '打出对子：鲨鱼 + 游泳者'
      : duo === 'jellyfish-swimmer'
        ? '打出对子：水母 + 游泳者'
        : duo === 'lobster-crab'
          ? '打出对子：龙虾 + 螃蟹'
          : duo === 'swimmer-pair'
            ? '打出对子：游泳者 ×2（水上竞技）'
            : duo === 'shark-pair'
              ? '打出对子：鲨鱼 ×2（水上竞技）'
              : duo && selectedCards[0]
                ? `打出对子：${CARD_NAMES[selectedCards[0].type]} ×2`
                : '打出对子';
  const selectedDuoTargetNotice = duo
    ? duoTargetNotice(duo, publicState.players, viewSeat)
    : null;
  const availableDuoTargetNotice = availableDuo
    ? duoTargetNotice(availableDuo.kind, publicState.players, viewSeat)
    : null;
  const stealDuoKind =
    duo === 'shark-swimmer' || duo === 'swimmer-pair' || duo === 'shark-pair' ? duo : null;
  const stealDuoHint =
    stealDuoKind === 'shark-swimmer'
      ? '偷 1 张'
      : stealDuoKind === 'swimmer-pair'
        ? '换 1 张'
        : stealDuoKind === 'shark-pair'
          ? '夺 1 组'
          : '';
  const stealTargets = sharkTargeting
    ? undefined
    : duo === 'shark-pair'
      ? getPairStealTargets(publicState.players, viewSeat)
      : stealDuoKind
        ? getStealTargets(publicState.players, viewSeat)
        : [];
  const stealTargetSeats = new Set((stealTargets ?? []).map((player) => player.seat));
  const targetingTargets = sharkTargeting
    ? duo === 'shark-pair'
      ? getPairStealTargets(publicState.players, viewSeat)
      : getStealTargets(publicState.players, viewSeat)
    : [];
  const targetingSeats = new Set(targetingTargets.map((player) => player.seat));
  const targetBlockedLabel = (target: PublicPlayer): string | undefined => {
    if (target.seat === viewSeat) {
      return undefined;
    }
    if ((target.coralShells ?? 0) > 0) {
      return '珊瑚护盾';
    }
    if (target.handCount === 0) {
      return '手牌为空';
    }
    if (target.revealedHand !== null) {
      return '已摊牌';
    }
    if (target.protected) {
      return '受保护';
    }
    if (duo === 'shark-pair' && !hasTablePair(target)) {
      return '无对子';
    }
    return undefined;
  };
  const sharkTargetRows = publicState.players
    .filter((player) => player.seat !== viewSeat)
    .map((player) => ({
      player,
      reason:
        duo && targetingSeats.has(player.seat)
          ? undefined
          : (targetBlockedLabel(player) ?? '不可选'),
    }));
  const endTurnReason = availableDuo
    ? `还有可打对子「${availableDuoName}」`
    : canDeclare
      ? '还可以宣言'
      : '没有其他操作';
  const suggestedIds =
    isMyTurn && selectedCards.length === 1 && firstSelected
      ? duoPartners(firstSelected, myCards, publicState.rules, { waterRodeo }).map(
          (card) => card.cardId,
        )
      : [];
  useEffect(() => {
    setEndTurnArmed(false);
    endTurnArmedAtRef.current = 0;
  }, [
    selected,
    previewCardId,
    rulesOpen,
    logOpen,
    myCardsOpen,
    declareOpen,
    coralOpen,
    emojiOpen,
    sharkTargetOpen,
    opponentTableSeat,
    handoffSeat,
  ]);

  useEffect(() => {
    if (!sharkTargeting) {
      return undefined;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        cancelSharkTargeting();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharkTargeting]);

  useEffect(() => {
    setSharkTargeting(false);
    setPendingSharkDuo(null);
  }, [phase, publicState.currentSeat]);

  const myLastChance = publicState.lastChancePendingSeats.includes(viewSeat);
  const lastChanceRemaining = getLastChanceRemaining(
    publicState.declared?.mode,
    publicState.lastChancePendingSeats,
    phase,
  );
  const lastChanceActive = lastChanceRemaining > 0;
  const canDraw =
    isMyTurn &&
    (privateState.legalActions.includes('draw-deck') ||
      privateState.legalActions.includes('take-discard'));
  const extraTurnDraw = isMyTurn && phase === 'turn-action' && canDraw;
  const choosing = isMyTurn && phase === 'turn-choice';
  // 选牌期间冻结日志条内容/高度，避免弹窗打开瞬间背景布局位移
  const frozenTickerLogRef = useRef(publicState.eventLog);
  useEffect(() => {
    if (!choosing) {
      frozenTickerLogRef.current = publicState.eventLog;
    }
  }, [choosing, publicState.eventLog]);
  const tickerLog = choosing ? frozenTickerLogRef.current : publicState.eventLog;
  const pilesRef = useRef<HTMLDivElement | null>(null);
  const [pileLogMode, setPileLogMode] = useState<'full' | 'hidden'>('hidden');
  const [pileLogRows, setPileLogRows] = useState<3 | 5>(3);
  useLayoutEffect(() => {
    const piles = pilesRef.current;
    if (!piles) {
      return;
    }
    const measure = () => {
      // 用视口高度决定 3/5 行，避免“隐藏日志 -> 状态入口出现 -> 桌台变矮 -> 继续隐藏”的循环。
      // 4 人局座位占高更多，最多 3 行，避免把牌堆/操作挤出两屏。
      const h = window.innerHeight;
      const rows: 3 | 5 | 0 =
        publicState.players.length >= 4
          ? h >= 520
            ? 3
            : 0
          : h >= 760
            ? 5
            : h >= 520
              ? 3
              : 0;
      const mode = rows ? 'full' : 'hidden';
      piles.dataset.logRows = String(rows || 3);
      piles.dataset.logMode = mode;
      const nextRows = rows === 5 ? 5 : 3;
      setPileLogRows((current) => (current === nextRows ? current : nextRows));
      setPileLogMode((current) => (current === mode ? current : mode));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
    };
  }, [
    phase,
    isMyTurn,
    publicState.deckCount,
    publicState.discardCounts[0],
    publicState.discardCounts[1],
    publicState.players.length,
    myCards.length,
  ]);
  const pilesEmpty: [boolean, boolean] = [
    publicState.discards[0] === null,
    publicState.discards[1] === null,
  ];
  const forcedPile = getForcedDiscardPile(pilesEmpty);
  const keepChoice =
    drawnChoices.find((card) => card.cardId === drawKeepId) ?? null;
  const drawnChoiceKey = drawnChoices.map((card) => card.cardId).join('|');
  useEffect(() => {
    drawCommitAtRef.current = 0;
    setDrawKeepId('');
    setDrawSelectedId(null);
    setDrawTarget(null);
  }, [drawnChoiceKey]);

  useLayoutEffect(() => {
    if (!choosing) {
      setDrawTraySlot(null);
      return undefined;
    }
    const measure = () => {
      const piles = document.querySelector('.gt-piles__row')?.getBoundingClientRect();
      const hand = document.querySelector('.gt-hand')?.getBoundingClientRect();
      if (!piles || !hand) {
        return;
      }
      if (hand.left >= piles.right - 4) {
        const top = hand.bottom + 4;
        const maxHeight = Math.max(56, window.innerHeight - top - 8);
        setDrawTraySlot({
          top,
          maxHeight,
          left: hand.left,
          width: hand.width,
        });
        return;
      }
      const top = piles.bottom + 2;
      const maxHeight = Math.max(56, hand.top - top - 2);
      setDrawTraySlot({ top, maxHeight });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [choosing, drawnChoiceKey, publicState.players.length]);

  const [obtainedReveal, setObtainedReveal] = useState<{
    card: CardRef;
    tag: string;
    seq: number;
  } | null>(null);
  const [handFlashId, setHandFlashId] = useState<string | null>(null);
  const [flights, setFlights] = useState<(CardFlightSpec & { id: number })[]>([]);
  const [pairLanding, setPairLanding] = useState<{ key: string; id: number } | null>(null);
  const [publicPairSeat, setPublicPairSeat] = useState<number | null>(null);
  const [stealFx, setStealFx] = useState<(StealFxSpec & { id: number }) | null>(null);
  const [stealPrep, setStealPrep] = useState<{
    role: StealIntroRole;
    reveal: 'veil' | 'open';
  } | null>(null);
  const [stealResult, setStealResult] = useState<{
    id: number;
    role: 'thief' | 'victim';
    card: CardRef;
    thiefName: string;
    victimName: string;
    thiefSeat: number;
    victimSeat?: number;
  } | null>(null);
  const [stolenGap, setStolenGap] = useState<{
    id: number;
    card: CardRef;
    thiefName: string;
  } | null>(null);
  const stolenGapSeqRef = useRef(0);
  const [scoreBump, setScoreBump] = useState<{ delta: number; id: number } | null>(null);
  const obtainSeqRef = useRef(0);
  const flightSeqRef = useRef(0);
  const pairLandingSeqRef = useRef(0);
  const pairOriginsRef = useRef(new Map<string, DOMRect>());
  const pairSeenRef = useRef(new Set<string>());
  const tableSnapshotRef = useRef<string | null>(null);
  const tableRoundRef = useRef<string | null>(null);
  const pulseTimersRef = useRef(new WeakMap<Element, number>());
  const stealFxSeqRef = useRef(0);
  const stealResultSeqRef = useRef(0);
  const stealResultSeenRef = useRef(new Set<string>());
  const bumpSeqRef = useRef(0);
  const revealTimerRef = useRef<number | null>(null);
  const lastDiscardIdRef = useRef<number | null | undefined>(undefined);
  const scoreSnapshotRef = useRef<{ seat: number; round: number; points: number } | null>(null);
  const handSnapshotRef = useRef<{
    seat: number;
    round: number;
    ids: Set<string>;
    phase: Phase;
  } | null>(null);

  // 中央浮层互斥：弹层/预览打开时收起入手卡；动作提示期间延后展示
  const publicStackActive = Boolean(
    activePublicPlay || autoPlayNotice || actionNotice || publicPickNotice || stealResult,
  );
  const sheetOpen = Boolean(
    declareOpen ||
      coralOpen ||
      myCardsOpen ||
      logOpen ||
      rulesOpen ||
      emojiOpen ||
      opponentTableSeat !== null ||
      previewCardId !== null ||
      sharkTargetOpen ||
      Boolean(publicState.pendingSteal && handoffSeat === null) ||
      Boolean(privateState.rodeoOptions) ||
      starterDrawVisible ||
      (requiresHandoff && handoffSeat !== null) ||
      (isMyTurn && phase === 'pending-crab') ||
      (isMyTurn && phase === 'pending-angelfish'),
  );
  // 与回合提示实际渲染条件保持一致，提示未显示时不做下移
  const turnNoticeVisible = Boolean(
    turnNotice &&
      (turnNotice === 'extra' || myLastChance) &&
      (!requiresHandoff || turnNotice === 'extra'),
  );
  const sheetOpenRef = useRef(sheetOpen);
  sheetOpenRef.current = sheetOpen;
  const publicStackRef = useRef(publicStackActive);
  publicStackRef.current = publicStackActive;
  const pendingRevealRef = useRef<{ card: CardRef; tag: string; seq: number } | null>(null);

  const deliverObtainReveal = (reveal: { card: CardRef; tag: string; seq: number }) => {
    if (sheetOpenRef.current) {
      return;
    }
    // 动作提示期间先挂起，等中央提示条清空再展示
    if (publicStackRef.current) {
      pendingRevealRef.current = reveal;
      return;
    }
    setObtainedReveal(reveal);
  };

  useEffect(() => {
    if (!sheetOpen) {
      return;
    }
    setObtainedReveal(null);
    pendingRevealRef.current = null;
  }, [sheetOpen]);

  useEffect(() => {
    if (sheetOpen || publicStackActive) {
      return;
    }
    const pending = pendingRevealRef.current;
    if (!pending) {
      return;
    }
    pendingRevealRef.current = null;
    setObtainedReveal(pending);
  }, [sheetOpen, publicStackActive]);

  const pulseElement = (element: Element | null, className: string) => {
    if (!element || prefersReducedMotion()) {
      return;
    }
    const previous = pulseTimersRef.current.get(element);
    if (previous !== undefined) {
      window.clearTimeout(previous);
    }
    element.classList.add(className);
    const timer = window.setTimeout(() => {
      element.classList.remove(className);
      pulseTimersRef.current.delete(element);
    }, 520);
    pulseTimersRef.current.set(element, timer);
  };

  const launchFlight = (
    card: CardRef,
    fromEl: Element | null,
    toEl: Element | null,
    options: {
      back?: boolean;
      size?: { width: number; height: number };
      fromRect?: DOMRect;
    } = {},
  ): number | null => {
    if ((!fromEl && !options.fromRect) || !toEl || prefersReducedMotion()) {
      return null;
    }
    const fromRect = options.fromRect ?? fromEl?.getBoundingClientRect();
    const toRect = toEl.getBoundingClientRect();
    if (!fromRect || toRect.width === 0 || toRect.height === 0) {
      return null;
    }
    flightSeqRef.current += 1;
    const flightId = flightSeqRef.current;
    const from = { x: fromRect.left + fromRect.width / 2, y: fromRect.top + fromRect.height / 2 };
    const to = { x: toRect.left + toRect.width / 2, y: toRect.top + toRect.height / 2 };
    const plan = planFlight(from, to);
    setFlights((list) => [
      ...list.slice(-1),
      {
        id: flightId,
        card,
        from,
        to,
        width: options.size?.width ?? (Math.round(toRect.width) || 64),
        height: options.size?.height ?? (Math.round(toRect.height) || 90),
        back: options.back ?? false,
        durationMs: plan.durationMs,
        arc: plan.arc,
      },
    ]);
    return plan.durationMs;
  };

  // 被偷者 / 偷牌者的抽取动画；旁观者由公共事件触发牌背飞行
  const stealFxKeyRef = useRef<string | null>(null);
  const stealFxInitRef = useRef(false);
  const publicStealFxRef = useRef<number | null>(null);
  const publicFishFxRef = useRef<number | null>(null);
  const publicPairFxRef = useRef<number | null>(null);
  const publicPairSoundRef = useRef<number | null>(activePublicPlay?.id ?? null);
  const mermaidSoundRef = useRef<string | null>(null);
  const stealEffect = privateState.lastEffect?.type === 'steal' ? privateState.lastEffect : null;
  const latestStealEvent = stealEffect
    ? [...(privateState.privateEvents ?? [])]
        .reverse()
        .find(
          (event) =>
            event.round === publicState.round &&
            event.actorSeat === stealEffect.seat &&
            event.victimSeat === stealEffect.fromSeat &&
            event.card.cardId === stealEffect.card.cardId,
        )
    : undefined;
  const stealKey = stealEffect
    ? `${stealEffect.seat}:${stealEffect.fromSeat ?? ''}:${stealEffect.card.cardId}:${latestStealEvent?.id ?? 'legacy'}`
    : null;

  useEffect(() => {
    if (!stealFxInitRef.current) {
      stealFxInitRef.current = true;
      stealFxKeyRef.current = stealKey;
      return;
    }
    if (!stealKey || !stealEffect) {
      stealFxKeyRef.current = null;
      return;
    }
    if (stealFxKeyRef.current === stealKey) {
      return;
    }
    stealFxKeyRef.current = stealKey;
    if (prefersReducedMotion()) {
      return;
    }
    if (viewSeat !== stealEffect.seat && viewSeat !== stealEffect.fromSeat) {
      return;
    }
    const fromEl =
      (viewSeat === stealEffect.fromSeat
        ? document.querySelector('.gt-hand') ?? document.querySelector('.gt-status')
        : document.querySelector(`.gt-seat[data-seat="${stealEffect.fromSeat}"]`)) ??
      document.querySelector('.gt-hand');
    const toEl =
      (viewSeat === stealEffect.seat
        ? document.querySelector('.gt-hand') ?? document.querySelector('.gt-status')
        : document.querySelector(`.gt-seat[data-seat="${stealEffect.seat}"]`)) ??
      document.querySelector('.gt-status');
    if (!fromEl || !toEl) {
      return;
    }
    const fromRect = fromEl.getBoundingClientRect();
    const toRect = toEl.getBoundingClientRect();
    if (toRect.width === 0 || toRect.height === 0) {
      return;
    }
    pulseElement(fromEl, 'is-stealing-source');
    stealFxSeqRef.current += 1;
    setStealFx({
      id: stealFxSeqRef.current,
      card: stealEffect.card,
      from: { x: fromRect.left + fromRect.width / 2, y: fromRect.top + fromRect.height / 2 },
      to: { x: toRect.left + toRect.width / 2, y: toRect.top + toRect.height / 2 },
      width: 56,
      height: 78,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stealKey]);

  useEffect(() => {
    if (!stealEffect || !stealKey) {
      setStealResult(null);
      return undefined;
    }
    if (viewSeat !== stealEffect.seat && viewSeat !== stealEffect.fromSeat) {
      setStealResult(null);
      return undefined;
    }
    const key = `${stealKey}:${viewSeat}`;
    if (stealResultSeenRef.current.has(key)) {
      return undefined;
    }
    stealResultSeenRef.current.add(key);
    stealResultSeqRef.current += 1;
    const thief = publicState.players[stealEffect.seat];
    const victim =
      stealEffect.fromSeat === undefined ? undefined : publicState.players[stealEffect.fromSeat];
    setStealResult({
      id: stealResultSeqRef.current,
      role: viewSeat === stealEffect.seat ? 'thief' : 'victim',
      card: stealEffect.card,
      thiefName: thief?.name ?? '对手',
      victimName: victim?.name ?? '对手',
      thiefSeat: stealEffect.seat,
      victimSeat: stealEffect.fromSeat,
    });
    if (viewSeat === stealEffect.fromSeat) {
      playSound('steal');
      const nav = navigator as Navigator & { vibrate?: (pattern: number | number[]) => boolean };
      nav.vibrate?.(30);
      stolenGapSeqRef.current += 1;
      setStolenGap({
        id: stolenGapSeqRef.current,
        card: stealEffect.card,
        thiefName: thief?.name ?? '对手',
      });
    }
    const timer = window.setTimeout(() => setStealResult(null), 4500);
    return () => window.clearTimeout(timer);
  }, [stealKey, viewSeat]);

  useEffect(() => {
    if (!stolenGap) {
      return undefined;
    }
    const timer = window.setTimeout(() => setStolenGap(null), 3200);
    return () => window.clearTimeout(timer);
  }, [stolenGap]);

  useEffect(() => {
    const event = activePublicPlay;
    if (!event || event.effect !== 'steal' || event.targetSeat === undefined) {
      return;
    }
    if (publicStealFxRef.current === event.id) {
      return;
    }
    publicStealFxRef.current = event.id;
    if (viewSeat === event.seat || viewSeat === event.targetSeat) {
      return;
    }
    if (prefersReducedMotion()) {
      return;
    }
    const fromEl = document.querySelector(`.gt-seat[data-seat="${event.targetSeat}"]`);
    const toEl = document.querySelector(`.gt-seat[data-seat="${event.seat}"]`);
    const card = event.cards[0];
    if (card) {
      launchFlight(card, fromEl, toEl, { back: true, size: { width: 48, height: 67 } });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePublicPlay?.id]);

  // 鱼：出牌者已有正面入手动画；旁观者看到牌库向出牌者的牌背飞行。
  useEffect(() => {
    const event = activePublicPlay;
    if (!event || event.effect !== 'fish' || publicFishFxRef.current === event.id) {
      return;
    }
    publicFishFxRef.current = event.id;
    if (prefersReducedMotion() || viewSeat === event.seat) {
      return;
    }
    const fromEl = document.querySelector('.gt-deck');
    const toEl =
      document.querySelector(`.gt-seat[data-seat="${event.seat}"]`) ??
      document.querySelector('.gt-status');
    const card = event.cards[0];
    if (card) {
      launchFlight(card, fromEl, toEl, { back: true, size: { width: 48, height: 67 } });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePublicPlay?.id]);

  // 每个对子事件只播一次对应的纸感音色；首帧已有事件时跳过，避免重连补播。
  useEffect(() => {
    const event = activePublicPlay;
    if (!event || publicPairSoundRef.current === event.id) {
      return;
    }
    publicPairSoundRef.current = event.id;
    const sound =
      event.duo === 'shark-swimmer' || event.duo === 'shark-pair'
        ? 'shark'
        : event.duo === 'boat' || event.duo === 'swimmer-pair'
          ? 'boat'
          : event.duo === 'fish' || event.duo === 'jellyfish-swimmer'
            ? 'fish'
            : event.duo === 'starfish-trio'
              ? 'mermaid'
              : 'crab';
    playSound(sound);
  }, [activePublicPlay?.id]);

  // 美人鱼集齐 4 张导致终局时，所有人听一次终局泛音。
  useEffect(() => {
    if (phase !== 'game-over' || publicState.roundResult !== null) {
      return;
    }
    const key = `${publicState.round}:${publicState.winnerSeat ?? -1}`;
    if (mermaidSoundRef.current === key) {
      return;
    }
    mermaidSoundRef.current = key;
    playSound('mermaid');
  }, [phase, publicState.round, publicState.roundResult, publicState.winnerSeat]);

  // 对手/旁观视角：在出牌者座位上补一次「对子 +1」落桌章，不依赖自己桌面。
  useEffect(() => {
    const event = activePublicPlay;
    if (!event || publicPairFxRef.current === event.id) {
      return undefined;
    }
    publicPairFxRef.current = event.id;
    if (viewSeat === event.seat) {
      return undefined;
    }
    setPublicPairSeat(event.seat);
    const timer = window.setTimeout(() => setPublicPairSeat(null), 760);
    return () => window.clearTimeout(timer);
  }, [activePublicPlay?.id, viewSeat]);

  // 回合交接：回合条扫光 + 座位环脉冲（座位脉冲由 gt-seat--turn 的类动画承担）
  const [turnWave, setTurnWave] = useState(0);
  const turnWaveKeyRef = useRef<string | null>(null);
  useEffect(() => {
    const key = `${publicState.round}:${publicState.currentSeat}`;
    if (turnWaveKeyRef.current === null) {
      turnWaveKeyRef.current = key;
      return;
    }
    if (turnWaveKeyRef.current === key) {
      return;
    }
    turnWaveKeyRef.current = key;
    if (prefersReducedMotion()) {
      return;
    }
    setTurnWave((value) => value + 1);
  }, [publicState.currentSeat, publicState.round]);

  // 弹层/选牌打开时直接作废本轮扫光，关闭后不再补播
  useEffect(() => {
    if ((sheetOpen || choosing) && turnWave > 0) {
      setTurnWave(0);
    }
  }, [sheetOpen, choosing, turnWave]);

  // 开新一轮：牌库洗牌抖动 + 两个弃牌堆翻出顶牌
  const [roundIntro, setRoundIntro] = useState<number | null>(null);
  const roundIntroRef = useRef<number | null>(null);
  const pendingIntroRef = useRef(false);
  const fireRoundIntro = () => {
    if (prefersReducedMotion()) {
      return;
    }
    setRoundIntro(Date.now());
  };
  const triggerRoundIntro = () => {
    // 交接遮罩期间先挂起，等玩家真正看到牌桌再播
    if (handoffSeat !== null) {
      pendingIntroRef.current = true;
      return;
    }
    fireRoundIntro();
  };
  const flushPendingIntro = () => {
    if (!pendingIntroRef.current) {
      return;
    }
    pendingIntroRef.current = false;
    window.setTimeout(() => fireRoundIntro(), 120);
  };
  const starterRevealSeenRef = useRef<boolean | null>(null);
  useEffect(() => {
    const hasReveal = publicState.starterReveal !== null;
    if (starterRevealSeenRef.current === null) {
      starterRevealSeenRef.current = hasReveal;
      return;
    }
    if (starterRevealSeenRef.current && !hasReveal) {
      setStarterDrawVisible(false);
      triggerRoundIntro();
    }
    starterRevealSeenRef.current = hasReveal;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicState.starterReveal]);
  useEffect(() => {
    const previous = roundIntroRef.current;
    roundIntroRef.current = publicState.round;
    if (previous === null || previous === publicState.round) {
      return;
    }
    triggerRoundIntro();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicState.round]);
  useEffect(() => {
    if (roundIntro === null) {
      return;
    }
    const timer = window.setTimeout(() => setRoundIntro(null), 1000);
    return () => window.clearTimeout(timer);
  }, [roundIntro]);

  // 座位/轮次切换时清空表现层状态，避免跨局重放动画
  useEffect(() => {
    setFlights([]);
    setPublicPairSeat(null);
    publicPairFxRef.current = null;
    setStealFx(null);
    setScoreBump(null);
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    const latest = [...publicState.eventLog]
      .reverse()
      .find(
        (item) =>
          item.kind === 'discard' && item.seat === viewSeat && item.round === publicState.round,
      );
    lastDiscardIdRef.current = latest?.id ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewSeat, publicState.round]);

  useEffect(() => {
    const ids = new Set(myCards.map((card) => card.cardId));
    const previous = handSnapshotRef.current;
    handSnapshotRef.current = { seat: viewSeat, round: publicState.round, ids, phase };
    if (!previous || previous.seat !== viewSeat || previous.round !== publicState.round) {
      if (previous) {
        setObtainedReveal(null);
        setHandFlashId(null);
        setFlights([]);
        if (revealTimerRef.current !== null) {
          window.clearTimeout(revealTimerRef.current);
          revealTimerRef.current = null;
        }
      }
      return;
    }
    const obtained = findObtainedCard(previous.ids, myCards);
    if (!obtained) {
      return;
    }
    if (
      privateState.lastEffect?.type === 'steal' &&
      privateState.lastEffect.seat === viewSeat &&
      privateState.lastEffect.card.cardId === obtained.cardId
    ) {
      // 偷来的牌由 StealFx + 结果条负责展示，避免再叠一层入手大卡
      setHandFlashId(obtained.cardId);
      return;
    }

    // 飞行起点：依次换算效果来源 / 上一阶段
    const effect = privateState.lastEffect;
    const matched = effect && effect.card.cardId === obtained.cardId ? effect : null;
    let sourceEl: Element | null = null;
    if (
      matched?.type === 'fish-draw' ||
      matched?.type === 'lobster-take' ||
      matched?.type === 'dolphin-draw'
    ) {
      sourceEl = document.querySelector('.gt-deck');
    } else if (matched?.type === 'rodeo-swap' && matched.fromSeat !== undefined) {
      sourceEl = document.querySelector(`.gt-seat[data-seat="${matched.fromSeat}"]`);
    } else if (matched?.type === 'steal' && matched.fromSeat !== undefined) {
      sourceEl = document.querySelector(`.gt-seat[data-seat="${matched.fromSeat}"]`);
    } else if (matched?.type === 'crab-take') {
      sourceEl = document.querySelector('.gt-piles__discards');
    } else if (previous.phase === 'turn-choice') {
      sourceEl = document.querySelector('.gt-deck');
    } else if (previous.phase === 'turn-draw') {
      const entry = [...publicState.eventLog]
        .reverse()
        .find((item) => item.kind === 'take-discard' && item.card?.cardId === obtained.cardId);
      const pileEl =
        entry && entry.pile !== undefined
          ? document.querySelectorAll('.gt-piles__discard-pair .gt-pile')[entry.pile]
          : null;
      sourceEl = pileEl ?? document.querySelector('.gt-piles__discards');
    }
    const targetEl =
      document.querySelector(`.gt-hand__item[data-card-id="${obtained.cardId}"]`) ??
      document.querySelector('.gt-hand');
    pulseElement(sourceEl, 'is-dealing');
    const flightMs = launchFlight(obtained, sourceEl, targetEl);

    obtainSeqRef.current += 1;
    const reveal = {
      card: obtained,
      tag: resolveObtainedTag(obtained, privateState.lastEffect, previous.phase, publicState.players),
      seq: obtainSeqRef.current,
    };
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    // 飞行动线落地后再弹出入手大卡，形成因果；弹层/提示期间按互斥规则让位
    if (flightMs !== null) {
      revealTimerRef.current = window.setTimeout(() => {
        revealTimerRef.current = null;
        deliverObtainReveal(reveal);
      }, flightMs);
    } else {
      deliverObtainReveal(reveal);
    }
    setHandFlashId(obtained.cardId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myCards, viewSeat, publicState.round, phase]);

  // 对子落桌：只在当前座位的桌面新增一组对子时触发一次，重连/补发不重播。
  useEffect(() => {
    const tableKey = myTable.map((card) => card.cardId).join('|');
    const roundKey = `${publicState.round}:${viewSeat}`;
    if (tableRoundRef.current !== roundKey) {
      tableRoundRef.current = roundKey;
      tableSnapshotRef.current = tableKey;
      pairSeenRef.current.clear();
      pairOriginsRef.current.clear();
      setPairLanding(null);
      return;
    }
    const previous = tableSnapshotRef.current;
    if (previous === null) {
      tableSnapshotRef.current = tableKey;
      return;
    }
    if (previous === tableKey) {
      return;
    }
    const previousIds = new Set(previous.split('|').filter(Boolean));
    tableSnapshotRef.current = tableKey;
    const newPair = findNewPair(myTable, previousIds);
    if (!newPair) {
      pairOriginsRef.current.clear();
      return;
    }
    const pairKey = newPair.map((card) => card.cardId).join('|');
    if (pairSeenRef.current.has(pairKey)) {
      pairOriginsRef.current.clear();
      return;
    }
    pairSeenRef.current.add(pairKey);
    const origins = pairOriginsRef.current;
    pairOriginsRef.current = new Map();
    pairLandingSeqRef.current += 1;
    setPairLanding({ key: pairKey, id: pairLandingSeqRef.current });
    if (prefersReducedMotion()) {
      return;
    }
    for (const card of newPair) {
      const targetEl = document.querySelector(
        `.gt-pair__card[data-card-id="${card.cardId}"]`,
      );
      if (!targetEl) {
        continue;
      }
      const fromRect = origins.get(card.cardId);
      const fromEl =
        fromRect === undefined
          ? document.querySelector('.gt-hand') ?? document.querySelector('.gt-center')
          : null;
      launchFlight(card, fromEl, targetEl, {
        size: { width: 48, height: 67 },
        fromRect,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTable, publicState.round, viewSeat]);

  useEffect(() => {
    if (!pairLanding) {
      return undefined;
    }
    const timer = window.setTimeout(() => setPairLanding(null), 760);
    return () => window.clearTimeout(timer);
  }, [pairLanding]);

  useEffect(() => {
    const entry = [...publicState.eventLog]
      .reverse()
      .find(
        (item) =>
          item.kind === 'discard' && item.seat === viewSeat && item.round === publicState.round,
      );
    const id = entry?.id ?? null;
    if (lastDiscardIdRef.current === undefined) {
      lastDiscardIdRef.current = id;
      return;
    }
    if (id === lastDiscardIdRef.current) {
      return;
    }
    lastDiscardIdRef.current = id;
    if (!entry?.card) {
      return;
    }
    const pileEl =
      document.querySelectorAll('.gt-piles__discard-pair .gt-pile')[entry.pile ?? 0] ?? null;
    const fromEl = document.querySelector('.gt-draw-tray') ?? document.querySelector('.gt-center');
    launchFlight(entry.card, fromEl, pileEl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicState.eventLog, viewSeat, publicState.round]);

  useEffect(() => {
    const points = myScore.cardPoints;
    const previous = scoreSnapshotRef.current;
    scoreSnapshotRef.current = { seat: viewSeat, round: publicState.round, points };
    if (!previous || previous.seat !== viewSeat || previous.round !== publicState.round) {
      return;
    }
    const delta = points - previous.points;
    if (!formatScoreDelta(delta)) {
      return;
    }
    bumpSeqRef.current += 1;
    setScoreBump({ delta, id: bumpSeqRef.current });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myScore.cardPoints, viewSeat, publicState.round]);

  useEffect(() => {
    if (!scoreBump) {
      return;
    }
    const timer = window.setTimeout(() => setScoreBump(null), 1000);
    return () => window.clearTimeout(timer);
  }, [scoreBump]);

  useEffect(
    () => () => {
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (!obtainedReveal) {
      return;
    }
    const timer = window.setTimeout(() => setObtainedReveal(null), 3000);
    return () => window.clearTimeout(timer);
  }, [obtainedReveal]);

  useEffect(() => {
    if (!handFlashId) {
      return;
    }
    const timer = window.setTimeout(() => setHandFlashId(null), 1200);
    return () => window.clearTimeout(timer);
  }, [handFlashId]);

  useEffect(() => {
    if (phase === 'round-end' || phase === 'game-over') {
      setObtainedReveal(null);
      setHandFlashId(null);
      setFlights([]);
      setPairLanding(null);
      setScoreBump(null);
      pairOriginsRef.current.clear();
      if (revealTimerRef.current !== null) {
        window.clearTimeout(revealTimerRef.current);
        revealTimerRef.current = null;
      }
    }
  }, [phase]);

  const dispatch = (action: Action) => {
    if (action.kind === 'play-duo') {
      const origins = new Map<string, DOMRect>();
      for (const cardId of action.cardIds) {
        const el = document.querySelector(`.gt-hand__item[data-card-id="${cardId}"]`);
        if (el) {
          origins.set(cardId, el.getBoundingClientRect());
        }
      }
      pairOriginsRef.current = origins;
    }
    netLog(
      'game',
      'action:dispatch',
      { kind: action.kind, phase, isMyTurn },
      'debug',
    );
    const result = session.dispatch(action);
    if (result.error) {
      drawCommitAtRef.current = 0;
      pairOriginsRef.current.clear();
      netLog(
        'game',
        'action:error',
        {
          kind: action.kind,
          error: result.error,
          phase,
          isMyTurn,
          drawn: privateState.drawnChoices?.length ?? 0,
          legal: privateState.legalActions,
        },
        'warn',
      );
      markNetLogIncident('game-action-error', {
        kind: action.kind,
        error: result.error,
        phase,
        isMyTurn,
      });
      setError(toUserError(result.error));
      return;
    }
    setError('');
    setSelected([]);
    setTurnNotice(null);
    setEndTurnArmed(false);
    setSharkTargetOpen(false);
    setPendingSharkDuo(null);
    setOpponentTableSeat(null);
    setCoralOpen(false);
    if (action.kind === 'choose-keep' || action.kind === 'take-discard' || action.kind === 'crab-pick') {
      playSound('draw');
    } else if (action.kind === 'declare') {
      playSound('declare');
    }
  };

  const roundReadySeats = publicState.readySeats ?? [];
  const allRoundReady =
    phase === 'round-end' &&
    publicState.players.length > 0 &&
    publicState.players.every((player) => roundReadySeats.includes(player.seat));

  useEffect(() => {
    if (!allRoundReady || !session.isHost || phase !== 'round-end') {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      dispatch({ kind: 'next-round' });
    }, 600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allRoundReady, phase, publicState.round, publicState.pepper?.pendingChoice]);

  const pendingStealState = publicState.pendingSteal;
  useEffect(() => {
    if (tutorialMode || !pendingStealState || pendingStealState.stage !== 'arrange') {
      setStealPrep(null);
      return;
    }
    const role: StealIntroRole | null =
      pendingStealState.thiefSeat === viewSeat
        ? 'thief'
        : pendingStealState.victimSeat === viewSeat
          ? 'victim'
          : null;
    if (!role || hasSeenStealIntro(role)) {
      return;
    }
    setStealPrep({ role, reveal: pendingStealState.reveal });
  }, [
    pendingStealState?.stage,
    pendingStealState?.thiefSeat,
    pendingStealState?.victimSeat,
    pendingStealState?.reveal,
    viewSeat,
    tutorialMode,
  ]);

  const toggleCard = (cardId: string) => {
    if (!isMyTurn || phase !== 'turn-action') {
      setPreviewCardId(cardId);
      return;
    }
    setSelected((previous) => {
      if (previous.includes(cardId)) {
        return previous.filter((id) => id !== cardId);
      }
      if (previous.length >= 2) {
        return [cardId];
      }
      return [...previous, cardId];
    });
  };

  const playDuo = () => {
    setEndTurnArmed(false);
    endTurnArmedAtRef.current = 0;
    const [first, second] = selected;
    if (!first || !second || !duo) {
      return;
    }
    const needsTarget =
      duo === 'shark-swimmer' || duo === 'swimmer-pair' || duo === 'shark-pair';
    if (needsTarget) {
      const targets =
        duo === 'shark-pair'
          ? getPairStealTargets(publicState.players, viewSeat)
          : getStealTargets(publicState.players, viewSeat);
      if (targets.length > 1) {
        setPendingSharkDuo([first, second]);
        setSharkTargeting(true);
        setSharkTargetOpen(false);
        return;
      }
      const onlyTarget = targets[0];
      if (onlyTarget) {
        dispatch({ kind: 'play-duo', cardIds: [first, second], targetSeat: onlyTarget.seat });
        return;
      }
    }
    dispatch({ kind: 'play-duo', cardIds: [first, second] });
  };

  const cancelSharkTargeting = () => {
    setSharkTargeting(false);
    setSharkTargetOpen(false);
    setPendingSharkDuo(null);
  };

  const chooseSharkTarget = (seat: number) => {
    const pair = pendingSharkDuo;
    setSharkTargetOpen(false);
    setSharkTargeting(false);
    setPendingSharkDuo(null);
    if (pair) {
      dispatch({ kind: 'play-duo', cardIds: pair, targetSeat: seat });
    }
  };

  const requestEndTurn = () => {
    const needsConfirm = needsEndTurnConfirmation(
      phase,
      Boolean(availableDuo),
      privateState.legalActions.includes('declare'),
    );
    if (needsConfirm) {
      if (!endTurnArmed) {
        endTurnArmedAtRef.current = Date.now();
        setEndTurnArmed(true);
        return;
      }
      // 防止移动端快速双击越过确认
      if (Date.now() - endTurnArmedAtRef.current < 350) {
        return;
      }
    }
    endTurnArmedAtRef.current = 0;
    setEndTurnArmed(false);
    dispatch({ kind: 'end-turn' });
  };

  const restart = () => {
    setSelected([]);
    setPreviewCardId(null);
    setDeclareOpen(false);
    setMyCardsOpen(false);
    setError('');
    setTurnNotice(null);
    setPrivateNotice(null);
    setActivePublicPlay(null);
    setPublicPlayQueue([]);
    setOpponentTableSeat(null);
    setLogOpen(false);
    setStarterDrawVisible(true);
    publicPlayInitRef.current = false;
    seenPublicPlayRef.current = null;
    autoPlayInitRef.current = false;
    seenAutoPlayRef.current = null;
    setAutoPlayNotice(null);
    publicPickInitRef.current = false;
    seenPublicPickRef.current = null;
    setPublicPickNotice(null);
    privateEffectKeyRef.current = null;
    turnSnapshotRef.current = null;
    session.restart?.();
    handoffKeyRef.current = null;
    if (requiresHandoff) {
      setHandoffSeat(session.getView().privateState.seat);
    }
  };

  const requestExit = () => {
    const inRoom = Boolean(title?.includes('房间'));
    const message =
      inRoom && session.isHost
        ? '你是房主，离开会结束房间。确定退出？'
        : '退出当前对局？当前进度不会保留。';
    if (!window.confirm(message)) {
      return;
    }
    exitApprovedRef.current = true;
    if (onExit) {
      onExit();
      return;
    }
    window.location.hash = '#/';
  };

  // 浏览器后退手势（触控板双指右滑 / iOS 边缘返回）会直接改 hash 绕过 confirm，
  // 用 hashchange 守卫拦截：非主动退出先确认，取消则恢复原路由。
  const routeRef = useRef(window.location.hash);
  const ignoreHashChangeRef = useRef(false);
  const exitApprovedRef = useRef(false);
  useEffect(() => {
    if (skipExitGuard) {
      return undefined;
    }
    const onHashChange = () => {
      if (ignoreHashChangeRef.current) {
        ignoreHashChangeRef.current = false;
        return;
      }
      if (exitApprovedRef.current) {
        exitApprovedRef.current = false;
        routeRef.current = window.location.hash;
        return;
      }
      if (window.location.hash !== routeRef.current) {
        const inRoom = Boolean(title?.includes('房间'));
        const message =
          inRoom && session.isHost
            ? '你是房主，离开会结束房间。确定退出？'
            : '退出当前对局？当前进度不会保留。';
        if (!window.confirm(message)) {
          ignoreHashChangeRef.current = true;
          window.location.hash = routeRef.current;
        } else {
          routeRef.current = window.location.hash;
        }
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [title, session.isHost, skipExitGuard]);

  const phaseLabel =
    phase === 'turn-draw'
      ? '拿牌'
      : phase === 'turn-choice'
        ? '选牌'
        : phase === 'turn-action'
          ? extraTurnDraw
            ? '额外回合'
            : '行动'
          : phase === 'pending-crab'
            ? '翻堆'
            : phase === 'pending-lobster'
              ? '顶 5 选 1'
              : phase === 'pending-rodeo'
                ? '水上竞技'
                : phase === 'pending-angelfish'
                  ? '神仙鱼'
                  : phase === 'pending-steal'
                    ? publicState.pendingSteal?.stage === 'arrange'
                      ? '整理手牌'
                      : '悬牌'
                    : phase === 'round-end'
                      ? '结算'
                      : '终局';

  const nextSeat = (publicState.currentSeat + 1) % playerCount;
  const iAmNext = isNextSeat(playerCount, publicState.currentSeat, viewSeat) && !isMyTurn;
  const showWaitbar = !isMyTurn && phase !== 'round-end' && phase !== 'game-over';
  const hasTurnActions =
    isMyTurn &&
    (phase === 'turn-action' ||
      (phase === 'turn-draw' && privateState.legalActions.includes('end-turn')));

  const hint = (() => {
    if (!isMyTurn) {
      return getWaitingHint(publicState.players, publicState.currentSeat, viewSeat, phase);
    }
    if (sharkTargeting) {
      return '瞄准中 · 点一名亮「可偷」的对手座位；Esc 或「取消瞄准」退出';
    }
    if (phase === 'turn-action' && endTurnArmed) {
      return `确认结束？${endTurnReason} · 3.5 秒内再点一次确认`;
    }
    if (lockedByJellyfish) {
      return '水母效果：本回合只能从牌库抽 1 张，不能打对子或宣言';
    }
    if (phase === 'turn-draw') {
      if (publicState.deckCount === 0 && (!pilesEmpty[0] || !pilesEmpty[1])) {
        return '牌库已空 · 请取弃牌堆顶牌';
      }
      if (publicState.deckCount > 0 || !pilesEmpty[0] || !pilesEmpty[1]) {
        return '点牌库抽 2 选 1，或取弃牌堆顶牌';
      }
      return '没有牌可拿了，结束本回合';
    }
    if (extraTurnDraw) {
      if (availableDuo) {
        return `帆船额外回合 · 可继续打「${availableDuoName}」，或点牌库/弃牌堆拿牌`;
      }
      if (canDeclare) {
        return '帆船额外回合 · 可宣言，或点牌库/弃牌堆拿牌';
      }
      return '帆船额外回合 · 点牌库或弃牌堆继续拿牌';
    }
    if (phase === 'turn-action') {
      if (selected.length === 2) {
        if (!duo) {
          return '这两张不能配对';
        }
        const effect =
          selectedDuoTargetNotice ??
          duoEffectText(duo, publicState.rules?.stealMode);
        if (stealDuoKind) {
          return selectedDuoTargetNotice
            ? `${selectedDuoTargetNotice} · 仍可打出，偷牌效果跳过`
            : `可偷牌 · 打「${selectedDuoName}」后点一名对手`;
        }
        return `可打「${selectedDuoName}」 · ${effect}，或结束回合`;
      }
      if (selected.length === 1 && firstSelected) {
        const partners = duoPartners(firstSelected, myCards, publicState.rules, {
          waterRodeo,
        });
        if (partners[0]) {
          const partnerDuo = findDuo([firstSelected, partners[0]], publicState.rules, {
            waterRodeo,
          });
          const effect = partnerDuo
            ? (duoTargetNotice(partnerDuo.kind, publicState.players, viewSeat) ??
              duoEffectText(partnerDuo.kind, publicState.rules?.stealMode))
            : '';
          return `再选「${CARD_NAMES[partners[0].type]}」即可打对子${
            effect ? ` · ${effect}` : ''
          }`;
        }
        return '这张牌暂时凑不成对子，换一张试试';
      }
      if (availableDuo) {
        const effect =
          availableDuoTargetNotice ??
          duoEffectText(availableDuo.kind, publicState.rules?.stealMode);
        const action = isMixedDuo(availableDuo.kind)
          ? '点这两张牌即可打出'
          : '点两张同名牌即可打出';
        return `「${availableDuoShortName}」 · ${effect} · ${action}`;
      }
      if (privateState.legalActions.includes('declare')) {
        return '没有可打的对子，可宣言停手或结束回合';
      }
      const declareGap = declareThreshold - myScore.cardPoints;
      if (!myLastChance && declareGap > 0 && declareGap <= 6) {
        return `没有可打的对子，直接结束回合（宣言需 ${declareThreshold} 分 · 还差 ${declareGap} 分）`;
      }
      return '没有可打的对子，直接结束回合';
    }
    if (phase === 'pending-crab') {
      return privateState.crab?.bothPiles
        ? privateState.crab.pickedFirst
          ? '寄居蟹：再从另一堆取 1 张'
          : '寄居蟹：两个弃牌堆各取 1 张'
        : '螃蟹对子：翻看一个弃牌堆并挑一张';
    }
    if (phase === 'pending-lobster') {
      return '龙虾对子：从牌库顶 5 张中选 1 张';
    }
    if (phase === 'pending-rodeo') {
      return privateState.rodeoOptions?.kind === 'steal-pair'
        ? '水上竞技：从对手桌面上夺取一组对子'
        : '水上竞技：查看对手手牌并交换 1 张';
    }
    if (phase === 'pending-angelfish') {
      return '神仙鱼：两堆顶同色，拿走其中一张';
    }
    if (phase === 'turn-choice') {
      if (!keepChoice) {
        return '点一张，再点手牌或弃牌堆 · 也可以拖动';
      }
      return forcedPile !== null
        ? `点剩下的一张，再点空堆「${forcedPile === 0 ? '壹' : '贰'}」完成`
        : '点剩下的一张，再点亮的弃牌堆完成';
    }
    return '';
  })();

  const tideText = (() => {
    if (stealResult) {
      const card = `${CARD_NAMES[stealResult.card.type]}（${COLOR_NAMES[stealResult.card.color]}）`;
      return stealResult.role === 'thief'
        ? `从${stealResult.victimName}手中偷到「${card}」 · 已加入手牌`
        : `${stealResult.thiefName} 偷走了你的「${card}」`;
    }
    if (activePublicPlay) {
      const actor = publicState.players[activePublicPlay.seat]?.name ?? '玩家';
      return `${actor} 打出 ${DUO_LABELS[activePublicPlay.duo]}`;
    }
    if (publicPickNotice) {
      const actor = publicState.players[publicPickNotice.seat]?.name;
      const who = publicPickNotice.seat === viewSeat ? '你' : (actor ?? '玩家');
      const pileName = publicPickNotice.pile === 1 ? '弃牌堆 · 贰' : '弃牌堆 · 壹';
      if (publicPickNotice.card) {
        const card = `${CARD_NAMES[publicPickNotice.card.type]}（${COLOR_NAMES[publicPickNotice.card.color]}）`;
        return `${who} 翻 ${pileName} · 取走 ${card} · 牌面公开`;
      }
      return `${who} 翻 ${pileName} 取牌 · 牌面不公开`;
    }
    if (actionNotice) {
      return `${actionNotice.title} · ${actionNotice.sub}`;
    }
    if (autoPlayNotice) {
      return `${publicState.players[autoPlayNotice.seat]?.name ?? '玩家'} 离线超时 · 已自动代打`;
    }
    if (privateNotice?.seat === viewSeat) {
      return privateNotice.text;
    }
    if (!isMyTurn) {
      return '新动作会在这里提示';
    }
    return hint;
  })();

  const nextStarterName = publicState.roundResult
    ? getNextStarterName(publicState.players, publicState.roundResult.enderSeat)
    : '';
  const offlineNotice =
    currentPlayer && !currentPlayer.connected && phase !== 'game-over'
      ? `${currentPlayer.name} 已离线，等待重连（90 秒后自动代打）…`
      : '';
  const notice = connectionNotice || offlineNotice;

  const canPlaceDrawOnPile = (pile: 0 | 1) =>
    forcedPile === null || forcedPile === pile;

  const getDrawTarget = (x: number, y: number): DrawTarget | null => {
    if (!choosing) {
      return null;
    }
    const inside = (element: Element | null) => {
      const rect = element?.getBoundingClientRect();
      return Boolean(
        rect &&
          x >= rect.left &&
          x <= rect.right &&
          y >= rect.top &&
          y <= rect.bottom,
      );
    };
    if (!keepChoice && inside(document.querySelector('.gt-hand'))) {
      return 'hand';
    }
    const piles = document.querySelectorAll('.gt-piles__discard-pair .gt-pile');
    for (const pile of [0, 1] as const) {
      if (canPlaceDrawOnPile(pile) && inside(piles[pile] ?? null)) {
        return pile;
      }
    }
    return null;
  };

  const placeDrawCard = (cardId: string, target: DrawTarget) => {
    if (
      !choosing ||
      cardId === keepChoice?.cardId ||
      !drawnChoices.some((card) => card.cardId === cardId)
    ) {
      netLog(
        'game',
        'draw:ignore',
        {
          reason: !choosing
            ? 'not-choosing'
            : cardId === keepChoice?.cardId
              ? 'kept-card'
              : 'not-in-choices',
          cardId,
          target,
          phase,
        },
        'debug',
      );
      return;
    }
    setDrawTarget(null);
    setDrawSelectedId(null);
    if (target === 'hand') {
      if (!keepChoice) {
        netLog('game', 'draw:keep', { cardId, phase }, 'debug');
        setDrawKeepId(cardId);
      }
      return;
    }
    if (!canPlaceDrawOnPile(target)) {
      netLog(
        'game',
        'draw:ignore',
        { reason: 'forced-pile', cardId, target, forcedPile },
        'debug',
      );
      return;
    }
    const retained =
      keepChoice ?? drawnChoices.find((card) => card.cardId !== cardId);
    if (!retained) {
      netLog('game', 'draw:ignore', { reason: 'no-kept-card', cardId }, 'warn');
      return;
    }
    const now = Date.now();
    if (now - drawCommitAtRef.current < 1200) {
      netLog(
        'game',
        'draw:ignore',
        {
          reason: 'commit-pending',
          cardId,
          target,
          elapsedMs: now - drawCommitAtRef.current,
        },
        'warn',
      );
      return;
    }
    drawCommitAtRef.current = now;
    netLog(
      'game',
      'draw:place',
      {
        keepId: retained.cardId,
        discardId: cardId,
        target,
        phase,
        drawn: drawnChoices.map((card) => card.cardId),
      },
      'info',
    );
    dispatch({ kind: 'choose-keep', cardId: retained.cardId, pile: target });
  };

  const pileProps = (pile: 0 | 1) => {
    if (choosing) {
      const selected = drawSelectedId
        ? (drawnChoices.find((card) => card.cardId === drawSelectedId) ?? null)
        : null;
      const canClick = Boolean(selected) && canPlaceDrawOnPile(pile);
      const dragOver = drawTarget === pile;
      return {
        clickable: canClick,
        disabled: false,
        locked: false,
        highlight: canClick || dragOver,
        tag: dragOver
          ? '松手弃这里'
          : canClick
            ? '点这里弃牌'
            : forcedPile === pile
              ? '空堆 · 先补'
              : undefined,
        onClick: canClick ? () => placeDrawCard(selected?.cardId ?? '', pile) : undefined,
      };
    }
    return {
      clickable: canDraw,
      disabled: pilesEmpty[pile],
      highlight: canDraw && !pilesEmpty[pile],
      tag:
        canDraw && !pilesEmpty[pile]
          ? extraTurnDraw
            ? '额外回合 · 取顶牌'
            : '可取顶牌'
          : undefined,
      onClick: () => dispatch({ kind: 'take-discard', pile }),
    };
  };

  return (
    <div className={`game-table desk-scene${roundIntro !== null ? ' is-round-intro' : ''}${tutorialCoach ? ' is-tutorial' : ''}`}>
      <div className="gt-ambient" aria-hidden="true" />
      <header className="gt-top">
        <button
          type="button"
          className="gt-back gt-back--button"
          aria-label="退出对局，返回大厅"
          onClick={requestExit}
        >
          ← {UI.backHome}
        </button>
        <div
          className="gt-room gt-match-summary"
          title={`任一玩家总分满 ${targetScore} 分即触发本局结算`}
          aria-label={`对局摘要：第 ${publicState.round} 轮，目标 ${targetScore} 分，${playerCount} 人${lastChanceActive ? `，最后机会剩余 ${lastChanceRemaining} 人` : ''}`}
        >
          <span className="gt-room__title">{title ?? '本地试玩'}</span>
          <span className="gt-room__details">
            {' '}· 第 <b>{publicState.round}</b> 轮 · 目标 <b>{targetScore}</b> 分 ·{' '}
            {playerCount} 人
          </span>
          <span className="gt-room__brief">
            第 {publicState.round} 轮 · {targetScore} 分 · {playerCount} 人
          </span>
          {lastChanceActive && (
            <span className="gt-match-summary__last">
              最后机会 · 剩 {lastChanceRemaining} 人
            </span>
          )}
        </div>
        <div className="gt-tools">
          <button
            type="button"
            className="theme-switch__trigger"
            aria-label={UI.rules}
            title={UI.rules}
            onClick={() => setRulesOpen(true)}
          >
            ?
          </button>
          <ToolsMenu
            canRestart={Boolean(session.restart)}
            soundEnabled={soundEnabled}
            onRestart={() => {
              if (window.confirm('重新开始一局？')) {
                restart();
              }
            }}
            onOpenLog={() => setLogOpen(true)}
            onOpenEmoji={() => setEmojiOpen(true)}
            diagnostics={diagnostics}
            onToggleSound={() => {
              const next = !soundEnabled;
              setSoundEnabled(next);
              writeSoundEnabled(next);
              if (next) {
                playSound('turn');
              }
            }}
          />
          <button
            type="button"
            className="gt-log-trigger"
            aria-haspopup="dialog"
            aria-expanded={logOpen}
            aria-label="查看对局日志"
            title="查看对局日志"
            onClick={() => setLogOpen(true)}
          >
            <span aria-hidden="true">≡</span>
            日志
          </button>
          <ThemeSwitch />
        </div>
      </header>

      {pepper && (
        <div
          className={`gt-pepper${activePepper ? ' is-active' : ' is-settled'}`}
          role="status"
          aria-label={
            activePepper
              ? `本轮事件 ${activePepper.name}：${activePepper.description}`
              : awardedPepper
                ? `事件 ${awardedPepper.name} 已结算`
                : '事件卡'
          }
        >
          <span
            className={`gt-pepper__sign is-${(activePepper ?? awardedPepper)?.sign === '+' ? 'plus' : 'minus'}`}
            aria-hidden="true"
          >
            {(activePepper ?? awardedPepper)?.sign === '+' ? '＋' : '－'}
          </span>
          <div className="gt-pepper__body">
            <b>
              {activePepper
                ? `事件 · ${activePepper.name}`
                : awardedPepper
                  ? `事件结算 · ${awardedPepper.name}`
                  : '事件卡'}
            </b>
            <span>
              {activePepper?.description ??
                (awardedPepper ? '本轮已结算，结算页可查看归属。' : '')}
            </span>
          </div>
          <div className="gt-pepper__owners">
            {pepperOwners.length === 0 ? (
              <span className="gt-pepper__owner is-muted">暂无持有者</span>
            ) : (
              pepperOwners.map((item) => (
                <span key={item.seat} className="gt-pepper__owner">
                  {publicState.players[item.seat]?.name ?? '玩家'} ·{' '}
                  {PEPPER_EVENTS[item.eventId].name}
                </span>
              ))
            )}
          </div>
        </div>
      )}

      {phase !== 'round-end' && phase !== 'game-over' && (
      <div className="gt-status-stack">
        <div
          className={`gt-turn-ribbon${isMyTurn ? ' is-mine' : ''}${lastChanceActive ? ' is-last' : ''}${sharkTargeting ? ' is-targeting' : ''}`}
          aria-label={
            sharkTargeting
              ? '偷牌：点一名对手的座位，或按 Esc 取消'
              : `第 ${publicState.round} 轮，${isMyTurn ? '你的回合' : currentBotThinking ? `${currentPlayer?.name ?? '电脑'} 正在思考` : `${currentPlayer?.name ?? '对手'} 正在${phaseLabel}`}，${phaseLabel}${lastChanceActive ? `，最后机会补回合剩余 ${lastChanceRemaining} 人` : ''}`
          }
        >
          {!sharkTargeting && turnWave > 0 && !sheetOpen && !choosing && (
            <span key={turnWave} className="gt-turn-ribbon__sweep" aria-hidden="true" />
          )}
          <span className="gt-turn-ribbon__dot" />
          {sharkTargeting ? (
            <>
              <span className="gt-turn-ribbon__eyebrow">偷牌 · 选择对象</span>
              <span className="gt-turn-ribbon__title">点一名对手的座位</span>
              <button
                type="button"
                className="gt-turn-ribbon__cancel"
                onClick={() => setSharkTargetOpen(true)}
              >
                列表
              </button>
              <button
                type="button"
                className="gt-turn-ribbon__cancel"
                onClick={cancelSharkTargeting}
              >
                取消
              </button>
            </>
          ) : (
            <>
              <span className="gt-turn-ribbon__eyebrow">
                {lastChanceActive
                  ? '最后机会'
                  : isMyTurn
                    ? '轮到你'
                    : currentBotThinking
                      ? '电脑思考中'
                      : '等待'}
              </span>
              <span className="gt-turn-ribbon__title">
                {myLastChance
                  ? '你的回合'
                  : isMyTurn
                    ? phaseLabel
                    : `${currentPlayer?.name ?? '对手'} 正在${phaseLabel}`}
              </span>
              {lastChanceActive && (
                <span className="gt-turn-ribbon__last">剩 {lastChanceRemaining} 人</span>
              )}
              {!isMyTurn && (
                <span className="gt-turn-ribbon__next">
                  {iAmNext ? '下一个：你' : `下一个：${publicState.players[nextSeat]?.name ?? ''}`}
                </span>
              )}
            </>
          )}
        </div>

        <div
          className={`gt-tide${isMyTurn ? ' is-mine' : ''}${publicStackActive ? ' is-live' : ''}`}
          role="status"
          aria-live="polite"
          aria-atomic="true"
          aria-label={tideText}
        >
          <span className="gt-tide__dot" aria-hidden="true" />
          <span className="gt-tide__text" title={tideText}>{tideText}</span>
        </div>
        <button
          type="button"
          className="gt-status-stack__log"
        aria-label={`查看对局日志，共 ${publicState.eventLog.length} 条`}
        onClick={() => setLogOpen(true)}
      >
        日志 {publicState.eventLog.length} ›
        </button>
      </div>
      )}

      {notice && (
        <div className="gt-connection" role="status">
          {notice}
        </div>
      )}

      {(activePublicPlay || autoPlayNotice || actionNotice || publicPickNotice || stealResult) && (
        <div className="public-play-stack">
        {activePublicPlay && (
          <PublicPlayNotice
            event={activePublicPlay}
            players={publicState.players}
            viewSeat={viewSeat}
          />
        )}

        {autoPlayNotice && publicState.players[autoPlayNotice.seat] && (
          <div
            className="public-play public-play--auto"
            role="status"
            aria-live="polite"
            aria-atomic="true"
            aria-label={`${publicState.players[autoPlayNotice.seat]?.name ?? '玩家'} 离线超时，已自动代打`}
          >
            <span className="public-play__stamp">自动</span>
            <div className="public-play__copy">
              <b>{publicState.players[autoPlayNotice.seat]?.name} 离线超时</b>
              <span>已自动代打最简操作</span>
            </div>
        </div>
      )}

      {actionNotice && (
        <div
          className="public-play public-play--action"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          aria-label={`${actionNotice.title}，${actionNotice.sub}`}
        >
          <span className="public-play__stamp">{actionNotice.tag}</span>
          {actionNotice.card && (
            <div className="public-play__cards">
              <CardView
                type={actionNotice.card.type}
                color={actionNotice.card.color}
                size="mini"
                compact
                rule="tag"
                num=""
                className="public-play__card"
              />
            </div>
          )}
          <div className="public-play__copy">
            <b>{actionNotice.title}</b>
            <span>{actionNotice.sub}</span>
          </div>
        </div>
      )}

      {stealResult && (
        <div
          className={`public-play ${stealResult.role === 'thief' ? 'public-play--thief' : 'public-play--victim'}`}
          role={stealResult.role === 'victim' ? 'alert' : 'status'}
          aria-live={stealResult.role === 'victim' ? 'assertive' : 'polite'}
          aria-atomic="true"
          aria-label={
            stealResult.role === 'thief'
              ? `从${stealResult.victimName}手中偷到 ${CARD_NAMES[stealResult.card.type]}（${COLOR_NAMES[stealResult.card.color]}）`
              : `${stealResult.thiefName} 偷走了你的 ${CARD_NAMES[stealResult.card.type]}（${COLOR_NAMES[stealResult.card.color]}）`
          }
        >
          <span className="public-play__stamp">
            {stealResult.role === 'thief' ? '偷到' : '被偷'}
          </span>
          {stealResult.role === 'thief' && (
            <span className="gt-self-steal-stamp" role="status" aria-label="偷牌得手">
              得手
            </span>
          )}
          <div className="public-play__cards">
            <CardView
              type={stealResult.card.type}
              color={stealResult.card.color}
              size="mini"
              compact
              rule="tag"
              num=""
              className="public-play__card"
            />
          </div>
          <div className="public-play__copy">
            <b>
              {stealResult.role === 'thief'
                ? `从${stealResult.victimName}手中偷到「${CARD_NAMES[stealResult.card.type]}（${COLOR_NAMES[stealResult.card.color]}）」`
                : `${stealResult.thiefName} 偷走了你的「${CARD_NAMES[stealResult.card.type]}（${COLOR_NAMES[stealResult.card.color]}）」`}
            </b>
            <span>
              {stealResult.role === 'thief' ? '已加入手牌 · 手牌 +1' : '手牌 -1 · 牌面只有你知道'}
            </span>
          </div>
        </div>
      )}

      {publicPickNotice && publicState.players[publicPickNotice.seat] && (
        <div
          className="public-play public-play--pick"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          aria-label={
            publicPickNotice.card
              ? `${publicState.players[publicPickNotice.seat]?.name ?? '玩家'} 翻 ${publicPickNotice.pile === 1 ? '弃牌堆·贰' : '弃牌堆·壹'}，取走 ${CARD_NAMES[publicPickNotice.card.type]}（${COLOR_NAMES[publicPickNotice.card.color]}），牌面公开`
              : `${publicState.players[publicPickNotice.seat]?.name ?? '玩家'} 翻 ${publicPickNotice.pile === 1 ? '弃牌堆·贰' : '弃牌堆·壹'} 取牌 · 牌面不公开`
          }
        >
          <span className="public-play__stamp">翻堆</span>
          <div className="public-play__cards">
            {publicPickNotice.card ? (
              <CardView
                type={publicPickNotice.card.type}
                color={publicPickNotice.card.color}
                size="mini"
                compact
                rule="tag"
                num=""
                className="public-play__card"
              />
            ) : (
              <CardView
                type="shell"
                color="deepBlue"
                size="mini"
                compact
                back
                className="public-play__card"
              />
            )}
          </div>
          <div className="public-play__copy">
            <b>
              {publicPickNotice.seat === viewSeat ? '你' : publicState.players[publicPickNotice.seat]?.name}{' '}
              翻 {publicPickNotice.pile === 1 ? '弃牌堆 · 贰' : '弃牌堆 · 壹'} 取牌
            </b>
            <span>
              {publicPickNotice.card
                ? '已加入手牌 · 原本是公开顶牌，牌面公开'
                : '取走 1 张 · 牌面不公开'}
            </span>
          </div>
        </div>
      )}
        </div>
      )}

      {turnNotice &&
        (turnNotice === 'extra' || myLastChance) &&
        (!requiresHandoff || turnNotice === 'extra') && (
        <TurnNotice
          mode={turnNotice}
          lastChance={myLastChance}
          canDraw={isMyTurn && phase === 'turn-draw'}
          onCta={() => {
            setTurnNotice(null);
            if (isMyTurn && phase === 'turn-draw') {
              const deck = document.querySelector<HTMLElement>('.gt-deck');
              deck?.focus();
              deck?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
          }}
          onClose={() => setTurnNotice(null)}
        />
      )}

      <div className="gt-main">
        <div className="gt-left">
          <div className="gt-stage">
          <div
            className={`gt-seats${playerCount === 4 && botSeats.length > 0 ? ' gt-seats--4' : ''}`}
          >
            {opponents.map((player) => (
              <SeatCard
                key={player.seat}
                player={player}
                isTurn={player.seat === publicState.currentSeat}
                isNext={nextSeat === player.seat && !isMyTurn}
                bot={botSeats.includes(player.seat)}
                thinking={botThinkingSeat === player.seat}
                alert={
                  activePublicPlay?.targetSeat !== undefined &&
                  activePublicPlay.targetSeat === player.seat &&
                  activePublicPlay.effect !== 'steal'
                }
                boatWake={activePublicPlay?.effect === 'boat' && activePublicPlay.seat === player.seat}
                pairLanding={publicPairSeat === player.seat}
                jellyfishLocked={player.jellyfishLocked}
                emoji={activeEmojis[player.seat]?.emoji}
                lootable={stealTargetSeats.has(player.seat) || targetingSeats.has(player.seat)}
                lootLabel={stealDuoKind === 'shark-pair' ? '可夺' : stealDuoKind === 'swimmer-pair' ? '可换' : '可偷'}
                targeting={sharkTargeting}
                blockedLabel={sharkTargeting ? targetBlockedLabel(player) : undefined}
                onPickTarget={
                  sharkTargeting && targetingSeats.has(player.seat)
                    ? () => chooseSharkTarget(player.seat)
                    : undefined
                }
                stealVictim={stealResult?.victimSeat === player.seat}
                onOpenTable={
                  player.table.length > 0
                    ? () => setOpponentTableSeat(player.seat)
                    : undefined
                }
              />
            ))}
          </div>

          <div className="gt-center">
            <div className="gt-tablemat">
            <div
              className={`gt-pairs${myTable.length === 0 ? ' gt-pairs--empty' : ''}`}
              role="group"
              aria-label={`我的桌面${myTable.length > 0 ? `，${Math.ceil(myTable.length / 2)} 组` : '，还没有牌'}；打出的牌放这里，仍然计分`}
            >
              <div className="gt-pairs__head">
                <span className="gt-pairs__label">
                  我的桌面{myTable.length > 0 ? ` · ${Math.ceil(myTable.length / 2)} 组` : ''}
                </span>
                <span className="gt-pairs__note">
                  {myTable.length > 0 ? '公开 · 打出的牌仍计分' : '公开 · 打出的对子放这里'}
                </span>
              </div>
              <div
                ref={pairsScroll.ref}
                className="gt-pairs__list"
                onScroll={() => pairsScroll.update()}
              >
                {pairSlots.map((pair, index) =>
                  pair ? (
                    (() => {
                      const pairKey = pair.map((card) => card.cardId).join('|');
                      const landing = pairLanding?.key === pairKey;
                      return (
                    <span
                      className={`gt-pair gt-pair--chip${landing ? ' gt-pair--landed' : ''}`}
                      key={pair[0]?.cardId ?? index}
                    >
                      {pair.map((card, cardIndex) => (
                        <button
                          key={card.cardId}
                          data-card-id={card.cardId}
                          type="button"
                          className={`gt-pair__card${cardIndex === 1 ? ' gt-pair__card--second' : cardIndex === 2 ? ' gt-pair__card--third' : ''}`}
                          aria-label={`${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}），查看详情`}
                          onClick={() => setPreviewCardId(card.cardId)}
                        >
                          <CardView
                            type={card.type}
                            color={card.color}
                            size="hand"
                            compact
                            rule="tag"
                            num=""
                            scoreSource={myCardScores.get(card.cardId)}
                          />
                        </button>
                      ))}
                      {landing && (
                        <span className="gt-pair__seal" aria-hidden="true">
                          对子 +1
                        </span>
                      )}
                    </span>
                      );
                    })()
                  ) : (
                    <span
                      className="gt-pair gt-pair--chip is-empty"
                      key={`empty-${index}`}
                      aria-label="空对子槽"
                    >
                      <i aria-hidden="true" />
                      <i aria-hidden="true" />
                      <em aria-hidden="true">空</em>
                    </span>
                  ),
                )}
                <ScrollAffordance
                  state={pairsScroll.state}
                  tone="table"
                  onLeft={() => pairsScroll.scrollByStep(-1)}
                  onRight={() => pairsScroll.scrollByStep(1)}
                />
              </div>
            </div>
            <div className="gt-piles" ref={pilesRef} data-log-mode="hidden" data-log-rows="3">
              <div className="gt-piles__stack">
              <div className="gt-piles__row">
              <DeckPile
                count={publicState.deckCount}
                tag={
                  canDraw && publicState.deckCount > 0
                    ? extraTurnDraw
                      ? '额外回合 · 拿牌'
                      : '先拿牌'
                    : canDraw && publicState.deckCount === 0
                      ? '牌库已空'
                      : undefined
                }
                clickable={canDraw && publicState.deckCount > 0}
                highlight={canDraw && publicState.deckCount > 0}
                onClick={() => dispatch({ kind: 'draw-deck' })}
              />
              <span className="gt-piles__sep" aria-hidden="true" />
              <div
                className="gt-piles__discards"
                role="group"
                aria-label="弃牌堆，共两堆"
              >
                <span className="gt-piles__group-title" aria-hidden="true">
                  弃牌堆
                </span>
                <div className="gt-piles__discard-pair">
                  <PileView
                    card={publicState.discards[0]}
                    count={publicState.discardCounts[0]}
                    label="弃牌堆 · 壹"
                    shortLabel="壹"
                    scan={phase === 'pending-crab' || recentPile === 0}
                    {...pileProps(0)}
                    onPreview={() => {
                      const top = publicState.discards[0];
                      if (top) {
                        setPreviewCardId(top.cardId);
                      }
                    }}
                  />
                  <PileView
                    card={publicState.discards[1]}
                    count={publicState.discardCounts[1]}
                    label="弃牌堆 · 贰"
                    shortLabel="贰"
                    scan={phase === 'pending-crab' || recentPile === 1}
                    {...pileProps(1)}
                    onPreview={() => {
                      const top = publicState.discards[1];
                      if (top) {
                        setPreviewCardId(top.cardId);
                      }
                    }}
                  />
                </div>
              </div>
              </div>
              <PileLogBar
                log={publicState.eventLog}
                players={publicState.players}
                onOpen={() => setLogOpen(true)}
                limit={pileLogRows}
              />
              </div>
            </div>
            <div className="gt-mystats">
            <div className="gt-colors" role="group" aria-label="颜色收集">
              <span className="gt-colors__head">
                颜色收集 <small>同色计数</small>
              </span>
              <div className="gt-colors__tracks">
                {CARD_COLORS.map((color) => {
                  const count = myScore.colorCounts[color];
                  const majority = count > 0 && count === maxColorCount;
                  return (
                    <span
                      key={color}
                      className={`gt-color${majority ? ' is-majority' : ''}`}
                      aria-label={`${COLOR_NAMES[color]} ${count} 张`}
                    >
                      <i
                        style={{ background: `var(--gc-${color})` }}
                        aria-hidden="true"
                      />
                      <b>{count}</b>
                      <span>{COLOR_NAMES[color]}</span>
                    </span>
                  );
                })}
              </div>
              {lastChanceActive && (
                <span className="gt-colors__bonus">
                  最后机会 +{myScore.colorBonus}
                </span>
              )}
            </div>

            <div
              className="gt-goal"
              aria-label={`宣言进度：本轮 ${myScore.cardPoints} 分，需 7 分；总分 ${me?.score ?? 0}/${targetScore}`}
            >
              <span className="gt-goal__label">宣言进度</span>
              <span className="gt-goal__track" aria-hidden="true">
                <i style={{ width: `${declareProgress}%` }} />
              </span>
              <span className="gt-goal__text">
                <b>{myScore.cardPoints}</b>/7
              </span>
            </div>
            </div>

            </div>
            {/* 移动端与横屏在舞台底部保留日志槽；桌面端只使用右栏日志 */}
            <GameLogTicker
              variant="mobile"
              log={tickerLog}
              players={publicState.players}
              onOpen={() => setLogOpen(true)}
            />
          </div>

          </div>

          <div className="gt-bottom gt-player-panel gt-player-panel--self">
            <div className="gt-status">
              <span className="gt-myzone__id">
                <span
                  className="gt-self-pin"
                  style={{ background: `var(--gc-${getStarterColor(viewSeat)})` }}
                  aria-hidden="true"
                >
                  {(me?.name ?? '我').charAt(0)}
                </span>
                <b>我的牌</b>
                <small>
                  桌面 {Math.ceil(myTable.length / 2)} 组 · 手牌 {myCards.length} 张 · 仅你可见
                </small>
              </span>
              <span className="gt-hand-count">
                手牌 <b>{myCards.length}</b> 张
              </span>
              {myCards.length > 0 && (
                <span className="gt-hand-hint">长按看规则</span>
              )}
              {pileLogMode === 'hidden' && (
                <button
                  type="button"
                  className="gt-log-pill"
                  onClick={() => setLogOpen(true)}
                  aria-label={`查看公开日志，共 ${publicState.eventLog.length} 条`}
                >
                  日志 {publicState.eventLog.length} 条 ›
                </button>
              )}
              <button
                type="button"
                className="gt-score gt-score--button"
                aria-label={`查看我的牌与计分明细：本轮卡牌分 ${myScore.cardPoints}，总分 ${me?.score ?? 0}/${targetScore}`}
                onClick={() => setMyCardsOpen(true)}
              >
                <span className="gt-score__item">
                  <span className="gt-score__label">本轮</span>
                  <b>{myScore.cardPoints}</b>
                </span>
                <span className="gt-score__item gt-score__item--total">
                  <span className="gt-score__label">总分</span>
                  <em className="gt-score__total">
                    {me?.score ?? 0}
                    <small>/{targetScore}</small>
                  </em>
                </span>
                <span className="gt-score__goal" aria-hidden="true">
                  宣言 <span className="gt-score__goal-num">{myScore.cardPoints}</span>/7
                </span>
                <span className="gt-score__detail">明细 ›</span>
                {activeEmojis[viewSeat] && (
                  <span
                    className="gt-self-reaction"
                    role="status"
                    aria-label={`你发送了表情 ${activeEmojis[viewSeat]?.emoji}`}
                  >
                    <span aria-hidden="true">{activeEmojis[viewSeat]?.emoji}</span>
                  </span>
                )}
                {scoreBump && (
                  <span key={scoreBump.id} className="gt-score__bump" aria-hidden="true">
                    {formatScoreDelta(scoreBump.delta)}
                  </span>
                )}
                {lastChanceActive && (
                  <span className="gt-score__color">颜色奖励 +{myScore.colorBonus}</span>
                )}
                {(me?.coralShells ?? 0) > 0 && (
                  <span className="gt-score__coral">
                    珊瑚护盾 ×{me?.coralShells}
                  </span>
                )}
              </button>
            </div>
            <HandFan
              cards={myCards}
              selectedIds={selected}
              onToggle={toggleCard}
              onPreview={setPreviewCardId}
              suggestedIds={suggestedIds}
              waiting={!isMyTurn}
              shaken={stolenNotice}
              flashId={handFlashId}
              stolenGap={stolenGap}
              scoreSources={myCardScores}
              drawDrop={
                choosing && !keepChoice
                  ? {
                      over: drawTarget === 'hand',
                      canPlace: Boolean(drawSelectedId),
                      onClick: () => {
                        if (drawSelectedId) {
                          placeDrawCard(drawSelectedId, 'hand');
                        }
                      },
                    }
                  : undefined
              }
            />
            {selectedDetail && firstSelected && (
              <button
                type="button"
                className="gt-selected"
                onClick={() => setPreviewCardId(firstSelected.cardId)}
              >
                <i style={{ background: `var(--gc-${firstSelected.color})` }} />
                <b>{selectedDetail.name}</b>
                <span className="gt-selected__color">{COLOR_NAMES[firstSelected.color]}</span>
                <span>{selectedDetail.short}</span>
                <span className="gt-selected__more">查看详情 ›</span>
              </button>
            )}
            {selectedCards.length === 2 && firstSelected && (
              <div className={`gt-selected gt-selected--pair${duo ? ' is-valid' : ' is-invalid'}`}>
                {selectedCards.map((card) => (
                  <i key={card.cardId} style={{ background: `var(--gc-${card.color})` }} />
                ))}
                <b>
                  {selectedCards[0]?.type === selectedCards[1]?.type
                    ? `${CARD_NAMES[firstSelected.type]} ×2`
                    : selectedCards
                        .map((card) => CARD_NAMES[card.type])
                        .join(' + ')}
                </b>
                <span>{duo ? `可打对子 · ${DUO_LABELS[duo]}` : '这两张不能配对'}</span>
              </div>
            )}
            <div
              className={`gt-bottomline${isMyTurn ? ' gt-bottomline--mine' : ' gt-bottomline--wait'}${hasTurnActions || showWaitbar ? '' : ' gt-bottomline--idle'}`}
            >
              {showWaitbar && (
                <div className="gt-waitbar" role="status">
                  <i className="gt-waitbar__dot" aria-hidden="true" />
                  <span>等待 {currentPlayer?.name ?? '对手'} 行动…</span>
                  <em>
                    下一个：{iAmNext ? '你' : (publicState.players[nextSeat]?.name ?? '')}
                  </em>
                </div>
              )}
              <div className="gt-hint" role="status">
                {privateNotice?.seat !== viewSeat && !isMyTurn && (
                  <span className="gt-hint__tag is-waiting">等待</span>
                )}
                {privateNotice?.seat === viewSeat && (
                  <span
                    className={`gt-hint__tag${stolenNotice ? ' is-stolen' : ' is-private'}`}
                  >
                    {stolenNotice ? '被偷' : '私密'}
                  </span>
                )}
                <span className="gt-hint__text">
                  {privateNotice?.seat === viewSeat && lastEffect?.card && (
                    <CardView
                      type={lastEffect.card.type}
                      color={lastEffect.card.color}
                      size="mini"
                      compact
                      rule="tag"
                      num=""
                      className="gt-hint__mini"
                    />
                  )}
                  {privateNotice?.seat === viewSeat ? privateNotice.text : hint}
                  {privateNotice?.seat !== viewSeat && myCards.length > 4
                    ? ' · 手牌可左右滑动查看'
                    : ''}
                </span>
              </div>
              <div className="gt-actions">
                {isMyTurn && phase === 'turn-action' && (
                  <>
                    {!sharkTargeting && duo && !lockedByJellyfish && (
                      <button
                        type="button"
                        className="paper-btn gt-act gt-act--duo"
                        aria-label={
                          selectedDuoTargetNotice
                            ? `${selectedDuoAria}；${selectedDuoTargetNotice}`
                            : selectedDuoAria
                        }
                        onClick={playDuo}
                      >
                        <span className="gt-act__main">打对子</span>
                        {selectedDuoName && (
                          <span className="gt-act__sub">
                            {selectedDuoName}
                            {stealDuoHint ? ` · ${stealDuoHint}` : ''}
                          </span>
                        )}
                        {stealDuoKind && (
                          <span className="gt-act__steal-seal" aria-hidden="true">
                            {stealDuoKind === 'shark-pair' ? '夺' : stealDuoKind === 'swimmer-pair' ? '换' : '偷'}
                          </span>
                        )}
                      </button>
                    )}
                    {!sharkTargeting && duo && publicState.rules?.extraSalt && !lockedByJellyfish && myCards.some((card) => card.type === 'starfish') && (
                      <button
                        type="button"
                        className="paper-btn paper-btn--ghost gt-act gt-act--trio"
                        aria-label="加一张海星组成三人组，+2 分并取消对子效果"
                        onClick={() => {
                          const starfish = myCards.find((card) => card.type === 'starfish');
                          const [first, second] = selected;
                          if (starfish && first && second) {
                            dispatch({ kind: 'play-trio', cardIds: [first, second, starfish.cardId] });
                          }
                        }}
                      >
                        <span className="gt-act__main">海星三人组</span>
                        <span className="gt-act__sub">+2 分 · 取消效果</span>
                      </button>
                    )}
                    {!sharkTargeting && privateState.legalActions.includes('coral-shell') && (
                      <button
                        type="button"
                        className="paper-btn paper-btn--ghost gt-act gt-act--coral"
                        aria-label="珊瑚礁：把一张贝壳面朝下放作护盾，免疫攻击且不计分"
                        onClick={() => setCoralOpen(true)}
                      >
                        <span className="gt-act__main">珊瑚护盾</span>
                        <span className="gt-act__sub">免偷 · 不计分</span>
                      </button>
                    )}
                    {!sharkTargeting && privateState.legalActions.includes('declare') && (
                      <button
                        type="button"
                        className="paper-btn paper-btn--seal gt-act gt-act--declare"
                        onClick={() => {
                          setEndTurnArmed(false);
                          setDeclareOpen(true);
                        }}
                      >
                        宣言 {myScore.cardPoints} 分
                      </button>
                    )}
                    {sharkTargeting ? (
                      <button
                        type="button"
                        className="paper-btn gt-act gt-act--cancel"
                        onClick={cancelSharkTargeting}
                      >
                        取消瞄准
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={`paper-btn paper-btn--ghost gt-act gt-act--end${endTurnArmed ? ' is-confirm' : ''}`}
                        aria-label={
                          endTurnArmed
                            ? `再次点击确认结束回合；${endTurnReason}`
                            : '结束回合'
                        }
                        onClick={requestEndTurn}
                      >
                        {endTurnArmed ? '确认结束' : '结束回合'}
                      </button>
                    )}
                  </>
                )}
                {isMyTurn &&
                  phase === 'turn-draw' &&
                  privateState.legalActions.includes('end-turn') && (
                    <button
                      type="button"
                      className="paper-btn paper-btn--ghost gt-act gt-act--end"
                      onClick={requestEndTurn}
                    >
                      结束回合
                    </button>
                  )}
              </div>
            </div>
          </div>
        </div>

        <div className="gt-rail">
          {tutorialCoach ? (
            <div className="gt-tutorial-slot">{tutorialCoach}</div>
          ) : (
            <GameLogTicker
              variant="rail"
              log={publicState.eventLog}
              players={publicState.players}
              onOpen={() => setLogOpen(true)}
            />
          )}
        </div>
      </div>

      <CompassMark />

      <TurnStamp
        players={publicState.players}
        round={publicState.round}
        currentSeat={publicState.currentSeat}
        phase={phase}
        viewSeat={viewSeat}
      />

      {obtainedReveal && !sheetOpen && !tutorialMode && (
        <div
          key={obtainedReveal.seq}
          className={`gt-obtain${turnNoticeVisible ? ' gt-obtain--lowered' : ''}`}
          role="status"
          aria-live="polite"
          aria-atomic="true"
          aria-label={`${obtainedReveal.tag}：${CARD_NAMES[obtainedReveal.card.type]}（${COLOR_NAMES[obtainedReveal.card.color]}）`}
        >
          <span className="gt-obtain__tag">{obtainedReveal.tag}</span>
          <button
            type="button"
            className="gt-obtain__card"
            onClick={() => setObtainedReveal(null)}
            aria-label={`${CARD_NAMES[obtainedReveal.card.type]}（${COLOR_NAMES[obtainedReveal.card.color]}），点击收起`}
          >
            <CardView
              type={obtainedReveal.card.type}
              color={obtainedReveal.card.color}
              size="lg"
              compact
              rule="short"
              num=""
            />
          </button>
          <span className="gt-obtain__meta" aria-hidden="true">
            {CARD_NAMES[obtainedReveal.card.type]}（{COLOR_NAMES[obtainedReveal.card.color]}）· 点击卡片收起
          </span>
        </div>
      )}

      {flights.map((spec) => (
        <CardFlight
          key={spec.id}
          spec={spec}
          onDone={() =>
            setFlights((list) => list.filter((item) => item.id !== spec.id))
          }
        />
      ))}

      {stealFx && (
        <StealFx
          key={stealFx.id}
          spec={stealFx}
          onDone={() => setStealFx(null)}
        />
      )}

      {publicState.pendingSteal && handoffSeat === null && !stealPrep && (
        <StealRitual
          publicState={publicState}
          privateState={privateState}
          viewSeat={viewSeat}
          onAction={(action) => {
            dispatch(action);
          }}
        />
      )}

      {publicState.pendingSteal && handoffSeat === null && stealPrep && (
        <StealPrepSheet
          role={stealPrep.role}
          reveal={stealPrep.reveal}
          onStart={() => {
            markStealIntroSeen(stealPrep.role);
            setStealPrep(null);
          }}
        />
      )}

      {privateState.lobsterOptions && (
        <LobsterSheet
          options={privateState.lobsterOptions}
          onPick={(cardId) => dispatch({ kind: 'lobster-pick', cardId })}
        />
      )}

      {privateState.rodeoOptions?.kind === 'swap' &&
        privateState.rodeoOptions.targetSeat !== undefined &&
        privateState.rodeoOptions.targetHand && (
          <RodeoSwapSheet
            targetName={
              publicState.players[privateState.rodeoOptions.targetSeat]?.name ?? '对手'
            }
            targetHand={privateState.rodeoOptions.targetHand}
            hand={myCards}
            onSwap={(cardId, targetCardId) =>
              dispatch({ kind: 'rodeo-swap', cardId, targetCardId })
            }
          />
        )}

      {privateState.rodeoOptions?.kind === 'steal-pair' &&
        privateState.rodeoOptions.targetSeat !== undefined && (
          <RodeoStealSheet
            targetName={
              publicState.players[privateState.rodeoOptions.targetSeat]?.name ?? '对手'
            }
            groups={privateState.rodeoOptions.groups ?? []}
            onSteal={(groupIndex) => dispatch({ kind: 'rodeo-steal', groupIndex })}
          />
        )}

      {isMyTurn && phase === 'pending-angelfish' && (
        <AngelfishSheet
          tops={publicState.discards}
          onPick={(pile) => dispatch({ kind: 'angelfish-take', pile })}
        />
      )}

      {coralOpen && (
        <CoralShellSheet
          shells={myCards.filter((card) => card.type === 'shell')}
          onPlace={(cardId) => dispatch({ kind: 'coral-shell', cardId })}
          onCancel={() => setCoralOpen(false)}
        />
      )}

      {choosing && drawnChoices.length > 0 && drawTraySlot && (
        <DrawTray
          choices={drawnChoices}
          keptId={keepChoice?.cardId ?? null}
          selectedId={drawSelectedId}
          forcedPile={forcedPile}
          hints={drawChoiceHints}
          currentPoints={myScore.cardPoints}
          colorCounts={myScore.colorCounts}
          declareThreshold={declareThreshold}
          totalScore={me?.score ?? 0}
          targetScore={targetScore}
          top={drawTraySlot.top}
          maxHeight={drawTraySlot.maxHeight}
          left={drawTraySlot.left}
          width={drawTraySlot.width}
          onSelect={(cardId) =>
            setDrawSelectedId((current) => (current === cardId ? null : cardId))
          }
          onResetKeep={() => {
            setDrawKeepId('');
            setDrawSelectedId(null);
            setDrawTarget(null);
          }}
          getTarget={getDrawTarget}
          onTargetChange={setDrawTarget}
          onDrop={placeDrawCard}
        />
      )}

      {starterDrawVisible && publicState.starterReveal && (
        <StarterDraw
          players={publicState.players}
          reveal={publicState.starterReveal}
          viewSeat={viewSeat}
          onDone={() => {
            dispatch({ kind: 'confirm-starter' });
            setStarterDrawVisible(false);
          }}
        />
      )}

      {requiresHandoff &&
        !starterDrawVisible &&
        handoffSeat !== null &&
        phase !== 'round-end' &&
        phase !== 'game-over' && (
        <HandoffOverlay
          name={publicState.players[handoffSeat]?.name ?? '下一位玩家'}
          step={
            phase === 'pending-steal'
              ? publicState.pendingSteal?.stage === 'arrange'
                ? '下一步：整理手牌'
                : '下一步：悬起一张'
              : phase === 'turn-draw'
                ? '下一步：先拿牌'
                : extraTurnDraw
                  ? '下一步：拿牌，或继续打对子'
                  : '下一步：继续行动'
          }
          onReady={() => {
            setHandoffSeat(null);
            flushPendingIntro();
          }}
        />
      )}

      {isMyTurn && phase === 'pending-crab' && (
        <CrabSheet
          options={privateState.crabOptions}
          pilesEmpty={pilesEmpty}
          crab={privateState.crab}
          onOpen={(pile) => dispatch({ kind: 'crab-open', pile })}
          onPick={(cardId) => dispatch({ kind: 'crab-pick', cardId })}
        />
      )}
      {sharkTargetOpen && (
        <SharkTargetSheet
          mode={duo === 'swimmer-pair' ? 'swap' : duo === 'shark-pair' ? 'pair' : 'steal'}
          stealMode={publicState.rules?.stealMode ?? 'random'}
          rows={sharkTargetRows}
          onPick={chooseSharkTarget}
          onCancel={() => setSharkTargetOpen(false)}
        />
      )}
      {opponentTablePlayer && (
        <PublicTableSheet
          player={opponentTablePlayer}
          onClose={() => setOpponentTableSeat(null)}
        />
      )}
      {declareOpen && (
        <DeclareSheet
          score={myScore.cardPoints}
          stopAllowed={!pepperHas('diodon-fish')}
          hint={declareHint}
          onDeclare={(mode) => {
            setDeclareOpen(false);
            dispatch({ kind: 'declare', mode });
          }}
          onCancel={() => setDeclareOpen(false)}
        />
      )}
      {phase === 'round-end' && publicState.roundResult && (
        <RoundResultSheet
          result={publicState.roundResult}
          declarerSeat={publicState.declared?.seat ?? null}
          target={targetScore}
          playerCount={playerCount}
          nextStarterName={nextStarterName}
          viewSeat={viewSeat}
          players={publicState.players}
          readySeats={roundReadySeats}
          isHost={session.isHost}
          requiresHandoff={requiresHandoff}
          pepper={publicState.pepper}
          onPepperKeep={(eventId) => dispatch({ kind: 'pepper-keep', eventId })}
          onReady={() => dispatch({ kind: 'ready', seat: viewSeat })}
          onReadyAll={() => {
            for (const player of publicState.players) {
              dispatch({ kind: 'ready', seat: player.seat });
            }
          }}
          onForceNext={() => dispatch({ kind: 'next-round', force: true })}
        />
      )}
      {phase === 'game-over' && (
        <GameOverSheet
          winner={
            publicState.players.find((player) => player.seat === publicState.winnerSeat) ?? null
          }
          players={publicState.players}
          target={targetScore}
          playerCount={playerCount}
          result={publicState.roundResult}
          viewSeat={viewSeat}
          onRestart={session.isHost ? restart : undefined}
        />
      )}
      {myCardsOpen && (
        <MyCardsSheet
          hand={myCards}
          table={myTable}
          deckCount={publicState.deckCount}
          breakdown={myScore}
          totalScore={me?.score ?? 0}
          targetScore={targetScore}
          seat={viewSeat}
          players={publicState.players}
          privateEvents={privateState.privateEvents}
          scoreSources={myCardScores}
          onPreview={setPreviewCardId}
          onClose={() => setMyCardsOpen(false)}
        />
      )}
      {previewCard && (
        <CardPreview
          card={previewCard}
          ownCards={ownCards}
          scoreSource={myCardScores.get(previewCard.cardId)}
          onClose={() => setPreviewCardId(null)}
        />
      )}
      {rulesOpen && (
        <RulesSheet
          rules={publicState.rules}
          onClose={() => setRulesOpen(false)}
        />
      )}

      {logOpen && (
        <GameLogSheet
          log={publicState.eventLog}
          players={publicState.players}
          onClose={() => setLogOpen(false)}
        />
      )}

      {emojiOpen && (
        <EmojiPanel
          muted={emojiMuted}
          onToggleMuted={() => {
            const next = !emojiMuted;
            setEmojiMuted(next);
            writeEmojiMuted(next);
          }}
          onSend={(emoji) => {
            dispatch({ kind: 'send-emoji', emoji });
            setEmojiOpen(false);
          }}
          onClose={() => setEmojiOpen(false)}
        />
      )}

      {error && (
        <div className="gt-toast" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}

export function HotseatGame() {
  const playerCount = readPlayerCount();
  const extra = readExtraMode(window.location.search, window.location.hash);
  const stealOverride = readStealMode(window.location.search, window.location.hash);
  const rules = stealOverride
    ? { ...rulesForMode(extra), stealMode: stealOverride }
    : rulesForMode(extra);
  const [session] = useState(() =>
    createHotseatSession(PLAYER_NAMES.slice(0, playerCount), {
      rules,
    }),
  );
  return <GameTable session={session} title={extra ? 'Extra 版试玩' : '本地试玩'} />;
}