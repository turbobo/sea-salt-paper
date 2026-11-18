import { useEffect, useRef } from 'react';
import type { CardRef } from '../../core/cards';
import { getDrawChoiceHint, getDrawPileUi } from '../draw-choice-hints';
import { CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';
import { CardView } from './CardView';

const LONG_PRESS_MS = 380;
const MOVE_TOLERANCE_PX = 10;
const PILE_LABELS = ['弃牌堆 · 壹', '弃牌堆 · 贰'] as const;
const PILE_SHORT = ['壹', '贰'] as const;

interface DrawChoiceDockProps {
  choices: CardRef[];
  keepId: string;
  step: 1 | 2;
  forcedPile: 0 | 1 | null;
  hand: CardRef[];
  ownCards: CardRef[];
  piles: readonly [CardRef | null, CardRef | null];
  pileCounts: readonly [number, number];
  onSelect: (cardId: string) => void;
  onBack: () => void;
  onPile: (pile: 0 | 1) => void;
  onPreview: (cardId: string | null) => void;
}

export function DrawChoiceDock({
  choices,
  keepId,
  step,
  forcedPile,
  hand,
  ownCards,
  piles,
  pileCounts,
  onSelect,
  onBack,
  onPile,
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
  const prevStepRef = useRef<1 | 2>(1);
  const direction = effectiveStep === prevStepRef.current ? '' : effectiveStep === 2 ? 'is-forward' : 'is-back';
  useEffect(() => {
    prevStepRef.current = effectiveStep;
  }, [effectiveStep]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (effectiveStep === 2) {
        const pile = rootRef.current?.querySelector<HTMLElement>(
          '.gt-drawmodal__pile:not(:disabled)',
        );
        (pile ?? backRef.current)?.focus({ preventScroll: true });
        return;
      }
      const selected = rootRef.current?.querySelector<HTMLElement>('.gt-drawmodal__cand.is-keep');
      const first = rootRef.current?.querySelector<HTMLElement>('.gt-drawmodal__cand');
      (selected ?? first)?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [effectiveStep, choices.length]);

  // 第 2 步 Esc = 返回重选（弹窗不可取消，选择必须完成）
  useEffect(() => {
    if (effectiveStep !== 2) {
      return undefined;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [effectiveStep, onBack]);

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
        ? 'gt-drawmodal__cand is-pending'
        : selected
          ? 'gt-drawmodal__cand is-keep'
          : 'gt-drawmodal__cand is-choose';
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
        <span className="gt-drawmodal__stamp">{stamp}</span>
        <CardView
          type={card.type}
          color={card.color}
          size="hand"
          compact
          rule="short"
          num=""
        />
        <span className="gt-drawmodal__meta">
          <b>{CARD_NAMES[card.type]}</b>
          <small>{COLOR_NAMES[card.color]}</small>
        </span>
        <span className="gt-drawmodal__tags">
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
    <div className="gt-drawmodal">
      <div className="gt-drawmodal__backdrop" aria-hidden="true" />
      <div
        ref={rootRef}
        className="gt-drawmodal__panel"
        role="dialog"
        aria-modal="true"
        aria-label={
          effectiveStep === 1
            ? '抽牌选择，第 1 步，选一张作为手牌'
            : '抽牌选择，第 2 步，选择待弃牌放入的弃牌堆'
        }
      >
        {effectiveStep === 2 && (
          <button
            ref={backRef}
            type="button"
            className="gt-drawmodal__back"
            onClick={onBack}
          >
            ← 返回重选
          </button>
        )}
        <div className="gt-drawmodal__head" role="status" aria-live="polite">
          <span className="gt-drawmodal__step">
            第 {effectiveStep} 步 / 共 2 步
          </span>
          <h3>
            {effectiveStep === 1 ? '选一张作为手牌' : '把这张弃到哪个堆？'}
          </h3>
          {effectiveStep === 2 && keepCard && (
            <p className="gt-drawmodal__kept">
              已入手 · {CARD_NAMES[keepCard.type]}（{COLOR_NAMES[keepCard.color]}）
            </p>
          )}
        </div>

        <div className={`gt-drawmodal__body ${direction}`.trim()}>
          {effectiveStep === 1 ? (
            <div className="gt-drawmodal__cands">
              {choices.map((card) => renderCard(card, 'choose'))}
            </div>
          ) : (
            <>
              <div className="gt-drawmodal__cands">
                {discardCard && renderCard(discardCard, 'pending')}
              </div>
              <div className="gt-drawmodal__piles" role="group" aria-label="选择弃牌堆">
                {([0, 1] as const).map((pile) => {
                  const ui = getDrawPileUi(effectiveStep, pile, forcedPile);
                  const top = piles[pile];
                  const count = pileCounts[pile];
                  return (
                    <button
                      key={pile}
                      type="button"
                      className={`gt-drawmodal__pile${ui.highlight ? ' is-highlight' : ''}${ui.disabled ? ' is-disabled' : ''}`}
                      disabled={ui.disabled}
                      onClick={() => onPile(pile)}
                      aria-label={`${PILE_LABELS[pile]}，${top ? `${CARD_NAMES[top.type]}（${COLOR_NAMES[top.color]}）` : '空堆'}，共 ${count} 张${ui.tag ? `，${ui.tag}` : ''}`}
                    >
                      <span className="gt-drawmodal__pile-cap">{PILE_SHORT[pile]}</span>
                      {ui.tag && <span className="gt-drawmodal__pile-tag">{ui.tag}</span>}
                      {top ? (
                        <CardView
                          type={top.type}
                          color={top.color}
                          size="hand"
                          compact
                          rule="short"
                          num=""
                          className="gt-drawmodal__pile-card"
                        />
                      ) : (
                        <span className="gt-drawmodal__pile-empty">空</span>
                      )}
                      <span className="gt-drawmodal__pile-meta">
                        {top
                          ? `${CARD_NAMES[top.type]} · ${COLOR_NAMES[top.color]} · ${count}`
                          : '空堆'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="gt-drawmodal__foot">
          {effectiveStep === 1
            ? '先选一张；另一张将在下一步弃到弃牌堆'
            : forcedPile === null
              ? '点亮的弃牌堆 · 点哪个就放到哪堆'
              : `空弃牌堆必须先填 · 只能放到「${PILE_LABELS[forcedPile]}」`}
        </div>
      </div>
    </div>
  );
}
