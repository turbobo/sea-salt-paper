import { CardView } from './CardView';
import { getStarterColor } from '../../core/starter';
import type { PublicPlayer } from '../../core/types';

export function SeatCard({
  player,
  isTurn,
  isNext = false,
  alert = false,
  boatWake = false,
  pairLanding = false,
  jellyfishLocked = false,
  bot = false,
  thinking = false,
  emoji,
  lootable = false,
  lootLabel,
  targeting = false,
  blockedLabel,
  onPickTarget,
  stealVictim = false,
  onOpenTable,
}: {
  player: PublicPlayer;
  isTurn: boolean;
  isNext?: boolean;
  alert?: boolean;
  boatWake?: boolean;
  pairLanding?: boolean;
  jellyfishLocked?: boolean;
  bot?: boolean;
  thinking?: boolean;
  emoji?: string;
  lootable?: boolean;
  lootLabel?: string;
  targeting?: boolean;
  blockedLabel?: string;
  onPickTarget?: () => void;
  stealVictim?: boolean;
  onOpenTable?: () => void;
}) {
  const shown = player.revealedHand !== null;
  const visibleHand = player.revealedHand?.slice(0, 4) ?? [];
  const extra = shown ? Math.max(0, (player.revealedHand?.length ?? 0) - visibleHand.length) : 0;
  const tableGroups = Math.ceil(player.table.length / 2);
  const tablePreview = player.table.slice(0, 4);
  const tableExtra = Math.max(0, player.table.length - tablePreview.length);
  const interactive = Boolean(onPickTarget || onOpenTable);

  return (
    <div
      data-seat={player.seat}
      className={`gt-seat gt-player-panel${isTurn ? ' gt-seat--turn' : ''}${isNext ? ' gt-seat--next' : ''}${alert ? ' gt-seat--alert' : ''}${shown ? ' gt-seat--shown' : ''}${pairLanding ? ' gt-seat--pair-landing' : ''}${player.connected ? '' : ' gt-seat--offline'}${lootable ? ' gt-seat--lootable' : ''}${targeting ? ' gt-seat--targeting' : ''}${stealVictim ? ' gt-seat--victim' : ''}`}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onClick={onPickTarget ?? onOpenTable}
      onKeyDown={(event) => {
        if (!interactive) {
          return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          (onPickTarget ?? onOpenTable)?.();
        }
      }}
      aria-label={
        onPickTarget
          ? `选择向 ${player.name} 偷 1 张（手牌 ${player.handCount} 张）`
          : onOpenTable
            ? `${player.name}${bot ? '，电脑' : ''}，总分 ${player.score}，${player.handCount} 张手牌，桌面 ${player.table.length} 张，查看桌面`
            : undefined
      }
    >
      {lootable && (
        <span className="gt-seat__loot" aria-hidden="true">
          {lootLabel ?? '可偷'}
        </span>
      )}
      {targeting && onPickTarget && (
        <span className="gt-seat__point" aria-hidden="true">
          点这里
        </span>
      )}
      {targeting && !onPickTarget && blockedLabel && (
        <span className="gt-seat__blocked" aria-hidden="true">
          {blockedLabel}
        </span>
      )}
      {stealVictim && (
        <>
          <span className="gt-seat__victim-stamp" aria-hidden="true">
            被偷
          </span>
          <span className="gt-seat__hand-delta" aria-hidden="true">
            手牌 -1
          </span>
        </>
      )}
      {boatWake && <span className="gt-seat__wake" aria-hidden="true" />}
      {pairLanding && (
        <span className="gt-seat__pair-stamp" aria-hidden="true">
          对子 +1
        </span>
      )}
      <div
        className="gt-seat__pin"
        style={{ background: `var(--gc-${getStarterColor(player.seat)})` }}
        aria-hidden="true"
      >
        {player.name.charAt(0)}
      </div>
      {emoji && (
        <span
          className="gt-seat__reaction"
          style={{ borderColor: `var(--gc-${getStarterColor(player.seat)})` }}
          role="status"
          aria-label={`${player.name} 发送了表情 ${emoji}`}
        >
          <span className="gt-seat__reaction-glyph" aria-hidden="true">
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
          {alert && !stealVictim && <span className="gt-stamp gt-stamp--stolen">被偷</span>}
          {jellyfishLocked && <span className="gt-stamp gt-stamp--locked">锁 1 抽</span>}
          {(player.coralShells ?? 0) > 0 && (
            <span className="gt-stamp gt-stamp--coral">珊瑚 ×{player.coralShells}</span>
          )}
          {!player.connected && <span className="gt-stamp gt-stamp--offline">离线</span>}
          {shown && <span className="gt-stamp gt-stamp--shown">已摊牌</span>}
        </div>
        <div className="gt-seat__state">
          <span className="gt-seat__state-short">
            <span>{shown ? '亮牌' : `手${player.handCount}`}</span>
            {tableGroups > 0 && <span aria-hidden="true">·</span>}
            {tableGroups > 0 && onOpenTable && (
              <span className="gt-seat__table-hint" title="查看对手桌面">
                桌面 ›
              </span>
            )}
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
