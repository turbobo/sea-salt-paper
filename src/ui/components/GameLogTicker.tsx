import type { GameLogEntry, PublicPlayer } from '../../core/types';
import { formatLogEntry } from '../log-copy';

export function GameLogTicker({
  log,
  players,
  onOpen,
}: {
  log: readonly GameLogEntry[];
  players: readonly PublicPlayer[];
  onOpen: () => void;
}) {
  const latest = log.slice(-3);

  return (
    <div className="gt-log-ticker" role="log" aria-label="公开日志">
      <button type="button" className="gt-log-ticker__head" onClick={onOpen}>
        <span className="gt-log-ticker__title">公开日志</span>
        <span className="gt-log-ticker__count">{log.length} 条 · 查看全部 ›</span>
      </button>
      {latest.length === 0 ? (
        <div className="gt-log-ticker__empty">暂无公开动作</div>
      ) : (
        <ul className="gt-log-ticker__list">
          {latest.map((entry) => {
            const copy = formatLogEntry(entry, players);
            return (
              <li key={entry.id} className="gt-log-ticker__row">
                <span className={`gt-log-ticker__dot is-${entry.kind}`} aria-hidden="true" />
                <span className="gt-log-ticker__text">
                  {copy.title}
                  {copy.sub ? ` · ${copy.sub}` : ''}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
