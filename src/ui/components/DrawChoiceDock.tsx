import { useRef } from 'react';
import type { CardRef } from '../../core/cards';
import { getDrawChoiceHint } from '../draw-choice-hints';
import { CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';
import { CardView } from './CardView';

const LONG_PRESS_MS = 380;
const MOVE_TOLERANCE_PX = 10;

interface DrawChoiceDockProps {
  choices: CardRef[];
  keepId: string;
  hand: CardRef[];
  ownCards: CardRef[];
  onSelect: (cardId: string) => void;
  onPreview: (cardId: string | null) => void;
}

export function DrawChoiceDock({
  choices,
  keepId,
  hand,
  ownCards,
  onSelect,
  onPreview,
}: DrawChoiceDockProps) {
  const keepCard = choices.find((c) => c.cardId === keepId) ?? choices[0] ?? null;
  const timerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const startRef = useRef<{ x: number; y: number } | null>(null);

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

  return (
    <div className="gt-dock" role="region" aria-label="抽牌选择">
      <div className="gt-dock__head">保留哪一张？</div>
      <div className="gt-dock__cands">
        {choices.map((card) => {
          const selected = card.cardId === (keepCard?.cardId ?? '');
          const hint = getDrawChoiceHint(card, hand, ownCards);
          return (
            <button
              key={card.cardId}
              type="button"
              className={`gt-dock__cand${selected ? ' is-keep' : ' is-discard'}`}
              aria-pressed={selected}
              aria-label={`${CARD_NAMES[card.type]} · ${COLOR_NAMES[card.color]} · ${
                selected ? '保留' : '将弃掉'
              } · 长按查看牌面`}
              onPointerDown={(e) => startPress(e, card.cardId)}
              onPointerMove={movePress}
              onPointerUp={endPress}
              onPointerCancel={endPress}
              onPointerLeave={endPress}
              onClick={() => clickCard(card.cardId)}
            >
              <span className="gt-dock__stamp">{selected ? '保留' : '将弃掉'}</span>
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
        })}
      </div>
      <div className="gt-dock__divider">
        把「{discardName(choices, keepCard)}」弃到带「弃这里」的弃牌堆
      </div>
    </div>
  );
}

function discardName(choices: CardRef[], keepCard: CardRef | null): string {
  const discard = choices.find((c) => c.cardId !== keepCard?.cardId);
  if (!discard) {
    return '另一张';
  }
  return CARD_NAMES[discard.type];
}
