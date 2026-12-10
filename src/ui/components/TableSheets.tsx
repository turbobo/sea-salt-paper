import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CardView } from './CardView';
import type { CardRef, StealMode } from '../../core/cards';
import type {
  PepperEventId,
  PepperState,
  PublicPlayer,
  RoundResult,
} from '../../core/types';
import { PEPPER_EVENTS } from '../../core/pepper';
import { CARD_BADGES, CARD_NAMES, COLOR_NAMES } from '../i18n/strings.zh';
import { getStarterColor } from '../../core/starter';
import { getDrawChoiceHint } from '../draw-choice-hints';
import { useModalFocus } from '../hooks/useModalFocus';
import { sortHand } from '../hand-order';
import { AnimatedScore } from './AnimatedScore';
import { DetailHeading } from './DetailPanel';

export function Sheet({
  children,
  wide = false,
  onEscape,
  initialFocus,
  footer,
  exiting = false,
  className,
  panelClassName,
  onBackdrop,
  ariaLabel,
}: {
  children: ReactNode;
  wide?: boolean;
  onEscape?: () => void;
  initialFocus?: string;
  footer?: ReactNode;
  exiting?: boolean;
  className?: string;
  panelClassName?: string;
  onBackdrop?: () => void;
  ariaLabel?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useModalFocus(panelRef, onEscape, initialFocus);
  return (
    <div
      className={`table-sheet${className ? ` ${className}` : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onBackdrop?.();
        }
      }}
    >
      <div
        ref={panelRef}
        className={`table-sheet__panel${wide ? ' table-sheet__panel--wide' : ''}${footer ? ' table-sheet__panel--with-footer' : ''}${exiting ? ' table-sheet__panel--closing' : ''}${panelClassName ? ` ${panelClassName}` : ''}`}
      >
        {footer ? <div className="table-sheet__scroll">{children}</div> : children}
        {footer ? <div className="table-sheet__footer">{footer}</div> : null}
      </div>
    </div>
  );
}

export function DrawChoiceSheet({
  choices,
  pilesEmpty,
  hand,
  ownCards,
  discardTops,
  onChoose,
}: {
  choices: CardRef[];
  pilesEmpty: [boolean, boolean];
  hand: readonly CardRef[];
  ownCards: readonly CardRef[];
  discardTops: readonly [CardRef | null, CardRef | null];
  onChoose: (cardId: string, pile: 0 | 1) => void;
}) {
  const [keepId, setKeepId] = useState(choices[0]?.cardId ?? '');
  const [peeking, setPeeking] = useState(false);
  const peekReturnRef = useRef<HTMLButtonElement>(null);
  const keepCard = choices.find((card) => card.cardId === keepId) ?? choices[0] ?? null;
  const discardCard = choices.find((card) => card.cardId !== keepCard?.cardId) ?? null;
  const emptyIndex =
    pilesEmpty[0] && !pilesEmpty[1] ? 0 : pilesEmpty[1] && !pilesEmpty[0] ? 1 : null;
  const sortedHand = sortHand(hand);
  const visibleHand = sortedHand.slice(0, 6);

  useEffect(() => {
    if (!peeking) {
      return;
    }
    peekReturnRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('.gt-preview, .my-cards')) {
        event.preventDefault();
        setPeeking(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [peeking]);

  if (choices.length === 0) {
    return null;
  }

  if (peeking) {
    return (
      <div className="draw-peek" role="region" aria-label="查看牌桌">
        <div className="draw-peek__picks">
          {[keepCard, discardCard].map((card, index) =>
            card ? (
              <span className="draw-peek__pick" key={card.cardId}>
                <span className={`draw-peek__tag${index === 0 ? ' is-keep' : ' is-discard'}`}>
                  {index === 0 ? '留' : '弃'}
                </span>
                <CardView type={card.type} color={card.color} size="mini" compact num="" />
              </span>
            ) : null,
          )}
        </div>
        <div className="draw-peek__copy">
          <b>查看牌桌中</b>
          <span>
            {keepCard ? `保留 ${CARD_NAMES[keepCard.type]}` : ''}
            {discardCard ? ` · 弃 ${CARD_NAMES[discardCard.type]}` : ''}
            <br />
            牌桌只读，选择已保留
          </span>
        </div>
        <button
          ref={peekReturnRef}
          type="button"
          className="draw-peek__return"
          onClick={() => setPeeking(false)}
        >
          继续选牌
        </button>
      </div>
    );
  }

  return (
    <Sheet initialFocus=".sheet-card--pick.is-keep">
      <div className="sheet-steprow">
        <span className="sheet-step">第 1 步</span>
        <span>选一张保留</span>
        <span className="sheet-step sheet-step--next">第 2 步</span>
        <span>另一张弃到牌堆</span>
      </div>
      <h3>保留哪一张？</h3>
      <p className="sheet-hint">点按另一张可改选；带「保留」章的一张留下，另一张弃掉。</p>
      <div className="sheet-overview">
        <div className="sheet-overview__row">
          <span className="sheet-overview__label">我的手牌 · {hand.length} 张</span>
          <span className="sheet-overview__minis">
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
            {hand.length > visibleHand.length && (
              <span className="sheet-overview__more">+{hand.length - visibleHand.length}</span>
            )}
          </span>
          <button
            type="button"
            className="sheet-overview__peek"
            aria-expanded={peeking}
            onClick={() => setPeeking(true)}
          >
            查看牌桌 ›
          </button>
        </div>
        <div className="sheet-overview__row">
          <span className="sheet-overview__label">弃牌堆顶</span>
          <span className="sheet-overview__piles">
            {[0, 1].map((pile) => {
              const top = discardTops[pile];
              return (
                <span className="sheet-overview__pile" key={pile}>
                  <span>{['壹', '贰'][pile]}</span>
                  {top ? (
                    <>
                      <CardView
                        type={top.type}
                        color={top.color}
                        size="mini"
                        compact
                        num=""
                      />
                      <b>{CARD_NAMES[top.type]}</b>
                    </>
                  ) : (
                    <b>空</b>
                  )}
                </span>
              );
            })}
          </span>
        </div>
      </div>
      <div className="sheet-cards sheet-cards--pick">
        {choices.map((card) => {
          const selected = card.cardId === keepCard?.cardId;
          const hint = getDrawChoiceHint(card, hand, ownCards);
          return (
            <button
              key={card.cardId}
              type="button"
              className={`sheet-card sheet-card--pick${selected ? ' is-keep' : ' is-discard'}`}
              aria-pressed={selected}
              onClick={() => setKeepId(card.cardId)}
            >
              <span className={`sheet-card__stamp${selected ? '' : ' sheet-card__stamp--discard'}`}>
                {selected ? '保留' : '将弃掉'}
              </span>
              <CardView
                type={card.type}
                color={card.color}
                size="hand"
                compact
                num=""
                className="sheet-card__card"
              />
              <span className="sheet-card__meta">
                <b>{CARD_NAMES[card.type]}</b>
                <small>
                  {COLOR_NAMES[card.color]} · {CARD_BADGES[card.type]}
                </small>
              </span>
              <span className="sheet-card__tags">
                {hint.winNow && (
                  <span className="sheet-tag is-win">第 {hint.mermaidWinAt} 张 · 立即获胜</span>
                )}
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
      <div className="sheet-divider">
        <span>
          把{discardCard ? `「${CARD_NAMES[discardCard.type]}」` : '另一张'}弃到
        </span>
      </div>
      <div className="sheet-discard">
        {[0, 1].map((pile) => {
          const forced = emptyIndex === pile;
          const disabled = emptyIndex !== null && emptyIndex !== pile;
          return (
            <button
              key={pile}
              type="button"
              className={`sheet-discard__btn${forced ? ' is-empty' : ''}`}
              disabled={disabled || !keepCard}
              onClick={() => {
                if (keepCard) {
                  onChoose(keepCard.cardId, pile as 0 | 1);
                }
              }}
            >
              <span className="sheet-discard__label">弃牌堆 · {['壹', '贰'][pile]}</span>
              <span className="sheet-discard__note">
                {forced
                  ? '空堆 · 必须弃这里'
                  : disabled
                    ? '有弃牌堆为空，本轮不可选'
                    : discardTops[pile]
                      ? `顶牌：${CARD_NAMES[discardTops[pile].type]} · ${COLOR_NAMES[discardTops[pile].color]}`
                      : '点此弃入'}
              </span>
            </button>
          );
        })}
      </div>
      {emptyIndex !== null && (
        <p className="sheet-hint sheet-hint--muted">
          有一个弃牌堆为空，规则要求必须把另一张弃到空堆。
        </p>
      )}
    </Sheet>
  );
}

export function CrabSheet({
  options,
  pilesEmpty,
  crab,
  onOpen,
  onPick,
}: {
  options: CardRef[] | null;
  pilesEmpty: [boolean, boolean];
  crab?: { bothPiles?: boolean; pickedFirst?: boolean; firstPile?: 0 | 1 } | null;
  onOpen: (pile: 0 | 1) => void;
  onPick: (cardId: string) => void;
}) {
  const hermit = Boolean(crab?.bothPiles);
  const secondPick = hermit && Boolean(crab?.pickedFirst);
  if (options === null) {
    if (pilesEmpty[0] && pilesEmpty[1]) {
      return (
        <Sheet>
          <h3>螃蟹对子 · 无牌可取</h3>
          <p className="sheet-hint">两个弃牌堆都是空的，本次对子效果跳过。</p>
          <div className="sheet-actions">
            <button type="button" className="paper-btn" onClick={() => onOpen(0)}>
              继续行动
            </button>
          </div>
        </Sheet>
      );
    }
    return (
      <Sheet>
        <h3>
          {secondPick
            ? '寄居蟹 · 再从另一堆取 1 张'
            : hermit
              ? '寄居蟹 · 两个弃牌堆各取 1 张'
              : '螃蟹对子 · 选一个弃牌堆翻看'}
        </h3>
        <p className="sheet-hint">
          {hermit
            ? secondPick
              ? '第一张已入手；现在只能翻另一个弃牌堆。'
              : '先从一堆挑 1 张，再从另一堆挑 1 张；不展示给对手。'
            : '挑 1 张加入手牌，不展示给对手。'}
        </p>
        <div className="sheet-actions">
          {[0, 1].map((pile) => (
            <button
              key={pile}
              type="button"
              className="paper-btn"
              disabled={
                pilesEmpty[pile] ||
                (secondPick && crab?.firstPile === pile)
              }
              onClick={() => onOpen(pile as 0 | 1)}
            >
              弃牌堆{['①', '②'][pile]}
            </button>
          ))}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet>
      <h3>{hermit ? `寄居蟹 · 挑第 ${secondPick ? 2 : 1} 张加入手牌` : '挑一张加入手牌'}</h3>
      <div className="sheet-cards sheet-cards--wrap sheet-cards--crab">
        {options.map((card, index) => (
          <button
            key={card.cardId}
            type="button"
            className="sheet-card sheet-card--crab"
            style={{ animationDelay: `${index * 55}ms` }}
            aria-label={`${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}），加入手牌`}
            onClick={() => onPick(card.cardId)}
          >
            <CardView type={card.type} color={card.color} size="hand" compact rule="short" num="" />
            <span className="sheet-card__meta">
              <b>{CARD_NAMES[card.type]}</b>
              <small>{COLOR_NAMES[card.color]}</small>
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function LobsterSheet({
  options,
  onPick,
}: {
  options: readonly CardRef[];
  onPick: (cardId: string) => void;
}) {
  return (
    <Sheet>
      <h3>龙虾对子 · 牌库顶 5 选 1</h3>
      <p className="sheet-hint">选 1 张加入手牌，其余放回牌库。</p>
      <div className="sheet-cards sheet-cards--wrap sheet-cards--crab">
        {options.map((card, index) => (
          <button
            key={card.cardId}
            type="button"
            className="sheet-card sheet-card--crab"
            style={{ animationDelay: `${Math.min(index * 45, 180)}ms` }}
            aria-label={`${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}），加入手牌`}
            onClick={() => onPick(card.cardId)}
          >
            <CardView type={card.type} color={card.color} size="hand" compact rule="short" num="" />
            <span className="sheet-card__meta">
              <b>{CARD_NAMES[card.type]}</b>
              <small>{COLOR_NAMES[card.color]}</small>
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function RodeoSwapSheet({
  targetName,
  targetHand,
  hand,
  onSwap,
}: {
  targetName: string;
  targetHand: readonly CardRef[];
  hand: readonly CardRef[];
  onSwap: (cardId: string, targetCardId: string) => void;
}) {
  const [ownId, setOwnId] = useState('');
  const [targetId, setTargetId] = useState('');
  const ownCard = hand.find((card) => card.cardId === ownId) ?? null;
  const targetCard = targetHand.find((card) => card.cardId === targetId) ?? null;
  return (
    <Sheet wide>
      <h3>水上竞技 · 交换手牌</h3>
      <p className="sheet-hint">
        已查看「{targetName}」的手牌。选自己 1 张，再选对方 1 张，交换后双方各得对方那张。
      </p>
      <div className="sheet-divider">
        <span>你的手牌 · 选 1 张交给对方</span>
      </div>
      <div className="sheet-cards sheet-cards--wrap sheet-cards--crab">
        {hand.map((card) => (
          <button
            key={card.cardId}
            type="button"
            className={`sheet-card sheet-card--pick${card.cardId === ownId ? ' is-keep' : ''}`}
            aria-pressed={card.cardId === ownId}
            onClick={() => setOwnId(card.cardId)}
          >
            <CardView type={card.type} color={card.color} size="hand" compact rule="short" num="" />
            <span className="sheet-card__meta">
              <b>{CARD_NAMES[card.type]}</b>
              <small>{COLOR_NAMES[card.color]}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="sheet-divider">
        <span>「{targetName}」的手牌 · 选 1 张拿走</span>
      </div>
      <div className="sheet-cards sheet-cards--wrap sheet-cards--crab">
        {targetHand.map((card) => (
          <button
            key={card.cardId}
            type="button"
            className={`sheet-card sheet-card--pick${card.cardId === targetId ? ' is-keep' : ''}`}
            aria-pressed={card.cardId === targetId}
            onClick={() => setTargetId(card.cardId)}
          >
            <CardView type={card.type} color={card.color} size="hand" compact rule="short" num="" />
            <span className="sheet-card__meta">
              <b>{CARD_NAMES[card.type]}</b>
              <small>{COLOR_NAMES[card.color]}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="sheet-actions">
        <button
          type="button"
          className="paper-btn"
          disabled={!ownCard || !targetCard}
          onClick={() => {
            if (ownCard && targetCard) {
              onSwap(ownCard.cardId, targetCard.cardId);
            }
          }}
        >
          {ownCard && targetCard
            ? `用${CARD_NAMES[ownCard.type]}换${CARD_NAMES[targetCard.type]}`
            : '各选 1 张后交换'}
        </button>
      </div>
    </Sheet>
  );
}

export function RodeoStealSheet({
  targetName,
  groups,
  onSteal,
}: {
  targetName: string;
  groups: readonly CardRef[][];
  onSteal: (groupIndex: number) => void;
}) {
  return (
    <Sheet wide>
      <h3>水上竞技 · 夺取对子</h3>
      <p className="sheet-hint">
        选「{targetName}」桌面上一组两张对子，直接放到你的桌面；不触发这对牌的效果。
      </p>
      {groups.length === 0 ? (
        <p className="sheet-hint sheet-hint--muted">对方桌面没有可夺取的两张组。</p>
      ) : (
        <div className="public-table">
          {groups.map((group, index) => (
            <button
              key={group.map((card) => card.cardId).join('|')}
              type="button"
              className="public-table__pair"
              onClick={() => onSteal(index)}
            >
              {group.map((card) => (
                <span className="public-table__card" key={card.cardId}>
                  <CardView type={card.type} color={card.color} size="hand" compact rule="short" num="" />
                  <span>
                    {CARD_NAMES[card.type]} · {COLOR_NAMES[card.color]}
                  </span>
                </span>
              ))}
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

export function AngelfishSheet({
  tops,
  onPick,
}: {
  tops: readonly [CardRef | null, CardRef | null];
  onPick: (pile: 0 | 1) => void;
}) {
  return (
    <Sheet>
      <h3>神仙鱼 · 两堆顶同色</h3>
      <p className="sheet-hint">回合结束时两堆顶牌同色，必须拿走其中一张加入手牌。</p>
      <div className="sheet-actions">
        {[0, 1].map((pile) => {
          const card = tops[pile];
          return (
            <button
              key={pile}
              type="button"
              className="paper-btn paper-btn--ghost"
              disabled={!card}
              onClick={() => onPick(pile as 0 | 1)}
            >
              弃牌堆{['壹', '贰'][pile]}
              {card ? ` · ${CARD_NAMES[card.type]}（${COLOR_NAMES[card.color]}）` : ' · 空'}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

export function CoralShellSheet({
  shells,
  onPlace,
  onCancel,
}: {
  shells: readonly CardRef[];
  onPlace: (cardId: string) => void;
  onCancel: () => void;
}) {
  return (
    <Sheet onEscape={onCancel}>
      <h3>珊瑚礁 · 放置护盾</h3>
      <p className="sheet-hint">
        选一张贝壳面朝下放在面前：它不计分，但让你免疫鲨鱼/水母/水上竞技的攻击。
      </p>
      <div className="sheet-cards sheet-cards--wrap sheet-cards--crab">
        {shells.map((card) => (
          <button
            key={card.cardId}
            type="button"
            className="sheet-card sheet-card--crab"
            onClick={() => onPlace(card.cardId)}
          >
            <CardView type={card.type} color={card.color} size="hand" compact rule="short" num="" />
            <span className="sheet-card__meta">
              <b>{CARD_NAMES[card.type]}</b>
              <small>{COLOR_NAMES[card.color]}</small>
            </span>
          </button>
        ))}
      </div>
      <button type="button" className="paper-btn paper-btn--ghost" onClick={onCancel}>
        取消
      </button>
    </Sheet>
  );
}

export interface SharkTargetRow {
  player: PublicPlayer;
  reason?: string;
}

export function SharkTargetSheet({
  rows,
  mode = 'steal',
  stealMode = 'random',
  onPick,
  onCancel,
}: {
  rows: readonly SharkTargetRow[];
  mode?: 'steal' | 'swap' | 'pair';
  stealMode?: StealMode;
  onPick: (seat: number) => void;
  onCancel: () => void;
}) {
  const copy =
    mode === 'swap'
      ? {
          title: '选择交换对象',
          hint: '双方各选 1 张交换；有珊瑚护盾、空手牌或已摊牌的对手不能选。',
        }
      : mode === 'pair'
        ? {
            title: '选择夺取对象',
            hint: '把对方桌面上一组两张对子拿到自己桌面，不触发效果；有珊瑚护盾或没有对子的对手不能选。',
          }
        : {
            title: '选择偷牌对象',
            hint:
              stealMode === 'veil'
                ? '选一名对手后进入偷牌仪式：对方先整理并封牌，你只看牌背，再悬起并确认。空手牌、珊瑚护盾、已摊牌的对手不能选。'
                : stealMode === 'open'
                  ? '选一名对手后进入偷牌仪式：双方可见牌面，再悬起并确认。空手牌、珊瑚护盾、已摊牌的对手不能选。'
                  : '随机偷 1 张；牌面只有双方知道。空手牌、珊瑚护盾、已摊牌的对手不能选。',
          };
  return (
    <Sheet onEscape={onCancel}>
      <h3>{copy.title}</h3>
      <p className="sheet-hint">{copy.hint}</p>
      <div className="sheet-options">
        {rows.map(({ player, reason }) => (
          <button
            key={player.seat}
            type="button"
            className={`sheet-option sheet-option--target${reason ? ' is-disabled' : ''}${reason ? '' : ' is-pickable'}`}
            onClick={() => {
              if (!reason) {
                onPick(player.seat);
              }
            }}
            aria-disabled={reason ? true : undefined}
            aria-label={
              reason
                ? `${player.name}，不可选：${reason}`
                : `向 ${player.name} 偷 1 张（手牌 ${player.handCount} 张）`
            }
          >
            <span
              className="sheet-option__pin"
              style={{ background: `var(--gc-${getStarterColor(player.seat)})` }}
              aria-hidden="true"
            >
              {player.name.charAt(0)}
            </span>
            <span className="sheet-option__body">
              <b>{player.name}</b>
              <span className="sheet-option__meta">
                <span className="sheet-option__backs" aria-hidden="true">
                  {Array.from({ length: Math.min(player.handCount, 3) }, (_, index) => (
                    <i key={index} />
                  ))}
                </span>
                {mode === 'pair' ? '桌面可夺取' : `手牌 ${player.handCount} 张`} · 总分{' '}
                {player.score}
                {player.connected ? '' : ' · 离线'}
              </span>
            </span>
            {reason ? (
              <span className="sheet-option__why">{reason}</span>
            ) : (
              <span className="sheet-option__go">
                {mode === 'pair' ? '夺取' : mode === 'swap' ? '交换' : '偷这张'}
              </span>
            )}
          </button>
        ))}
      </div>
      <button type="button" className="paper-btn paper-btn--ghost" onClick={onCancel}>
        取消
      </button>
    </Sheet>
  );
}

export function PublicTableSheet({
  player,
  onClose,
}: {
  player: PublicPlayer;
  onClose: () => void;
}) {
  const pairs: CardRef[][] = [];
  for (let index = 0; index < player.table.length; index += 2) {
    pairs.push(player.table.slice(index, index + 2));
  }

  return (
    <Sheet
      wide
      onEscape={onClose}
      initialFocus=".detail-heading__close"
      ariaLabel={`${player.name} 的桌面`}
    >
      <DetailHeading
        title={`${player.name} 的桌面`}
        hint={`已打出 ${player.table.length} 张 · ${pairs.length} 组；桌面牌始终公开并计分。`}
        onClose={onClose}
      />
      {pairs.length === 0 ? (
        <p className="sheet-hint sheet-hint--muted">暂无桌面牌。</p>
      ) : (
        <div className="public-table">
          {pairs.map((pair, index) => (
            <div className="public-table__pair" key={`${pair[0]?.cardId ?? index}`}>
              {pair.map((card) => (
                <div className="public-table__card" key={card.cardId}>
                  <CardView
                    type={card.type}
                    color={card.color}
                    size="hand"
                    compact
                    rule="short"
                    num=""
                  />
                  <span>
                    {CARD_NAMES[card.type]} · {COLOR_NAMES[card.color]}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      <button type="button" className="paper-btn paper-btn--ghost" onClick={onClose}>
        关闭
      </button>
    </Sheet>
  );
}

export function DeclareSheet({
  score,
  stopAllowed = true,
  hint,
  onDeclare,
  onCancel,
}: {
  score: number;
  stopAllowed?: boolean;
  hint?: string;
  onDeclare: (mode: 'stop' | 'last-chance') => void;
  onCancel: () => void;
}) {
  return (
    <Sheet onEscape={onCancel}>
      <h3>结束本轮</h3>
      <p className="sheet-hint">你的卡牌分 {score}。选择结束方式：</p>
      <div className="sheet-options">
        <button
          type="button"
          className={`sheet-option${hint ? ' is-tutorial-recommended' : ''}`}
          disabled={!stopAllowed}
          onClick={() => onDeclare('stop')}
        >
          <b>STOP · 安全停手</b>
          <span>
            {stopAllowed
              ? '立即结算，只计卡牌分，没有颜色奖励。'
              : '河豚事件生效：本轮不能用 STOP，只能用 LAST CHANCE。'}
          </span>
        </button>
        <button
          type="button"
          className="sheet-option"
          onClick={() => onDeclare('last-chance')}
        >
          <b>LAST CHANCE · 最后机会</b>
          <span>其他玩家各补一个回合；分最高则拿卡牌分 + 颜色奖励。</span>
        </button>
      </div>
      {hint && <p className="tutorial-declare-hint">{hint}</p>}
      <button type="button" className="paper-btn paper-btn--ghost" onClick={onCancel}>
        取消
      </button>
    </Sheet>
  );
}

const REASON_LABEL: Record<RoundResult['reason'], string> = {
  stop: 'STOP · 停手',
  'last-chance': 'LAST CHANCE · 最后机会',
  'deck-empty': '牌库耗尽 · 本轮不计分',
};

export function RoundResultSheet({
  result,
  target,
  declarerSeat,
  playerCount,
  nextStarterName,
  viewSeat,
  players,
  readySeats,
  isHost,
  requiresHandoff,
  pepper,
  onPepperKeep,
  onReady,
  onReadyAll,
  onForceNext,
}: {
  result: RoundResult;
  target: number;
  declarerSeat: number | null;
  playerCount: number;
  nextStarterName: string;
  viewSeat: number;
  players: readonly PublicPlayer[];
  readySeats: readonly number[];
  isHost: boolean;
  requiresHandoff: boolean;
  pepper?: PepperState | null;
  onPepperKeep?: (eventId: PepperEventId) => void;
  onReady: () => void;
  onReadyAll: () => void;
  onForceNext: () => void;
}) {
  const declarer = result.entries.find((entry) => entry.seat === declarerSeat);
  const localEntry = result.entries.find((entry) => entry.seat === viewSeat);
  const localScore = localEntry?.scoreAfter ?? 0;
  const remaining = Math.max(0, target - localScore);
  const colorAwarded = result.reason === 'last-chance';
  const maxOther = result.entries
    .filter((entry) => entry.seat !== declarerSeat)
    .reduce((best, entry) => Math.max(best, entry.cardPoints), 0);
  const lastChanceWon = declarer ? declarer.cardPoints >= maxOther : true;
  const award = pepper?.lastAward ?? null;
  const awardEvent = award ? PEPPER_EVENTS[award.eventId] : null;
  const awardSeatName =
    award?.seat === null || award?.seat === undefined
      ? null
      : (players.find((player) => player.seat === award.seat)?.name ?? '玩家');
  const pepperChoice = pepper?.pendingChoice ?? null;
  const canChoosePepper = Boolean(
    pepperChoice && (pepperChoice.seat === viewSeat || requiresHandoff),
  );
  const heldEvents: Array<{ eventId: PepperEventId; seat: number }> = [];
  (pepper?.owners ?? []).forEach((eventId, seat) => {
    if (eventId) {
      heldEvents.push({ eventId, seat });
    }
  });
  const readySet = new Set(readySeats);
  const allReady = players.length > 0 && players.every((player) => readySet.has(player.seat));
  const myReady = readySet.has(viewSeat);
  const readyCount = readySeats.length;
  const [forceAvailable, setForceAvailable] = useState(false);

  useEffect(() => {
    if (!isHost || requiresHandoff || allReady) {
      setForceAvailable(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setForceAvailable(true), 10_000);
    return () => window.clearTimeout(timer);
  }, [isHost, requiresHandoff, allReady]);

  const reasonLine = (() => {
    if (result.reason === 'stop') {
      return declarer
        ? `「${declarer.name}」喊停，本轮结束，所有人亮牌结算。`
        : '有人喊停，本轮结束，所有人亮牌结算。';
    }
    if (result.reason === 'last-chance') {
      return `LAST CHANCE 结算：${declarer ? `宣言者「${declarer.name}」` : '宣言者'}${
        lastChanceWon ? '赢下对决' : '未能取胜'
      }，所有人亮牌。`;
    }
    return '牌库抽空，本轮不计分，亮牌确认后进入下一轮。';
  })();

  const readyFooter = (
    <div className="settle__ready">
      <div className="settle__ready-head">
        <b>{allReady ? '全桌准备完成' : '等待全桌准备'}</b>
        <span aria-live="polite">
          {readyCount}/{players.length}
          {allReady ? ' · 即将进入下一轮' : ''}
        </span>
      </div>
      <div className="settle__ready-list">
        {players.map((player) => {
          const ready = readySet.has(player.seat);
          const waitingOffline = !ready && !player.connected;
          return (
            <span
              key={player.seat}
              className={`settle__ready-chip${ready ? ' is-ready' : ''}${waitingOffline ? ' is-offline' : ''}`}
            >
              <i
                style={{ background: `var(--gc-${getStarterColor(player.seat)})` }}
                aria-hidden="true"
              />
              <b>{player.name}</b>
              <em>{ready ? '已准备' : waitingOffline ? '离线 · 自动准备' : '等待'}</em>
            </span>
          );
        })}
      </div>
      <div className="settle__ready-actions">
        <button
          type="button"
          className="paper-btn settle__ready-button"
          onClick={requiresHandoff ? onReadyAll : onReady}
          disabled={allReady || (!requiresHandoff && myReady)}
        >
          {requiresHandoff
            ? allReady
              ? '全桌已准备'
              : '全桌准备好了 · 下一轮'
            : allReady
              ? '全桌已准备'
              : myReady
                ? '已准备 · 等待其他人'
                : '我准备好了'}
        </button>
        {isHost && !requiresHandoff && forceAvailable && !allReady && (
          <button type="button" className="paper-btn paper-btn--ghost" onClick={onForceNext}>
            房主开始下一轮
          </button>
        )}
        {allReady && (
          <span className="settle__ready-seal" aria-hidden="true">
            全桌准备
          </span>
        )}
      </div>
      <p className="settle__ready-note">
        {allReady
          ? '全员已准备，正在收起结算纸页…'
          : requiresHandoff
            ? '同一设备的全桌确认；点击后所有座位记为已准备。'
            : '每位玩家确认后才会进入下一轮；离线玩家 5 秒后自动准备。'}
      </p>
    </div>
  );

  return (
    <Sheet wide footer={readyFooter} exiting={allReady && isHost}>
      <div className="settle">
        <div className={`settle__stamp is-${result.reason}`}>{REASON_LABEL[result.reason]}</div>
        <p className="sheet-hint">{reasonLine}</p>
        {result.reason === 'stop' && (
          <p className="sheet-hint sheet-hint--muted">STOP 只计卡牌分，颜色奖励本轮不发。</p>
        )}

        <div className="settle__blocks">
          {result.entries.map((entry, index) => {
            const player = players.find((item) => item.seat === entry.seat) ?? null;
            const handCards = player ? sortHand(player.revealedHand ?? []) : [];
            const tableCards = player ? [...player.table] : [];
            return (
              <section
                key={entry.seat}
                className="settle__block settle__block--reveal"
                style={{ animationDelay: `${Math.min(index * 60, 240)}ms` }}
              >
                <div className="settle__block-head">
                  <h4>
                    {entry.name}
                    {entry.seat === viewSeat && entry.name !== '你' ? ' · 你' : ''}
                    {entry.seat === declarerSeat ? ' · 宣言者' : ''}
                  </h4>
                  <span className="settle__block-score">
                    本轮 <b><AnimatedScore from={0} to={entry.total} /></b> 分 · 总分{' '}
                    <b><AnimatedScore from={entry.scoreAfter - entry.total} to={entry.scoreAfter} /></b>
                  </span>
                </div>
                <div className="settle__zone">
                  <div className="settle__zone-label">
                    手牌 · {handCards.length} 张
                    {handCards.length === 0 && player?.handCount ? '（未亮牌）' : ''}
                  </div>
                  <div className="settle__cards">
                    {handCards.length > 0 ? (
                      handCards.map((card) => (
                        <CardView
                          key={card.cardId}
                          type={card.type}
                          color={card.color}
                          size="mini"
                          compact
                          num=""
                        />
                      ))
                    ) : (
                      <span className="settle__empty">无</span>
                    )}
                  </div>
                </div>
                <div
                  className={`settle__zone${tableCards.length === 0 ? ' settle__zone--empty' : ''}`}
                >
                  <div className="settle__zone-label">桌面 · {tableCards.length} 张</div>
                  <div className="settle__cards">
                    {tableCards.length > 0 ? (
                      tableCards.map((card) => (
                        <CardView
                          key={card.cardId}
                          type={card.type}
                          color={card.color}
                          size="mini"
                          compact
                          num=""
                        />
                      ))
                    ) : (
                      <span className="settle__empty">无</span>
                    )}
                  </div>
                </div>
                <div className="settle__breakdown">
                  <span>
                    卡牌 <b>{entry.cardPoints}</b>
                  </span>
                  <span>
                    收集 <b>+{entry.breakdown.collection}</b>
                  </span>
                  <span>
                    对子 <b>+{entry.breakdown.pairs}</b>
                  </span>
                  <span>
                    倍率 <b>+{entry.breakdown.multipliers}</b>
                  </span>
                  <span>
                    美人鱼 <b>+{entry.breakdown.mermaids}</b>
                  </span>
                  <span>
                    颜色{' '}
                    <b>{colorAwarded ? `+${entry.breakdown.colorBonus}` : '本轮不发'}</b>
                  </span>
                </div>
              </section>
            );
          })}
        </div>
        {pepper && awardEvent && (
          <section className="settle__pepper">
            <div className="settle__pepper-head">
              <span className="settle__pepper-trophy" aria-hidden="true">
                {awardEvent.sign === '+' ? '＋' : '－'}
              </span>
              <div>
                <b>事件卡 · {awardEvent.name}</b>
                <span>
                  {awardSeatName
                    ? `${awardSeatName} 获得「${awardEvent.name}」`
                    : '最高/最低分并列 · 事件卡弃掉'}
                </span>
              </div>
            </div>
            <p className="settle__pepper-note">
              {awardSeatName
                ? `${awardEvent.sign === '+' ? '最高分' : '最低分'}获得；持有者下轮独享效果，未保住排名则弃掉。`
                : '最高分或最低分并列，事件卡本轮弃掉。'}
            </p>
            {heldEvents.length > 0 && (
              <div className="settle__pepper-owners">
                {heldEvents.map((item) => (
                  <span key={item.seat} className="settle__pepper-owner">
                    {players.find((player) => player.seat === item.seat)?.name ?? '玩家'} ·{' '}
                    {PEPPER_EVENTS[item.eventId].name}
                  </span>
                ))}
              </div>
            )}
            {pepperChoice && (
              <div className="settle__pepper-choice">
                {canChoosePepper ? (
                  <>
                    <b>
                      {pepperChoice.seat === viewSeat
                        ? '你'
                        : (players.find((player) => player.seat === pepperChoice.seat)?.name ??
                          '玩家')}{' '}
                      同时获得两张事件卡，只能保留 1 张：
                    </b>
                    <div className="sheet-options">
                      {pepperChoice.options.map((eventId) => {
                        const meta = PEPPER_EVENTS[eventId];
                        return (
                          <button
                            key={eventId}
                            type="button"
                            className="sheet-option"
                            onClick={() => onPepperKeep?.(eventId)}
                          >
                            <b>
                              {meta.sign} {meta.name}
                            </b>
                            <span>{meta.description}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <b>
                    等待{' '}
                    {players.find((player) => player.seat === pepperChoice.seat)?.name ?? '玩家'}{' '}
                    选择保留的事件卡…
                  </b>
                )}
              </div>
            )}
          </section>
        )}
        <div className="sheet-round-goal">
          <div className="sheet-round-goal__head">
            <b>目标 {target} 分</b>
            <span>{playerCount} 人局 · 本轮结束后达标即终局</span>
          </div>
          <div className="sheet-round-goal__line">
            你：总分 <b>{localScore}/{target}</b>
            {localScore >= target ? ' · 已达标' : ` · 还差 ${remaining} 分`}
          </div>
          <div className="sheet-round-goal__line is-muted">
            下一轮先手：{nextStarterName || '—'}（上一轮结束者左手）
          </div>
          <div className="sheet-round-goal__note">
            美人鱼达标立即获胜；平局比较最后一轮得分。
          </div>
        </div>
      </div>
    </Sheet>
  );
}

export function GameOverSheet({
  winner,
  players,
  target,
  playerCount,
  result,
  viewSeat,
  onRestart,
}: {
  winner: PublicPlayer | null;
  players: PublicPlayer[];
  target: number;
  playerCount: number;
  result: RoundResult | null;
  viewSeat: number;
  onRestart?: () => void;
}) {
  const ranked = [...players].sort((left, right) => right.score - left.score);
  const ordered = winner
    ? [winner, ...ranked.filter((player) => player.seat !== winner.seat)]
    : ranked;
  const rankOf = (seat: number) => ranked.findIndex((player) => player.seat === seat) + 1;
  const mermaidCount = winner
    ? [...(winner.revealedHand ?? []), ...winner.table].filter(
        (card) => card.type === 'mermaid',
      ).length
    : 4;
  const mermaidWinAt = mermaidCount > 0 && mermaidCount < 4 ? mermaidCount : 4;
  return (
    <Sheet wide initialFocus=".settle__stamp">
      <div className="settle">
        {result === null && (
          <div className="settle__mermaid-fan" aria-hidden="true">
            {Array.from({ length: mermaidWinAt }, (_, index) => (
              <span key={index} className="settle__mermaid-card">
                <CardView type="mermaid" color="white" size="mini" compact rule="tag" num="" />
              </span>
            ))}
            <span className="settle__mermaid-stamp">{mermaidWinAt} / {mermaidWinAt}</span>
          </div>
        )}
        <div className="settle__stamp is-game-over" tabIndex={-1}>
          终局
        </div>
        <h3>{winner ? `${winner.name} 获胜` : '游戏结束'}</h3>
        <p className="sheet-hint">
          最终总分 · {playerCount} 人局目标 {target} 分
        </p>
        {result === null && (
          <p className="sheet-hint sheet-hint--muted">
            集齐 {mermaidWinAt} 张美人鱼 · 立即获胜，本轮未计分。
          </p>
        )}
        <div className="settle__blocks">
          {ordered.map((player) => {
            const handCards = sortHand(player.revealedHand ?? []);
            const tableCards = [...player.table];
            const lastTotal = result?.entries.find(
              (entry) => entry.seat === player.seat,
            )?.total;
            return (
              <section key={player.seat} className="settle__block">
                <div className="settle__block-head">
                  <h4>
                    第 {rankOf(player.seat)} 名 · {player.name}
                    {player.seat === viewSeat && player.name !== '你' ? ' · 你' : ''}
                    {winner?.seat === player.seat ? ' · 获胜' : ''}
                  </h4>
                  <span className="settle__block-score">
                    最终 <b><AnimatedScore from={0} to={player.score} /></b> 分
                    {lastTotal === undefined ? null : (
                      <>
                        {' '}· 最后一轮 <b>+{lastTotal}</b> 分
                      </>
                    )}
                  </span>
                </div>
                <div className="settle__zone">
                  <div className="settle__zone-label">
                    手牌 · {handCards.length} 张
                    {handCards.length === 0 && player.handCount ? '（未亮牌）' : ''}
                  </div>
                  <div className="settle__cards">
                    {handCards.length > 0 ? (
                      handCards.map((card) => (
                        <CardView
                          key={card.cardId}
                          type={card.type}
                          color={card.color}
                          size="mini"
                          compact
                          num=""
                        />
                      ))
                    ) : (
                      <span className="settle__empty">无</span>
                    )}
                  </div>
                </div>
                <div
                  className={`settle__zone${tableCards.length === 0 ? ' settle__zone--empty' : ''}`}
                >
                  <div className="settle__zone-label">桌面 · {tableCards.length} 张</div>
                  <div className="settle__cards">
                    {tableCards.length > 0 ? (
                      tableCards.map((card) => (
                        <CardView
                          key={card.cardId}
                          type={card.type}
                          color={card.color}
                          size="mini"
                          compact
                          num=""
                        />
                      ))
                    ) : (
                      <span className="settle__empty">无</span>
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
        <p className="sheet-end-note">
          终局条件：达到目标分，或美人鱼达标；平局比较最后一轮得分。
        </p>
        {onRestart ? (
          <button type="button" className="paper-btn" onClick={onRestart}>
            再来一局
          </button>
        ) : (
          <p className="sheet-end-note" role="status">
            等待房主开启下一局…
          </p>
        )}
      </div>
    </Sheet>
  );
}
