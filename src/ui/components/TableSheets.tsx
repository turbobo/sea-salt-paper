import { useState, type ReactNode } from 'react';
import { CardView } from './CardView';
import type { CardRef } from '../../core/cards';
import type { PublicPlayer, RoundResult } from '../../core/types';

function Sheet({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="table-sheet" role="dialog" aria-modal="true">
      <div className={`table-sheet__panel${wide ? ' table-sheet__panel--wide' : ''}`}>
        {children}
      </div>
    </div>
  );
}

export function DrawChoiceSheet({
  choices,
  pilesEmpty,
  onChoose,
}: {
  choices: CardRef[];
  pilesEmpty: [boolean, boolean];
  onChoose: (cardId: string, pile: 0 | 1) => void;
}) {
  const [keepId, setKeepId] = useState(choices[0]?.cardId ?? '');
  if (choices.length === 0) {
    return null;
  }
  const emptyIndex =
    pilesEmpty[0] && !pilesEmpty[1] ? 0 : pilesEmpty[1] && !pilesEmpty[0] ? 1 : null;

  return (
    <Sheet>
      <h3>抽到两张，保留一张</h3>
      <p className="sheet-hint">
        另一张弃到弃牌堆。
        {emptyIndex !== null ? ' 有一个弃牌堆为空，必须弃到空堆。' : ''}
      </p>
      <div className="sheet-cards">
        {choices.map((card) => (
          <button
            key={card.cardId}
            type="button"
            className={`sheet-card${keepId === card.cardId ? ' is-selected' : ''}`}
            onClick={() => setKeepId(card.cardId)}
          >
            <CardView type={card.type} color={card.color} size="hand" num="" />
          </button>
        ))}
      </div>
      <div className="sheet-actions">
        {[0, 1].map((pile) => (
          <button
            key={pile}
            type="button"
            className="paper-btn"
            disabled={emptyIndex !== null && emptyIndex !== pile}
            onClick={() => onChoose(keepId, pile as 0 | 1)}
          >
            弃到弃牌堆{['①', '②'][pile]}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function CrabSheet({
  options,
  pilesEmpty,
  onOpen,
  onPick,
}: {
  options: CardRef[] | null;
  pilesEmpty: [boolean, boolean];
  onOpen: (pile: 0 | 1) => void;
  onPick: (cardId: string) => void;
}) {
  if (options === null) {
    return (
      <Sheet>
        <h3>螃蟹对子 · 选一个弃牌堆翻看</h3>
        <p className="sheet-hint">挑 1 张加入手牌，不展示给对手。</p>
        <div className="sheet-actions">
          {[0, 1].map((pile) => (
            <button
              key={pile}
              type="button"
              className="paper-btn"
              disabled={pilesEmpty[pile]}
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
      <h3>挑一张加入手牌</h3>
      <div className="sheet-cards sheet-cards--wrap">
        {options.map((card) => (
          <button
            key={card.cardId}
            type="button"
            className="sheet-card"
            onClick={() => onPick(card.cardId)}
          >
            <CardView type={card.type} color={card.color} size="mini" compact num="" />
          </button>
        ))}
      </div>
    </Sheet>
  );
}

export function DeclareSheet({
  score,
  onDeclare,
  onCancel,
}: {
  score: number;
  onDeclare: (mode: 'stop' | 'last-chance') => void;
  onCancel: () => void;
}) {
  return (
    <Sheet>
      <h3>结束本轮</h3>
      <p className="sheet-hint">你的卡牌分 {score}。选择结束方式：</p>
      <div className="sheet-options">
        <button type="button" className="sheet-option" onClick={() => onDeclare('stop')}>
          <b>STOP · 安全停手</b>
          <span>立即结算，只计卡牌分，没有颜色奖励。</span>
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
  declarerSeat,
  onNext,
}: {
  result: RoundResult;
  declarerSeat: number | null;
  onNext: () => void;
}) {
  const declarer = result.entries.find((entry) => entry.seat === declarerSeat);
  const maxOther = result.entries
    .filter((entry) => entry.seat !== declarerSeat)
    .reduce((best, entry) => Math.max(best, entry.cardPoints), 0);
  const lastChanceWon = declarer ? declarer.cardPoints >= maxOther : true;

  return (
    <Sheet wide>
      <h3>第 {result.round} 轮结算</h3>
      <p className="sheet-hint">
        {REASON_LABEL[result.reason]}
        {result.reason === 'last-chance'
          ? lastChanceWon
            ? ' · 宣言者赢'
            : ' · 宣言者输'
          : ''}
      </p>
      <table className="sheet-table">
        <thead>
          <tr>
            <th>玩家</th>
            <th>卡牌分</th>
            <th>颜色奖励</th>
            <th>本轮</th>
            <th>总分</th>
          </tr>
        </thead>
        <tbody>
          {result.entries.map((entry) => (
            <tr
              key={entry.seat}
              className={entry.seat === declarerSeat ? 'is-declarer' : ''}
            >
              <td>
                {entry.name}
                {entry.seat === declarerSeat ? ' · 宣言者' : ''}
              </td>
              <td>{entry.cardPoints}</td>
              <td>{entry.colorBonus}</td>
              <td>
                <b>{entry.total}</b>
              </td>
              <td>{entry.scoreAfter}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="paper-btn" onClick={onNext}>
        下一轮
      </button>
    </Sheet>
  );
}

export function GameOverSheet({
  winner,
  players,
  onRestart,
}: {
  winner: PublicPlayer | null;
  players: PublicPlayer[];
  onRestart: () => void;
}) {
  const ranked = [...players].sort((left, right) => right.score - left.score);
  return (
    <Sheet>
      <h3>{winner ? `${winner.name} 获胜` : '游戏结束'}</h3>
      <p className="sheet-hint">最终总分</p>
      <ol className="sheet-ranking">
        {ranked.map((player) => (
          <li key={player.seat}>
            <span>{player.name}</span>
            <b>{player.score} 分</b>
          </li>
        ))}
      </ol>
      <button type="button" className="paper-btn" onClick={onRestart}>
        再来一局
      </button>
    </Sheet>
  );
}
