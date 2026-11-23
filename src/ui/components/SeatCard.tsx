import { CardView } from './CardView';
import { getStarterColor } from '../../core/starter';
import { useLayoutEffect, useRef, useState } from 'react';
import type { PublicPlayer } from '../../core/types';
import { shouldFlipEmojiBubble } from '../emoji-bubble';

export function SeatCard({
  player,
  isTurn,
  isNext = false,
  alert = false,
  boatWake = false,
  bot = false,
  thinking = false,
  emoji,
  onOpenTable,
}: {
  player: PublicPlayer;
  isTurn: boolean;
  isNext?: boolean;
  alert?: boolean;
  boatWake?: boolean;
  bot?: boolean;
  thinking?: boolean;
  emoji?: string;
  onOpenTable?: () => void;
}) {
  const shown = player.revealedHand !== null;
  const visibleHand = player.revealedHand?.slice(0, 4) ?? [];
  const extra = shown ? Math.max(0, (player.revealedHand?.length ?? 0) - visibleHand.length) : 0;
  const tableGroups = Math.ceil(player.table.length / 2);
  const bubbleRef = useRef<HTMLSpanElement>(null);
  const [bubbleFlip, setBubbleFlip] = useState(false);

  useLayoutEffect(() => {
    if (!emoji) {
      setBubbleFlip(false);
      return;
    }
    const el = bubbleRef.current;
    const anchorEl = el?.offsetParent as HTMLElement | null;
    if (!el || !anchorEl) {
      return;
    }
    const seatLeft = anchorEl.getBoundingClientRect().left;
    setBubbleFlip(shouldFlipEmojiBubble(seatLeft, el.offsetWidth, window.innerWidth));
  }, [emoji]);

  const tablePreview = player.table.slice(0, 4);
  const tableExtra = Math.max(0, player.table.length - tablePreview.length);

  return (
    <div
      data-seat={player.seat}
      className={`gt-seat${isTurn ? ' gt-seat--turn' : ''}${isNext ? ' gt-seat--next' : ''}${alert ? ' gt-seat--alert' : ''}${shown ? ' gt-seat--shown' : ''}${player.connected ? '' : ' gt-seat--offline'}`}
      role={onOpenTable ? 'button' : undefined}
      tabIndex={onOpenTable ? 0 : undefined}
      onClick={onOpenTable}
      onKeyDown={(event) => {
        if (!onOpenTable) {
          return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpenTable();
        }
      }}
      aria-label={
        onOpenTable
          ? `${player.name}${bot ? '，电脑' : ''}，总分 ${player.score}，${player.handCount} 张手牌，桌面 ${player.table.length} 张，查看桌面`
          : undefined
      }
    >
      {boatWake && <span className="gt-seat__wake" aria-hidden="true" />}
      <div
        className="gt-seat__pin"
        style={{ background: `var(--gc-${getStarterColor(player.seat)})` }}
        aria-hidden="true"
      >
        {player.name.charAt(0)}
      </div>
      {emoji && (
        <span
          ref={bubbleRef}
          className={`gt-seat__emoji-bubble${bubbleFlip ? ' is-flipped' : ''}`}
          role="status"
          aria-label={`${player.name} 发送了表情`}
        >
          <i
            className="gt-seat__emoji-pin"
            style={{ background: `var(--gc-${getStarterColor(player.seat)})` }}
            aria-hidden="true"
          >
            {player.name.charAt(0)}
          </i>
          <span className="gt-seat__emoji-name" aria-hidden="true">
            {player.name}
          </span>
          <span className="gt-seat__emoji-glyph" aria-hidden="true">
            {emoji}
          </span>
        </span>
      )}
      <div className="gt-seat__info">
        <div className="gt-seat__name">
          <span className="gt-seat__name-text" title={player.name}>
            {player.name}
          </span>
          {bot && <span className="gt-stamp gt-stamp--bot">电脑</span>}
          {isTurn && (
            <span className="gt-stamp gt-stamp--turn">
              {bot && thinking ? '思考中' : '行动中'}
            </span>
          )}
          {isNext && <span className="gt-stamp gt-stamp--next">下一个</span>}
          {alert && <span className="gt-stamp gt-stamp--stolen">被偷</span>}
          {!player.connected && <span className="gt-stamp gt-stamp--offline">离线</span>}
          {shown && <span className="gt-stamp gt-stamp--shown">已摊牌</span>}
        </div>
        <div className="gt-seat__state">
          <span className="gt-seat__state-long">
            {shown ? '已亮牌' : `${player.handCount} 张手牌`}
            {player.table.length > 0 ? ` · 桌面 ${tableGroups} 组 ›` : ''}
          </span>
          <span className="gt-seat__state-short">
            {shown ? '亮牌' : `${player.handCount}张`}
            {tableGroups > 0 ? ' ›' : ''}
          </span>
        </div>
        <div
          className={`gt-seat__table${tablePreview.length === 0 ? ' is-empty' : ''}`}
          aria-hidden="true"
        >
          {tablePreview.map((card) => (
            <CardView
              key={card.cardId}
              type={card.type}
              color={card.color}
              size="mini"
              compact
              rule="tag"
              num=""
            />
          ))}
          {tableExtra > 0 && (
            <span
              className="gt-seat__table-more"
              title={`桌面另有 ${tableExtra} 张未展开`}
            >
              +{tableExtra} 张
            </span>
          )}
        </div>
      </div>
      {shown ? (
        <div className="gt-seat__shown">
          {visibleHand.map((card) => (
            <CardView
              key={card.cardId}
              type={card.type}
              color={card.color}
              size="mini"
              compact
              num=""
            />
          ))}
          {extra > 0 && (
            <span className="gt-seat__more" title={`另有 ${extra} 张亮牌未展开`}>
              +{extra} 张
            </span>
          )}
        </div>
      ) : (
        <div className="gt-seat__stack">
          {Array.from({ length: Math.min(player.handCount, 3) }, (_, index) => (
            <CardView key={index} type="crab" color="deepBlue" size="mini" compact back />
          ))}
          {player.handCount > 3 && (
            <span
              className="gt-seat__more"
              title={`另有 ${player.handCount - 3} 张手牌未展开`}
            >
              +{player.handCount - 3} 张
            </span>
          )}
        </div>
      )}
      <div className="gt-seat__score">
        <span className="gt-seat__score-label">总分</span>
        <span className="gt-seat__score-value">
          {player.score}
          <small>分</small>
        </span>
      </div>
    </div>
  );
}
