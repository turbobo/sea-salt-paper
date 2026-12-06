import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CardView } from '../components/CardView';
import { CardPreview } from '../components/CardPreview';
import { CompassMark } from '../components/CompassMark';
import { BackControl } from '../components/PageFrame';
import { ConfirmDialog } from '../components/ModalSurface';
import { HandoffOverlay } from '../components/HandoffOverlay';
import { TurnStamp } from '../components/TurnStamp';
import { MyCardsSheet } from '../components/MyCardsSheet';
import { TurnNotice } from '../components/TurnNotice';
import { PlayerPanelHeader, SeatCard } from '../components/SeatCard';
import { PileView, DeckPile } from '../components/PileView';
import { HandFan } from '../components/HandFan';
import { PublicPlayNotice } from '../components/PublicPlayNotice';
import { RulesSheet } from '../components/RulesSheet';
import { GameLogSheet } from '../components/GameLogSheet';
import { CardFlight, type CardFlightSpec } from '../components/CardFlight';
import { StealFx, type StealFxSpec } from '../components/StealFx';
import { ScrollAffordance, useScrollAffordance } from '../components/ScrollAffordance';
import { findNewPair, planFlight, prefersReducedMotion } from '../motion';
import { StarterDraw } from '../components/StarterDraw';
import { EmojiPanel } from '../components/EmojiPanel';
import { ToolsMenu } from '../components/ToolsMenu';
import { StealRitual } from '../components/StealRitual';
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
import { DrawChoiceDock, type DrawTarget } from '../components/DrawChoiceDock';
import { useGameView } from '../hooks/useGameView';
import { createHotseatSession, type GameSession } from '../../net/game-session';
import { getDuoKind } from '../../core/engine';
import { readExtraMode, readStealMode, rulesForMode } from '../game-mode';
import { scoreCardsWithSources, scoreOptionsForPlayer } from '../../core/scoring';
import { describeCardScore } from '../card-score';
import { getCardDetail } from '../card-details';
import { duoPartners, findDuo } from '../duo-hints';
import { getStealTargets, getPairStealTargets } from '../shark-targets';
import { PEPPER_EVENTS } from '../../core/pepper';
import { toUserError } from '../error-copy';
import { formatPrivateEffect } from '../effect-copy';
import { playSound, readSoundEnabled, writeSoundEnabled } from '../sound';
import { getGoalProgress, getNextStarterName } from '../round-goal';
import { getTurnNotice, type TurnNoticeMode, type TurnSnapshot } from '../turn-notice-state';
import { getLastChanceRemaining, isNextSeat, needsEndTurnConfirmation } from '../turn-actions';
import { canPlaceDrawDiscard, getForcedDiscardPile } from '../draw-choice-hints';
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
} from '../../core/types';
import type { CardRef } from '../../core/cards';
import { getTableCardGroups } from '../table-card-groups';
import { UI, CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';

const PLAYER_NAMES = ['你', '阿福', '小美', '大壮'];
const OPPONENT_FLIGHT_SCALE = 1.2;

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

export function GameTable({
  session,
  title,
  onExit,
  connectionNotice,
  remoteNotice,
}: {
  session: GameSession;
  title?: string;
  onExit?: () => void;
  connectionNotice?: string;
  remoteNotice?: { id: number; text: string };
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
  const phase = publicState.phase;
  const actingSeat = phase === 'round-end' || phase === 'game-over' || publicState.starterReveal
    ? null
    : publicState.pendingSteal?.stage === 'arrange'
      ? publicState.pendingSteal.victimSeat
      : publicState.currentSeat;
  const opponents = publicState.players.filter((player) => player.seat !== viewSeat);
  const [selected, setSelected] = useState<string[]>([]);
  const [previewCardId, setPreviewCardId] = useState<string | null>(null);
  const [drawKeepId, setDrawKeepId] = useState<string | null>(null);
  const [drawSelectedId, setDrawSelectedId] = useState<string | null>(null);
  const [drawTarget, setDrawTarget] = useState<DrawTarget | null>(null);
  const [drawSubmitted, setDrawSubmitted] = useState(false);
  const [declareOpen, setDeclareOpen] = useState(false);
  const [coralOpen, setCoralOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<'exit' | 'restart' | null>(null);
  const [secondaryPanel, setSecondaryPanel] = useState<{ target: number | 'log'; anchor: HTMLButtonElement } | null>(null);
  const [endTurnArmed, setEndTurnArmed] = useState(false);
  const endTurnArmedAtRef = useRef(0);
  const [sharkTargetOpen, setSharkTargetOpen] = useState(false);
  const [pendingSharkDuo, setPendingSharkDuo] = useState<[string, string] | null>(null);
  const [publicPlayQueue, setPublicPlayQueue] = useState<PublicPlayEvent[]>([]);
  const [activePublicPlay, setActivePublicPlay] = useState<PublicPlayEvent | null>(null);
  const seenPublicPlayRef = useRef<number | null>(null);
  const publicPlayInitRef = useRef(false);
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
      setDrawSubmitted(false);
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
  }, [phase, viewSeat, publicState.round]);
  useEffect(() => {
    setSecondaryPanel(null);
  }, [viewSeat, publicState.round]);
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
  const myTableGroups = useMemo(() => me ? getTableCardGroups(me) : [], [me]);
  const { breakdown: myScore, byCard: myCardScores } = useMemo(
    () => scoreCardsWithSources([...myTable, ...myCards], scoreOptionsForPlayer(publicState, viewSeat), myTableGroups),
    [myCards, myTable, myTableGroups, publicState, viewSeat],
  );
  const pairsScroll = useScrollAffordance<HTMLDivElement>({
    itemSelector: '.gt-pair--chip',
    stepSelector: '.gt-pair--chip',
    gap: 8,
    updateKey: myTable.length,
  });
  const declareThreshold = pepperHas('treasure-chest') ? 10 : 7;
  const selectedCards = selected
    .map((id) => myCards.find((card) => card.cardId === id))
    .filter((card): card is NonNullable<typeof card> => Boolean(card));
  const duo = selectedCards.length === 2
    ? getDuoKind(selectedCards, publicState.rules, waterRodeo)
    : null;
  const ownCards = [...myCards, ...myTable];
  const drawnChoices = privateState.drawnChoices ?? [];
  const previewCard = previewCardId
    ? ([
        ...ownCards,
        ...drawnChoices,
        ...publicState.discards.filter((card): card is CardRef => Boolean(card)),
      ].find((card) => card.cardId === previewCardId) ?? null)
    : null;
  const openSecondaryPanel = handoffSeat === null && phase !== 'round-end' && phase !== 'game-over'
    ? secondaryPanel
    : null;
  const myDetailsOpen = openSecondaryPanel?.target === viewSeat;
  const logOpen = openSecondaryPanel?.target === 'log';
  const opponentDetailsPlayer = opponents.find((player) => player.seat === openSecondaryPanel?.target);
  const closeSecondaryPanel = () => setSecondaryPanel(null);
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
  const selectedDuoName =
    duo === 'shark-swimmer'
      ? '鲨+泳者'
      : duo === 'jellyfish-swimmer'
        ? '水母+泳者'
        : duo === 'lobster-crab'
          ? '龙虾+螃蟹'
          : duo === 'swimmer-pair'
            ? '泳者 ×2'
            : duo === 'shark-pair'
              ? '鲨鱼 ×2'
              : duo && selectedCards[0]
                ? `${CARD_NAMES[selectedCards[0].type]} ×2`
                : '';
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
    openSecondaryPanel,
    declareOpen,
    coralOpen,
    emojiOpen,
    sharkTargetOpen,
    handoffSeat,
  ]);

  const myLastChance = publicState.lastChancePendingSeats.includes(viewSeat);
  const lastChanceRemaining = getLastChanceRemaining(
    publicState.declared?.mode,
    publicState.lastChancePendingSeats,
    phase,
  );
  const canDrawDeck = !drawSubmitted && isMyTurn && privateState.legalActions.includes('draw-deck');
  const canTakeDiscard = !drawSubmitted && isMyTurn && privateState.legalActions.includes('take-discard');
  const canDraw = canDrawDeck || canTakeDiscard;
  const drawPhaseActive = !drawSubmitted && (canDraw || (phase === 'turn-draw' && actingSeat !== null));
  const drawCount = Math.min(publicState.deckCount, lockedByJellyfish ? 1 : 2);
  const extraTurnDraw = isMyTurn && phase === 'turn-action' && canDraw;
  const choosing = isMyTurn && phase === 'turn-choice' && drawnChoices.length === 2;
  const pilesEmpty: [boolean, boolean] = [
    publicState.discards[0] === null,
    publicState.discards[1] === null,
  ];
  const forcedPile = getForcedDiscardPile(pilesEmpty);
  const keepChoice = choosing ? drawnChoices.find((card) => card.cardId === drawKeepId) ?? null : null;
  const pendingDiscard = keepChoice
    ? drawnChoices.find((card) => card.cardId !== keepChoice.cardId)
    : drawnChoices.find((card) => card.cardId === drawSelectedId);
  const drawnChoiceKey = drawnChoices.map((card) => card.cardId).join('|');
  useEffect(() => {
    setDrawKeepId(null);
    setDrawSelectedId(null);
    setDrawTarget(null);
  }, [drawnChoiceKey, viewSeat, publicState.round]);
  useEffect(() => {
    if (!drawSubmitted || !choosing) {
      return;
    }
    const timer = window.setTimeout(() => setDrawSubmitted(false), 6000);
    return () => window.clearTimeout(timer);
  }, [choosing, drawSubmitted]);

  const [obtainedReveal, setObtainedReveal] = useState<{
    card: CardRef;
    tag: string;
    seq: number;
  } | null>(null);
  const [handFlashId, setHandFlashId] = useState<string | null>(null);
  const [flights, setFlights] = useState<(CardFlightSpec & {
    id: number;
    landing?: 'draft' | 'hand';
    settlesDraw?: boolean;
  })[]>([]);
  const placingDraw = flights.some((flight) => flight.settlesDraw);
  useEffect(() => {
    if (!drawSubmitted || choosing || placingDraw) {
      return;
    }
    const frame = window.requestAnimationFrame(() => setDrawSubmitted(false));
    return () => window.cancelAnimationFrame(frame);
  }, [choosing, drawSubmitted, placingDraw]);
  const [pairLanding, setPairLanding] = useState<{ key: string; id: number } | null>(null);
  const [publicPairSeat, setPublicPairSeat] = useState<number | null>(null);
  const [stealFx, setStealFx] = useState<(StealFxSpec & { id: number }) | null>(null);
  const [stealResult, setStealResult] = useState<{
    id: number;
    role: 'thief' | 'victim';
    card: CardRef;
    thiefName: string;
    victimName: string;
  } | null>(null);
  const [stolenGap, setStolenGap] = useState<{
    id: number;
    card: CardRef;
    thiefName: string;
  } | null>(null);
  const stolenGapSeqRef = useRef(0);
  const obtainSeqRef = useRef(0);
  const flightSeqRef = useRef(0);
  const pairLandingSeqRef = useRef(0);
  const tableRef = useRef<HTMLDivElement>(null);
  const drawOriginsRef = useRef(new Map<string, DOMRect>());
  const stagedDrawRef = useRef<{ cardId: string; origin: DOMRect } | null>(null);
  const drawSourceRef = useRef<DOMRect | null>(null);
  const drawLogRef = useRef<{ seat: number; round: number; id: number } | null>(null);
  const pairOriginsRef = useRef(new Map<string, DOMRect>());
  const pairSeenRef = useRef(new Set<string>());
  const tableSnapshotRef = useRef<string | null>(null);
  const tableRoundRef = useRef<string | null>(null);
  const pulseTimersRef = useRef(new WeakMap<Element, number>());
  const stealFxSeqRef = useRef(0);
  const stealResultSeqRef = useRef(0);
  const stealResultSeenRef = useRef(new Set<string>());
  const revealTimerRef = useRef<number | null>(null);
  const handSnapshotRef = useRef<{
    seat: number;
    round: number;
    ids: Set<string>;
    phase: Phase;
    choiceIds: string[];
    logId: number;
  } | null>(null);

  // 中央浮层互斥：弹层/预览打开时收起入手卡；动作提示期间延后展示
  const publicStackActive = Boolean(
    activePublicPlay || autoPlayNotice || actionNotice || publicPickNotice || stealResult,
  );
  const sheetOpen = Boolean(
    declareOpen ||
      confirmation ||
      coralOpen ||
      openSecondaryPanel ||
      rulesOpen ||
      emojiOpen ||
      choosing ||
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
    card: CardRef | null,
    fromEl: Element | null,
    toEl: Element | null,
    options: {
      back?: boolean;
      flip?: boolean;
      size?: { width: number; height: number };
      fromRect?: DOMRect;
      delayMs?: number;
      intent?: 'draw' | 'place';
      opponent?: boolean;
      landing?: 'draft' | 'hand';
      settlesDraw?: boolean;
    } = {},
  ): number | null => {
    if ((!fromEl && !options.fromRect) || !toEl || prefersReducedMotion()) {
      return null;
    }
    const fromRect = options.fromRect ?? fromEl?.getBoundingClientRect();
    const toRect = toEl.getBoundingClientRect();
    if (!fromRect || fromRect.width === 0 || fromRect.height === 0 || toRect.width === 0 || toRect.height === 0) {
      return null;
    }
    flightSeqRef.current += 1;
    const flightId = flightSeqRef.current;
    const from = { x: fromRect.left + fromRect.width / 2, y: fromRect.top + fromRect.height / 2 };
    const to = { x: toRect.left + toRect.width / 2, y: toRect.top + toRect.height / 2 };
    const plan = planFlight(from, to);
    const duration = options.intent === 'draw'
      ? Math.round(plan.durationMs * 1.28)
      : options.intent === 'place'
        ? Math.max(270, Math.round(plan.durationMs * 1.13))
        : plan.durationMs;
    const durationMs = options.opponent ? Math.round(duration * OPPONENT_FLIGHT_SCALE) : duration;
    setFlights((list) => [
      ...list.slice(-7),
      {
        id: flightId,
        card,
        from,
        to,
        width: options.size?.width ?? (Math.round(toRect.width) || 64),
        height: options.size?.height ?? (Math.round(toRect.height) || 90),
        back: options.back ?? false,
        flip: options.flip,
        durationMs,
        delayMs: options.delayMs,
        arc: options.intent === 'place' ? plan.arc * 0.35 : plan.arc,
        landing: options.landing,
        settlesDraw: options.settlesDraw,
      },
    ]);
    return durationMs;
  };

  const drawCardFace = (cardId: string) =>
    tableRef.current?.querySelector(`[data-draw-card="${CSS.escape(cardId)}"] .card`) ?? null;
  const deckFace = () =>
    tableRef.current?.querySelector('.gt-deck .card, .gt-deck .gt-pile__empty') ?? null;
  const discardFace = (pile: 0 | 1) =>
    tableRef.current?.querySelectorAll('.gt-piles__discard-pair .gt-pile')[pile]
      ?.querySelector('.card, .gt-pile__empty') ?? null;
  const handCardFace = (cardId: string) =>
    tableRef.current?.querySelector(`.gt-hand__item[data-card-id="${CSS.escape(cardId)}"] .card`) ?? null;
  const opponentHand = (seat: number) =>
    tableRef.current?.querySelector(`.gt-seat[data-seat="${seat}"] .gt-seat-hand`) ?? null;
  const handDrawTarget = (cardId: string) => {
    const face = handCardFace(cardId);
    const hand = face?.closest<HTMLElement>('.gt-hand');
    if (face && hand) {
      const bounds = hand.getBoundingClientRect();
      const card = face.getBoundingClientRect();
      const offsetX = Math.min(0, card.left - bounds.left) + Math.max(0, card.right - bounds.right);
      const offsetY = Math.min(0, card.top - bounds.top) + Math.max(0, card.bottom - bounds.bottom);
      if (offsetX || offsetY) {
        hand.scrollBy({ left: offsetX, top: offsetY, behavior: 'instant' });
      }
    }
    return face;
  };
  const draftArrivals = flights.flatMap(({ card, landing }) => landing === 'draft' && card ? [card.cardId] : []);
  const handArrivals = flights.flatMap(({ card, landing }) => landing === 'hand' && card ? [card.cardId] : []);

  useLayoutEffect(() => {
    const staged = stagedDrawRef.current;
    if (keepChoice && staged?.cardId === keepChoice.cardId) {
      const face = handDrawTarget(keepChoice.cardId);
      launchFlight(keepChoice, null, face, {
        fromRect: staged.origin, intent: 'place', landing: 'hand',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keepChoice?.cardId]);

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
    if (!stealKey || !stealEffect || stealEffect.fromSeat === undefined) {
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
        : opponentHand(stealEffect.fromSeat)) ??
      document.querySelector('.gt-hand');
    const toEl =
      (viewSeat === stealEffect.seat
        ? document.querySelector('.gt-hand') ?? document.querySelector('.gt-status')
        : opponentHand(stealEffect.seat)) ??
      document.querySelector('.gt-status');
    if (!fromEl || !toEl) {
      return;
    }
    const fromRect = fromEl.getBoundingClientRect();
    const toRect = toEl.getBoundingClientRect();
    if (toRect.width === 0 || toRect.height === 0) {
      return;
    }
    pulseElement(fromEl.closest('.gt-seat') ?? fromEl, 'is-stealing-source');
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
    const fromEl = opponentHand(event.targetSeat);
    const toEl = opponentHand(event.seat);
    const card = event.cards[0];
    if (card) {
      launchFlight(card, fromEl, toEl, { back: true, opponent: true, size: { width: 48, height: 67 } });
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
    const fromEl = deckFace();
    const toEl = opponentHand(event.seat);
    const card = event.cards[0];
    if (card) {
      launchFlight(card, fromEl, toEl, { back: true, opponent: true, size: { width: 48, height: 67 } });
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
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    drawOriginsRef.current.clear();
    stagedDrawRef.current = null;
    drawSourceRef.current = null;
    setDrawSubmitted(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewSeat, publicState.round]);

  useLayoutEffect(() => {
    const ids = new Set(myCards.map((card) => card.cardId));
    const previous = handSnapshotRef.current;
    handSnapshotRef.current = {
      seat: viewSeat, round: publicState.round, ids, phase,
      choiceIds: drawnChoices.map((card) => card.cardId),
      logId: lastLogId ?? 0,
    };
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
    const kept = myCards.find((card) => previous.choiceIds.includes(card.cardId) && !previous.ids.has(card.cardId));
    const obtained = kept ?? findObtainedCard(previous.ids, myCards);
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
    const take = publicState.eventLog.find((entry) =>
      entry.id > previous.logId && entry.round === publicState.round &&
      entry.seat === viewSeat && entry.kind === 'take-discard' && entry.card?.cardId === obtained.cardId,
    );
    const deckDraw = publicState.eventLog.some((entry) =>
      entry.id > previous.logId && entry.round === publicState.round &&
      entry.seat === viewSeat && entry.kind === 'draw-deck' && entry.count === 1,
    );
    let sourceEl: Element | null = null;
    if (
      matched?.type === 'fish-draw' ||
      matched?.type === 'lobster-take' ||
      matched?.type === 'dolphin-draw'
    ) {
      sourceEl = deckFace();
    } else if (matched?.type === 'rodeo-swap' && matched.fromSeat !== undefined) {
      sourceEl = document.querySelector(`.gt-seat[data-seat="${matched.fromSeat}"]`);
    } else if (matched?.type === 'steal' && matched.fromSeat !== undefined) {
      sourceEl = document.querySelector(`.gt-seat[data-seat="${matched.fromSeat}"]`);
    } else if (matched?.type === 'crab-take') {
      sourceEl = document.querySelector('.gt-piles__discards');
    } else if (take?.pile !== undefined) {
      sourceEl = discardFace(take.pile);
    } else if (kept || deckDraw) {
      sourceEl = deckFace();
    }
    const normalDraw = Boolean(kept || take || deckDraw);
    const wasStaged = kept && stagedDrawRef.current?.cardId === kept.cardId;
    const targetEl = normalDraw && !wasStaged ? handDrawTarget(obtained.cardId) : handCardFace(obtained.cardId);
    if (normalDraw) {
      setObtainedReveal(null);
    }
    pulseElement(sourceEl?.closest('.gt-pile') ?? sourceEl, 'is-dealing');
    const flightMs = wasStaged ? null : launchFlight(obtained, sourceEl, targetEl, {
      fromRect: kept
        ? drawOriginsRef.current.get(kept.cardId)
        : (take || deckDraw) ? drawSourceRef.current ?? undefined : undefined,
      intent: kept ? 'place' : normalDraw ? 'draw' : undefined,
      landing: normalDraw ? 'hand' : undefined,
      settlesDraw: Boolean(kept),
    });
    if (take || deckDraw) {
      drawSourceRef.current = null;
    }
    if (kept && effect?.type === 'dolphin-draw' && !previous.ids.has(effect.card.cardId)) {
      launchFlight(effect.card, deckFace(), handCardFace(effect.card.cardId), { intent: 'draw', delayMs: 75 });
    }
    setHandFlashId(obtained.cardId);
    if (normalDraw) {
      return;
    }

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myCards, viewSeat, publicState.round, phase, drawnChoiceKey, lastLogId]);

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

  useLayoutEffect(() => {
    const previous = drawLogRef.current;
    const round = publicState.round;
    drawLogRef.current = { seat: viewSeat, round, id: lastLogId ?? 0 };
    if (!previous || previous.seat !== viewSeat || previous.round !== round || handoffSeat !== null) {
      return;
    }
    for (const entry of publicState.eventLog) {
      if (entry.id <= previous.id || entry.round !== round) {
        continue;
      }
      const ownDraw = entry.seat === viewSeat;
      const otherHand = ownDraw ? null : opponentHand(entry.seat);
      if (entry.kind === 'draw-deck') {
        const source = deckFace();
        pulseElement(source?.closest('.gt-pile') ?? null, 'is-dealing');
        if (ownDraw && choosing) {
          drawnChoices.forEach((card, index) => {
            launchFlight(card, source, drawCardFace(card.cardId), {
              flip: true, fromRect: drawSourceRef.current ?? undefined,
              intent: 'draw', landing: 'draft', delayMs: index * 85,
            });
          });
          drawSourceRef.current = null;
        } else if (!ownDraw) {
          for (let index = 0; index < Math.min(entry.count ?? 1, 2); index += 1) {
            launchFlight(null, source, otherHand, {
              size: { width: 48, height: 67 }, delayMs: index * 85, intent: 'draw', opponent: true,
            });
          }
        }
      } else if (entry.kind === 'take-discard' && !ownDraw && entry.pile !== undefined) {
        const source = discardFace(entry.pile);
        pulseElement(source?.closest('.gt-pile') ?? null, 'is-dealing');
        launchFlight(entry.card ?? null, source, otherHand, {
          size: { width: 48, height: 67 }, intent: 'draw', opponent: true,
        });
      } else if (entry.kind === 'discard' && entry.card && entry.pile !== undefined) {
        const source = ownDraw ? tableRef.current?.querySelector('.gt-center') ?? null : otherHand;
        const target = discardFace(entry.pile);
        launchFlight(entry.card, source, target, {
          fromRect: ownDraw ? drawOriginsRef.current.get(entry.card.cardId) : undefined,
          intent: 'place',
          opponent: !ownDraw,
          settlesDraw: ownDraw,
        });
        pulseElement(target?.closest('.gt-pile') ?? null, 'is-dealing');
        if (ownDraw) {
          drawOriginsRef.current.clear();
          stagedDrawRef.current = null;
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastLogId, viewSeat, publicState.round]);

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
      setSecondaryPanel(null);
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
    if (action.kind === 'draw-deck' || action.kind === 'take-discard') {
      const source = action.kind === 'draw-deck' ? deckFace() : discardFace(action.pile);
      drawSourceRef.current = source?.getBoundingClientRect() ?? null;
    }
    const result = session.dispatch(action);
    if (result.error) {
      pairOriginsRef.current.clear();
      drawOriginsRef.current.clear();
      drawSourceRef.current = null;
      setDrawSubmitted(false);
      setError(toUserError(result.error));
      return;
    }
    setError('');
    setSelected([]);
    setTurnNotice(null);
    setEndTurnArmed(false);
    setSharkTargetOpen(false);
    setPendingSharkDuo(null);
    setCoralOpen(false);
    if (action.kind === 'draw-deck' || action.kind === 'choose-keep' || action.kind === 'take-discard' || action.kind === 'crab-pick') {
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
      if (targets.length === 0) {
        setError(
          duo === 'shark-pair'
            ? '没有可夺取对子的对手（对方桌面无两组或已有珊瑚护盾）'
            : '没有可选的对手（手牌为空、已受保护或已有珊瑚护盾）',
        );
        return;
      }
      if (targets.length > 1) {
        setPendingSharkDuo([first, second]);
        setSharkTargetOpen(true);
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

  const chooseSharkTarget = (seat: number) => {
    const pair = pendingSharkDuo;
    setSharkTargetOpen(false);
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
    closeSecondaryPanel();
    setError('');
    setTurnNotice(null);
    setPrivateNotice(null);
    setActivePublicPlay(null);
    setPublicPlayQueue([]);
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

  const exitDescription = title?.includes('房间') && session.isHost
    ? '你是房主，离开会结束房间。'
    : '当前对局进度不会保留。';

  const confirmExit = () => {
    setConfirmation(null);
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
        if (!window.confirm(`退出当前对局？${exitDescription}`)) {
          ignoreHashChangeRef.current = true;
          window.location.hash = routeRef.current;
        } else {
          routeRef.current = window.location.hash;
        }
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [exitDescription]);

  const nextSeat = (publicState.currentSeat + 1) % playerCount;
  const iAmNext = isNextSeat(playerCount, publicState.currentSeat, viewSeat) && !isMyTurn;
  const showWaitbar = !isMyTurn && phase !== 'round-end' && phase !== 'game-over';
  const hasTurnActions =
    isMyTurn &&
    (phase === 'turn-action' ||
      (phase === 'turn-draw' && privateState.legalActions.includes('end-turn')));

  const playerFeedback = endTurnArmed
    ? endTurnReason
    : privateNotice?.seat === viewSeat && !stealResult
      ? privateNotice.text
      : null;

  const nextStarterName = publicState.roundResult
    ? getNextStarterName(publicState.players, publicState.roundResult.enderSeat)
    : '';
  const offlineNotice =
    currentPlayer && !currentPlayer.connected && phase !== 'game-over'
      ? `${currentPlayer.name} 已离线，等待重连（90 秒后自动代打）…`
      : '';
  const notice = connectionNotice || offlineNotice;
  const drawReady = choosing && !drawSubmitted && draftArrivals.length === 0;

  const acceptsDiscard = (pile: 0 | 1) => canPlaceDrawDiscard(pile, forcedPile);
  const getDrawTarget = (x: number, y: number): DrawTarget | null => {
    if (!drawReady) {
      return null;
    }
    const containsPoint = (element: Element | null) => {
      const rect = element?.getBoundingClientRect();
      return rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    };
    for (const pile of [0, 1] as const) {
      if (acceptsDiscard(pile) && containsPoint(discardFace(pile)?.closest('.gt-pile') ?? null)) {
        return pile;
      }
    }
    return !keepChoice && containsPoint(tableRef.current?.querySelector('.gt-hand') ?? null)
      ? 'hand'
      : null;
  };

  const placeDrawCard = (cardId: string, target: DrawTarget, origin?: DOMRect) => {
    if (!drawReady || !drawnChoices.some((card) => card.cardId === cardId) || cardId === keepChoice?.cardId) {
      return;
    }
    if (target === 'hand') {
      if (!keepChoice) {
        const from = origin ?? drawCardFace(cardId)?.getBoundingClientRect();
        stagedDrawRef.current = from ? { cardId, origin: from } : null;
        setDrawKeepId(cardId);
        setDrawSelectedId(null);
      }
      return;
    }
    const retained = keepChoice ?? drawnChoices.find((card) => card.cardId !== cardId);
    if (!retained || !acceptsDiscard(target)) {
      return;
    }
    drawOriginsRef.current.clear();
    for (const card of drawnChoices) {
      const face = drawCardFace(card.cardId);
      const rect = card.cardId === cardId && origin ? origin : face?.getBoundingClientRect();
      if (rect) {
        drawOriginsRef.current.set(card.cardId, rect);
      }
    }
    setDrawSubmitted(true);
    dispatch({ kind: 'choose-keep', cardId: retained.cardId, pile: target });
  };

  const pileProps = (pile: 0 | 1) => {
    if (choosing) {
      const allowed = acceptsDiscard(pile);
      const drawDrop: 'ready' | 'over' | undefined = allowed && !drawSubmitted
        ? drawTarget === pile ? 'over' : 'ready'
        : undefined;
      return {
        clickable: drawReady && allowed && Boolean(pendingDiscard),
        locked: !allowed,
        drawDrop,
        onClick: () => {
          if (pendingDiscard) {
            placeDrawCard(pendingDiscard.cardId, pile);
          }
        },
      };
    }
    const available = canTakeDiscard && !pilesEmpty[pile];
    return {
      clickable: available,
      highlight: available,
      tag: available ? '取顶牌' : undefined,
      onClick: () => dispatch({ kind: 'take-discard', pile }),
    };
  };

  return (
    <div ref={tableRef} className={`game-table desk-scene${roundIntro !== null ? ' is-round-intro' : ''}${choosing || drawSubmitted ? ' is-draw-choice' : ''}`}>
      <div className="gt-ambient" aria-hidden="true" />
      <header className="gt-top">
        <BackControl onBack={() => setConfirmation('exit')} />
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
            onRestart={() => setConfirmation('restart')}
            onOpenEmoji={() => setEmojiOpen(true)}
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
            className="theme-switch__trigger gt-log-trigger"
            aria-haspopup="dialog"
            aria-expanded={logOpen}
            aria-label="查看对局日志"
            title="查看对局日志"
            onClick={(event) => setSecondaryPanel({ target: 'log', anchor: event.currentTarget })}
          >
            <i aria-hidden="true" />
            日志
          </button>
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
                isTurn={player.seat === actingSeat}
                isNext={nextSeat === player.seat && !isMyTurn}
                bot={botSeats.includes(player.seat)}
                thinking={botThinkingSeat === player.seat}
                scoreOptions={player.revealedHand === null ? undefined : scoreOptionsForPlayer(publicState, player.seat)}
                alert={
                  activePublicPlay?.targetSeat !== undefined &&
                  activePublicPlay.targetSeat === player.seat
                }
                boatWake={activePublicPlay?.effect === 'boat' && activePublicPlay.seat === player.seat}
                pairLanding={publicPairSeat === player.seat}
                emoji={activeEmojis[player.seat]?.emoji}
                detailsOpen={opponentDetailsPlayer?.seat === player.seat}
                onOpenDetails={(anchor) => setSecondaryPanel({ target: player.seat, anchor })}
              />
            ))}
          </div>

          <div className="gt-center">
            <div className="gt-tablemat">
              <div className={`gt-piles${drawPhaseActive ? ' gt-piles--draw' : ''}${choosing || drawSubmitted ? ' gt-piles--choice' : ''}`}>
                <div className="gt-match-summary">
                  <span>{title ?? '本地试玩'}</span>
                  <strong>第 {publicState.round} 轮</strong>
                  <span>任一玩家总分满<b>{targetScore}</b>即触发本局结算</span>
                  {lastChanceRemaining > 0 && (
                    <span className="gt-match-summary__last" role="status">
                      最后机会 · 剩 {lastChanceRemaining} 人
                    </span>
                  )}
                </div>
                <div className="gt-piles__stack">
                  <div className="gt-piles__row">
                    <DeckPile
                      count={publicState.deckCount}
                      drawCount={drawCount}
                      tag={canDrawDeck ? (drawCount === 1 ? '抽一张' : '抽两张，留一张') : undefined}
                      clickable={canDrawDeck && drawCount > 0}
                      highlight={canDrawDeck && drawCount > 0}
                      onClick={() => dispatch({ kind: 'draw-deck' })}
                    />
                    <div className="gt-piles__discards" role="group" aria-label="弃牌堆，共两堆">
                      <div className="gt-piles__discard-pair">
                        {([0, 1] as const).map((pile) => {
                          const card = publicState.discards[pile];
                          return (
                            <PileView
                              key={pile}
                              card={card}
                              count={publicState.discardCounts[pile]}
                              label={pile === 0 ? '弃牌堆·壹' : '弃牌堆·贰'}
                              scan={phase === 'pending-crab' || recentPile === pile}
                              {...pileProps(pile)}
                              onPreview={!choosing && card ? () => setPreviewCardId(card.cardId) : undefined}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                  <div className="gt-piles__choice">
                    {choosing && (
                      <DrawChoiceDock
                        key={drawnChoiceKey}
                        choices={drawnChoices}
                        keptId={keepChoice?.cardId ?? null}
                        selectedId={keepChoice ? pendingDiscard?.cardId ?? null : drawSelectedId}
                        arrivingIds={draftArrivals}
                        forcedPile={forcedPile}
                        pending={drawSubmitted}
                        onSelect={(cardId) => setDrawSelectedId((id) => id === cardId ? null : cardId)}
                        getTarget={getDrawTarget}
                        onTargetChange={setDrawTarget}
                        onDrop={placeDrawCard}
                        onResetKeep={() => {
                          stagedDrawRef.current = null;
                          setFlights((list) => list.filter((flight) => flight.card?.cardId !== keepChoice?.cardId));
                          setDrawKeepId(null);
                          setDrawSelectedId(null);
                        }}
                      />
                    )}
                  </div>
                  {isMyTurn && lockedByJellyfish && (
                    <div className="gt-piles__restriction" role="status">
                      水母限制 · 只能从牌库抽 1 张，本回合不能打对子或宣言
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          </div>

          <section
            className={`gt-bottom gt-player-panel gt-player-panel--self${actingSeat === viewSeat ? ' gt-player-panel--turn' : ''}`}
            aria-label="我的玩家面板"
            aria-current={actingSeat === viewSeat || undefined}
          >
            {me && (
              <PlayerPanelHeader
                player={me}
                self
                cardPoints={myScore.cardPoints}
                emoji={activeEmojis[viewSeat]?.emoji}
                open={myDetailsOpen}
                onOpenDetails={(anchor) => setSecondaryPanel({ target: viewSeat, anchor })}
              />
            )}
            <div className="gt-pairs" role="group" aria-label="打出的牌">
              <div className="gt-pairs__list" ref={pairsScroll.ref} onScroll={pairsScroll.update}>
                <span className="gt-player-cards__label">{myTableGroups.length === 0 ? '暂无对子' : '已打出'}</span>
                {myTableGroups.map((group) => {
                  const pairKey = group.map((card) => card.cardId).join('|');
                  const landing = pairLanding?.key === pairKey;
                  return (
                    <span
                      className={`gt-pair gt-pair--chip${landing ? ' gt-pair--landed' : ''}`}
                      key={pairKey}
                    >
                      {group.map((card) => {
                        const source = myCardScores.get(card.cardId);
                        const scoreLabel = source ? `，+${source.points} 分，${describeCardScore(source).detail}` : '';
                        return (
                          <button
                            key={card.cardId}
                            data-card-id={card.cardId}
                            type="button"
                            className="gt-pair__card"
                            aria-label={`${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}）${scoreLabel}，查看详情`}
                            onClick={() => setPreviewCardId(card.cardId)}
                          >
                            <CardView type={card.type} color={card.color} size="hand" compact rule="tag" num="" scoreSource={source} />
                          </button>
                        );
                      })}
                      {landing && <span className="gt-pair__seal" aria-hidden="true">对子 +1</span>}
                    </span>
                  );
                })}
                <ScrollAffordance
                  state={pairsScroll.state}
                  tone="table"
                  onLeft={() => pairsScroll.scrollByStep(-1)}
                  onRight={() => pairsScroll.scrollByStep(1)}
                />
              </div>
            </div>
            <HandFan
              cards={keepChoice ? [...myCards, keepChoice] : myCards}
              selectedIds={selected}
              onToggle={toggleCard}
              onPreview={setPreviewCardId}
              suggestedIds={suggestedIds}
              active={isMyTurn && phase === 'turn-action'}
              shaken={stolenNotice}
              flashId={handFlashId}
              stolenGap={stolenGap}
              stagedId={keepChoice?.cardId}
              drawLocked={Boolean(keepChoice) || drawSubmitted}
              landingIds={handArrivals}
              scoreSources={myCardScores}
              drawDrop={choosing && !keepChoice && !drawSubmitted ? {
                over: drawTarget === 'hand',
                canPlace: drawReady && drawSelectedId !== null,
                onClick: () => {
                  if (drawSelectedId) {
                    placeDrawCard(drawSelectedId, 'hand');
                  }
                },
              } : undefined}
            />
            {playerFeedback && <div className="gt-player-feedback" role="status">{playerFeedback}</div>}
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
              <div className="gt-actions">
                {isMyTurn && phase === 'turn-action' && (
                  <>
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
                    {duo && !lockedByJellyfish && (
                      <button
                        type="button"
                        className="paper-btn gt-act gt-act--duo"
                        aria-label={selectedDuoAria}
                        onClick={playDuo}
                      >
                        <span className="gt-act__main">打对子</span>
                        {selectedDuoName && <span className="gt-act__sub">{selectedDuoName}</span>}
                      </button>
                    )}
                    {duo && publicState.rules?.extraSalt && !lockedByJellyfish && myCards.some((card) => card.type === 'starfish') && (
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
                        海星三人组
                      </button>
                    )}
                    {privateState.legalActions.includes('coral-shell') && (
                      <button
                        type="button"
                        className="paper-btn paper-btn--ghost gt-act gt-act--coral"
                        aria-label="珊瑚礁：把一张贝壳面朝下放作护盾，免疫攻击且不计分"
                        onClick={() => setCoralOpen(true)}
                      >
                        珊瑚护盾
                      </button>
                    )}
                    {privateState.legalActions.includes('declare') && (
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
          </section>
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

      {obtainedReveal && !sheetOpen && (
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

      {publicState.pendingSteal && handoffSeat === null && (
        <StealRitual
          publicState={publicState}
          privateState={privateState}
          viewSeat={viewSeat}
          onAction={(action) => {
            dispatch(action);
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
          targets={
            duo === 'shark-pair'
              ? getPairStealTargets(publicState.players, viewSeat)
              : getStealTargets(publicState.players, viewSeat)
          }
          onPick={chooseSharkTarget}
          onCancel={() => {
            setSharkTargetOpen(false);
            setPendingSharkDuo(null);
          }}
        />
      )}
      {declareOpen && (
        <DeclareSheet
          score={myScore.cardPoints}
          stopAllowed={!pepperHas('diodon-fish')}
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
      {myDetailsOpen && openSecondaryPanel && me && (
        <MyCardsSheet
          anchor={openSecondaryPanel.anchor}
          player={me}
          groupCount={myTableGroups.length}
          breakdown={myScore}
          targetScore={targetScore}
          declareThreshold={declareThreshold}
          players={publicState.players}
          privateEvents={privateState.privateEvents}
          onClose={closeSecondaryPanel}
        />
      )}
      {opponentDetailsPlayer && openSecondaryPanel && (
        <PublicTableSheet
          anchor={openSecondaryPanel.anchor}
          player={opponentDetailsPlayer}
          targetScore={targetScore}
          bot={botSeats.includes(opponentDetailsPlayer.seat)}
          onClose={closeSecondaryPanel}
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

      {confirmation === 'exit' && (
        <ConfirmDialog title="退出对局？" description={exitDescription} confirmLabel="退出对局"
          onConfirm={confirmExit} onClose={() => setConfirmation(null)} />
      )}
      {confirmation === 'restart' && (
        <ConfirmDialog title="重新开始一局？" description="当前对局进度会清空。" confirmLabel="开始新局"
          onConfirm={() => {
            setConfirmation(null);
            restart();
          }} onClose={() => setConfirmation(null)} />
      )}

      {logOpen && openSecondaryPanel && (
        <GameLogSheet
          anchor={openSecondaryPanel.anchor}
          log={publicState.eventLog}
          players={publicState.players}
          onClose={closeSecondaryPanel}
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
