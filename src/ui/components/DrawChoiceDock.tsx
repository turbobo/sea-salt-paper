import { useEffect, useRef } from 'react';
import type { CardRef } from '../../core/cards';
import { getDrawChoiceHint } from '../draw-choice-hints';
import { CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';
import { CardView } from './CardView';

const LONG_PRESS_MS = 380;
const MOVE_TOLERANCE_PX = 10;
const PILE_LABELS = ['弃牌堆 · 壹', '弃牌堆 · 贰'] as const;

interface DrawChoiceDockProps {
  choices: CardRef[];
  keepId: string;
  step: 1 | 2;
  forcedPile: 0 | 1 | null;
  hand: CardRef[];
  ownCards: CardRef[];
  onSelect: (cardId: string) => void;
  onBack: () => void;
  onPreview: (cardId: string | null) => void;
}

export function DrawChoiceDock({
  choices,
  keepId,
  step,
  forcedPile,
  hand,
  ownCards,
  onSelect,
  onBack,
  onPreview,
}: DrawChoiceDockProps) {
  const keepCard = choices.find((card) => card.cardId === keepId) ?? null;
  const discardCard = keepCard
    ? (choices.find((card) => card.cardId !== keepCard.cardId) ?? null)
    : null;
  const effectiveStep = step === 2 && keepCard && discardCard ? 2 : 1;
  const rootRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const startRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (effectiveStep === 2) {
        const pile = document.querySelector<HTMLElement>(
          '.gt-piles .gt-pile:not(:disabled)',
        );
        (pile ?? backRef.current)?.focus({ preventScroll: true });
        return;
      }
      const selected = rootRef.current?.querySelector<HTMLElement>(
        '.gt-dock__cand.is-keep',
      );
      const first = rootRef.current?.querySelector<HTMLElement>('.gt-dock__cand');
      (selected ?? first)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [effectiveStep, choices.length]);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const startPress = (e: React.PointerEvent, cardId: string) => {
    if (e.pointerType !== 'touch') {
      return;
    }
    suppressClickRef.current = false;
    startRef.current = { x: e.clientX, y: e.clientY };
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      suppressClickRef.current = true;
      startRef.current = null;
      onPreview(cardId);
    }, LONG_PRESS_MS);
  };

  const movePress = (e: React.PointerEvent) => {
    if (startRef.current === null) {
      return;
    }
    if (
      Math.abs(e.clientX - startRef.current.x) > MOVE_TOLERANCE_PX ||
      Math.abs(e.clientY - startRef.current.y) > MOVE_TOLERANCE_PX
    ) {
      clearTimer();
      startRef.current = null;
    }
  };

  const endPress = () => {
    clearTimer();
    startRef.current = null;
  };

  const clickCard = (cardId: string) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    onSelect(cardId);
  };

  const pressHandlers = (cardId: string) => ({
    onPointerDown: (e: React.PointerEvent) => startPress(e, cardId),
    onPointerMove: movePress,
    onPointerUp: endPress,
    onPointerCancel: endPress,
    onPointerLeave: endPress,
  });

  const renderCard = (card: CardRef, mode: 'choose' | 'pending') => {
    const hint = getDrawChoiceHint(card, hand, ownCards);
    const selected = card.cardId === keepCard?.cardId;
    const className =
      mode === 'pending'
        ? 'gt-dock__cand is-pending'
        : selected
          ? 'gt-dock__cand is-keep'
          : 'gt-dock__cand is-choose';
    const stamp =
      mode === 'pending' ? '待弃牌' : selected ? '已选择' : '选这张入手';
    const aria =
      mode === 'pending'
        ? `待弃牌 ${CARD_NAMES[card.type]} · ${COLOR_NAMES[card.color]}；点按返回重选，长按查看牌面`
        : selected
          ? `已选择 ${CARD_NAMES[card.type]} · ${COLOR_NAMES[card.color]}；点按继续下一步`
          : `选择 ${CARD_NAMES[card.type]} · ${COLOR_NAMES[card.color]} 作为手牌；长按查看牌面`;
    return (
      <button
        key={card.cardId}
        type="button"
        className={className}
        aria-pressed={mode === 'choose' ? selected : undefined}
        aria-label={aria}
        {...pressHandlers(card.cardId)}
        onClick={() => {
          if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
          }
          if (mode === 'pending') {
            onBack();
          } else {
            clickCard(card.cardId);
          }
        }}
      >
        <span className="gt-dock__stamp">{stamp}</span>
        <CardView
          type={card.type}
          color={card.color}
          size="hand"
          compact
          rule="short"
          num=""
        />
        <span className="gt-dock__meta">
          <b>{CARD_NAMES[card.type]}</b>
          <small>{COLOR_NAMES[card.color]}</small>
        </span>
        <span className="gt-dock__tags">
          {hint.winNow && <span className="sheet-tag is-win">第 4 张即胜</span>}
          {hint.canPair && <span className="sheet-tag is-pair">可成对</span>}
          {hint.showProgress && <span className="sheet-tag">{hint.detail.short}</span>}
          {hint.scoreDelta > 0 && (
            <span className="sheet-tag is-score">本轮 +{hint.scoreDelta}</span>
          )}
        </span>
      </button>
    );
  };

  return (
    <div
      ref={rootRef}
      className={`gt-dock gt-dock--step${effectiveStep}`}
      role="region"
      aria-label={
        effectiveStep === 1
          ? '抽牌选择，第 1 步，选一张作为手牌'
          : '抽牌选择，第 2 步，选择待弃牌放入的弃牌堆'
      }
    >
      <div className="gt-dock__head" role="status" aria-live="polite">
        {effectiveStep === 1
          ? '第 1 步 / 共 2 步 · 选一张作为手牌'
          : `第 2 步 / 共 2 步 · 把「${discardName(discardCard)}」放入弃牌堆`}
      </div>
      {effectiveStep === 2 && keepCard && (
        <div className="gt-dock__kept-chip">
          已入手 · {CARD_NAMES[keepCard.type]}（{COLOR_NAMES[keepCard.color]}）
        </div>
      )}
      <div className="gt-dock__cands">
        {effectiveStep === 1
          ? choices.map((card) => renderCard(card, 'choose'))
          : discardCard && renderCard(discardCard, 'pending')}
      </div>
      <div className="gt-dock__divider">
        {effectiveStep === 1
          ? '先选一张；另一张将在下一步弃到弃牌堆'
          : forcedPile === null
            ? '点亮的弃牌堆 · 点哪个就放到哪堆'
            : `空弃牌堆必须先填 · 只能放到「${PILE_LABELS[forcedPile]}」`}
      </div>
      {effectiveStep === 2 && (
        <button
          ref={backRef}
          type="button"
          className="gt-dock__back"
          onClick={onBack}
        >
          ← 返回重选
        </button>
      )}
    </div>
  );
}

function discardName(card: CardRef | null): string {
  return card ? CARD_NAMES[card.type] : '另一张';
}
