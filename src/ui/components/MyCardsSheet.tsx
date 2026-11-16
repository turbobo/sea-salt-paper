import { useRef } from 'react';
import { CardView } from './CardView';
import { CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';
import { getCardDetail } from '../card-details';
import { groupHand } from '../hand-order';
import type { CardRef } from '../../core/cards';
import type { ScoreBreakdown } from '../../core/scoring';
import { DECLARE_THRESHOLD } from '../../core/engine';
import { useModalFocus } from '../hooks/useModalFocus';

function chunk<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

function MiniCards({ cards }: { cards: readonly CardRef[] }) {
  const visible = cards.slice(0, 4);
  return (
    <span className="my-cards__minis">
      {visible.map((card) => (
        <CardView
          key={card.cardId}
          type={card.type}
          color={card.color}
          size="mini"
          compact
          num=""
        />
      ))}
      {cards.length > visible.length && (
        <span className="my-cards__more">+{cards.length - visible.length}</span>
      )}
    </span>
  );
}

export function MyCardsSheet({
  hand,
  table,
  deckCount,
  breakdown,
  totalScore,
  targetScore,
  onPreview,
  onClose,
}: {
  hand: readonly CardRef[];
  table: readonly CardRef[];
  deckCount: number;
  breakdown: ScoreBreakdown;
  totalScore: number;
  targetScore: number;
  onPreview: (cardId: string) => void;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const allCards = [...hand, ...table];
  useModalFocus(
    panelRef,
    () => {
      if (!document.querySelector('.gt-preview')) {
        onClose();
      }
    },
    '.my-cards__close',
  );

  const handGroups = groupHand(hand);
  const tablePairs = chunk(table, 2);

  return (
    <div
      className="table-sheet my-cards"
      role="dialog"
      aria-modal="true"
      aria-label="我的牌"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div ref={panelRef} className="table-sheet__panel my-cards__panel">
        <button
          type="button"
          className="my-cards__close"
          aria-label="关闭我的牌"
          onClick={onClose}
        >
          ✕
        </button>
        <div className="my-cards__head">
          <h3>我的牌</h3>
          <span>
            手牌 {hand.length} 张 · 桌面 {table.length} 张
          </span>
        </div>
        <div className="my-cards__score">
          <div className="my-cards__score-top">
            <div>
              <span>本轮卡牌分</span>
              <b>{breakdown.cardPoints}</b>
            </div>
            <div>
              <span>总分</span>
              <b>
                {totalScore}
                <small>/{targetScore}</small>
              </b>
            </div>
          </div>
          <div className="my-cards__score-grid">
            <span>
              对子 <b>+{breakdown.pairs}</b>
            </span>
            <span>
              收集 <b>+{breakdown.collection}</b>
            </span>
            <span>
              倍率 <b>+{breakdown.multipliers}</b>
            </span>
            <span>
              美人鱼 <b>+{breakdown.mermaids}</b>
            </span>
          </div>
          {breakdown.mermaidColors.length > 0 && (
            <p className="my-cards__score-mermaid">
              美人鱼计入：
              {breakdown.mermaidColors
                .map((color) => `${COLOR_NAMES[color]} ${breakdown.colorCounts[color]} 张`)
                .join(' + ')}
              {' = '}
              <b>{breakdown.mermaids} 分</b>
            </p>
          )}
          <div className="my-cards__score-color">
            颜色奖励 +{breakdown.colorBonus} · 仅 LAST CHANCE
          </div>
          <div className="my-cards__score-note">
            {breakdown.cardPoints >= DECLARE_THRESHOLD
              ? `已达到 ${DECLARE_THRESHOLD} 分宣言门槛（只算卡牌分）。`
              : `再得 ${DECLARE_THRESHOLD - breakdown.cardPoints} 分达到 ${DECLARE_THRESHOLD} 分宣言门槛（只算卡牌分）。`}
          </div>
          <div className="my-cards__score-note is-muted">
            系统按规则自动计分；手牌和桌面一起计算。
          </div>
        </div>
        <div className="my-cards__guide">
          <b>手牌和桌面都计分</b>
          <span>
            手牌只有你能看；打出的对子会公开并放到桌面。收集卡、倍率卡、美人鱼留在手里也能计分。
          </span>
        </div>
        <div className="my-cards__deck">
          <b>牌库 {deckCount} 张 · 内容不可查看</b>
          <span>牌库背面朝下；抽牌时从顶取 2 张选 1，弃牌堆只公开顶牌。</span>
        </div>

        <section className="my-cards__section">
          <h4>手牌 · {hand.length} 张</h4>
          {handGroups.length === 0 && <p className="my-cards__empty">暂无手牌</p>}
          {handGroups.map((group) => {
            const first = group[0];
            if (!first) {
              return null;
            }
            const detail = getCardDetail(first, allCards);
            return (
              <button
                key={`${first.type}-${first.cardId}`}
                type="button"
                className="my-cards__row"
                onClick={() => onPreview(first.cardId)}
              >
                <MiniCards cards={group} />
                <span className="my-cards__meta">
                  <b>
                    {CARD_NAMES[first.type]} ×{group.length}
                  </b>
                  <small>{detail.short}</small>
                </span>
                <span className="my-cards__arrow">›</span>
              </button>
            );
          })}
        </section>

        <section className="my-cards__section">
          <h4>桌面 · {table.length} 张</h4>
          {tablePairs.length === 0 && (
            <p className="my-cards__empty">桌面还没有牌；打出的对子会放这里，仍然计分。</p>
          )}
          {tablePairs.map((pair) => {
            const first = pair[0];
            if (!first) {
              return null;
            }
            const label =
              pair.length === 2 && pair[1]
                ? first.type === pair[1].type
                  ? `${CARD_NAMES[first.type]} ×2`
                  : `${CARD_NAMES[first.type]} + ${CARD_NAMES[pair[1].type]}`
                : CARD_NAMES[first.type];
            const detail = getCardDetail(first, allCards);
            return (
              <button
                key={`table-${first.cardId}`}
                type="button"
                className="my-cards__row"
                onClick={() => onPreview(first.cardId)}
              >
                <MiniCards cards={pair} />
                <span className="my-cards__meta">
                  <b>{label}</b>
                  <small>{detail.short}</small>
                </span>
                <span className="my-cards__arrow">›</span>
              </button>
            );
          })}
        </section>

        <p className="my-cards__foot">点任意一行看 220px 大卡 · 长按手牌也能直接预览</p>
      </div>
    </div>
  );
}