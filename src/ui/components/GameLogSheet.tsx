import { useMemo } from 'react';
import type { GameLogEntry, PublicPlayer } from '../../core/types';
import { formatLogEntry } from '../log-copy';
import { CardView } from './CardView';
import { Sheet } from './TableSheets';
import { DetailHeading } from './DetailPanel';

function LogRow({
  entry,
  players,
}: {
  entry: GameLogEntry;
  players: readonly PublicPlayer[];
}) {
  const copy = formatLogEntry(entry, players);
  const name = players[entry.seat]?.name ?? '玩家';
  const showCard = entry.card !== undefined;
  return (
    <li className="game-log__row">
      <span className="game-log__pin">{name.charAt(0)}</span>
      <span className="game-log__body">
        <b>{copy.title}</b>
        <span>{copy.sub}</span>
      </span>
      {showCard && entry.card && (
        <span className="game-log__card" aria-hidden="true">
          <CardView
            type={entry.card.type}
            color={entry.card.color}
            size="mini"
            compact
            rule="tag"
            num=""
          />
        </span>
      )}
    </li>
  );
}

export function GameLogSheet({
  log,
  players,
  onClose,
}: {
  log: readonly GameLogEntry[];
  players: readonly PublicPlayer[];
  onClose: () => void;
}) {
  const groups = useMemo(() => {
    const map = new Map<number, GameLogEntry[]>();
    for (const entry of log) {
      const list = map.get(entry.round) ?? [];
      list.push(entry);
      map.set(entry.round, list);
    }
    return [...map.entries()].sort((a, b) => b[0] - a[0]);
  }, [log]);

  return (
    <Sheet
      wide
      panelClassName="game-log"
      onEscape={onClose}
      initialFocus=".detail-heading__close"
      ariaLabel="对局日志"
    >
        <DetailHeading
          title="对局日志"
          hint="公开动作流水 · 保留牌、偷牌与翻堆取牌牌面不记录"
          onClose={onClose}
        />
        {groups.length === 0 ? (
          <div className="game-log__empty">暂无公开记录。拿牌、打对子等公开动作会出现在这里。</div>
        ) : (
          groups.map(([round, entries]) => (
            <section key={round} className="game-log__round">
              <h4>第 {round} 轮</h4>
              <ul>
                {entries
                  .slice()
                  .reverse()
                  .map((entry) => (
                    <LogRow key={entry.id} entry={entry} players={players} />
                  ))}
              </ul>
            </section>
          ))
        )}
    </Sheet>
  );
}
