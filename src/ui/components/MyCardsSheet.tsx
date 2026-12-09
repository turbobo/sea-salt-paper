import { useRef } from 'react';
import { CardView } from './CardView';
import { CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';
import { getCardDetail } from '../card-details';
import { groupHand } from '../hand-order';
import type { CardRef } from '../../core/cards';
import type { PrivateStealEvent, PublicPlayer } from '../../core/types';
import type { CardScoreSource, ScoreBreakdown } from '../../core/scoring';
import { DECLARE_THRESHOLD } from '../../core/engine';
import { useModalFocus } from '../hooks/useModalFocus';

function chunk<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    result.push(items.slice(index, index + size));
  }
  return result;
}

function MiniCards({
  cards,
  scoreSources,
}: {
  cards: readonly CardRef[];
  scoreSources?: ReadonlyMap<string, CardScoreSource>;
}) {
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
          scoreSource={scoreSources?.get(card.cardId)}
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
  seat,
  players,
  privateEvents,
  scoreSources,
  onPreview,
  onClose,
}: {
  hand: readonly CardRef[];
  table: readonly CardRef[];
  deckCount: number;
  breakdown: ScoreBreakdown;
  totalScore: number;
  targetScore: number;
  seat: number;
  players: readonly PublicPlayer[];
  privateEvents: readonly PrivateStealEvent[];
  scoreSources?: ReadonlyMap<string, CardScoreSource>;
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
          <div className="my-cards__score-meta">
            <span>颜色奖励 +{breakdown.colorBonus} · 仅 LAST CHANCE</span>
            <span>
              {breakdown.cardPoints >= DECLARE_THRESHOLD
                ? `已达到 ${DECLARE_THRESHOLD} 分宣言门槛（只算卡牌分）。`
                : `再得 ${DECLARE_THRESHOLD - breakdown.cardPoints} 分达到 ${DECLARE_THRESHOLD} 分宣言门槛（只算卡牌分）。`}
            </span>
          </div>
        </div>
        <p className="my-cards__hint">
          手牌只有你能看；桌面牌公开且仍计分。收集、倍率、美人鱼留在手里也计分。
        </p>
        <div className="my-cards__deck">
          <b>牌库 {deckCount} 张 · 内容不可查看</b>
          <span>牌库背面朝下；抽牌时从顶取 2 张选 1，弃牌堆只公开顶牌。</span>
        </div>

        {privateEvents.length > 0 && (
          <section className="my-cards__section my-cards__private">
            <h4>私密记录 · 与你有关</h4>
            {[...privateEvents].slice().reverse().map((event) => {
              const actor = players[event.actorSeat]?.name ?? '对手';
              const victim = players[event.victimSeat]?.name ?? '对手';
              const asActor = event.actorSeat === seat;
              return (
                <div className="my-cards__private-row" key={`steal-${event.round}-${event.id}`}>
                  <span className="my-cards__private-card" aria-hidden="true">
                    <CardView
                      type={event.card.type}
                      color={event.card.color}
                      size="mini"
                      compact
                      num=""
                    />
                  </span>
                  <span className="my-cards__meta">
                    <b>
                      {asActor
                        ? `你从 ${victim} 手中偷到`
                        : `${actor} 偷走了你的`}
                    </b>
                    <small>
                      {CARD_NAMES[event.card.type]}（{COLOR_NAMES[event.card.color]}） · 第 {event.round} 轮
                    </small>
                  </span>
                  <span className="my-cards__private-tag">私密</span>
                </div>
              );
            })}
            <p className="my-cards__private-note">
              只有你可见；公开日志仍只记「偷 1 张」。
            </p>
          </section>
        )}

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
                <MiniCards cards={group} scoreSources={scoreSources} />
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
            <p className="my-cards__empty">暂无桌面牌。打出的对子会放这里，仍然计分。</p>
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
                <MiniCards cards={pair} scoreSources={scoreSources} />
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