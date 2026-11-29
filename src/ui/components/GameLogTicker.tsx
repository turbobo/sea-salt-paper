import { useLayoutEffect, useRef } from 'react';
import type { GameLogEntry, PublicPlayer } from '../../core/types';
import { formatLogEntry } from '../log-copy';

export function GameLogTicker({
  log,
  players,
  onOpen,
  variant = 'desktop',
  limit,
}: {
  log: readonly GameLogEntry[];
  players: readonly PublicPlayer[];
  onOpen: () => void;
  variant?: 'desktop' | 'mobile' | 'rail';
  limit?: number;
}) {
  const max = limit ?? (variant === 'rail' ? 8 : variant === 'mobile' ? 5 : 3);
  const latest = log.slice(-max);
  const listRef = useRef<HTMLUListElement>(null);
  const previousTopsRef = useRef(new Map<number, number>());
  const latestKey = latest.map((entry) => entry.id).join(',');

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) {
      return;
    }
    if (list.getClientRects().length === 0) {
      previousTopsRef.current = new Map();
      return;
    }
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rows = Array.from(list.querySelectorAll<HTMLElement>('[data-log-id]'));
    const nextTops = new Map<number, number>();
    for (const row of rows) {
      const id = Number(row.dataset.logId);
      const top = row.offsetTop;
      nextTops.set(id, top);
      if (reduceMotion) {
        continue;
      }
      const previousTop = previousTopsRef.current.get(id);
      if (previousTop === undefined) {
        if (previousTopsRef.current.size > 0) {
          row.animate(
            [
              { transform: 'translateY(12px)', opacity: 0 },
              { transform: 'translateY(0)', opacity: 1 },
            ],
            { duration: 220, easing: 'ease-out' },
          );
        }
      } else if (Math.abs(previousTop - top) > 1) {
        row.animate(
          [
            { transform: `translateY(${previousTop - top}px)` },
            { transform: 'translateY(0)' },
          ],
          { duration: 200, easing: 'ease-out' },
        );
      }
    }
    previousTopsRef.current = nextTops;
  }, [latestKey]);

  const empty = log.length === 0;

  return (
    <div
      className={`gt-log-ticker gt-log-ticker--${variant}${empty ? ' is-empty' : ''}`}
      role="log"
      aria-label="公开日志"
    >
      <button type="button" className="gt-log-ticker__head" onClick={onOpen}>
        <span className="gt-log-ticker__title">公开日志</span>
        <span className="gt-log-ticker__count">
          {empty ? '0 条' : `${log.length} 条 · 查看全部 ›`}
        </span>
      </button>
      {latest.length === 0 ? (
        <div className="gt-log-ticker__empty">
          等第一手 · 抽牌 / 出牌后会记在这里
        </div>
      ) : (
        <ul ref={listRef} className="gt-log-ticker__list">
          {latest.map((entry) => {
            const copy = formatLogEntry(entry, players);
            return (
              <li key={entry.id} data-log-id={entry.id} className="gt-log-ticker__row">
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

export function PileLogBar({
  log,
  players,
  onOpen,
}: {
  log: readonly GameLogEntry[];
  players: readonly PublicPlayer[];
  onOpen: () => void;
}) {
  const latest = log.slice(-3);
  const empty = log.length === 0;
  return (
    <button
      type="button"
      className={`gt-pile-log${empty ? ' is-empty' : ''}`}
      onClick={onOpen}
      aria-label={`查看公开日志，共 ${log.length} 条`}
    >
      <span className="gt-pile-log__head">
        <span className="gt-pile-log__title">公开日志</span>
        <span className="gt-pile-log__tag">桌面公开</span>
        <span className="gt-pile-log__count">
          {empty ? '0 条' : `${log.length} 条 · 全部 ›`}
        </span>
      </span>
      <span className="gt-pile-log__pill">日志 {log.length} 条 ›</span>
      {empty ? (
        <span className="gt-pile-log__empty">等第一手 · 抽牌后会记在这里</span>
      ) : (
        <span className="gt-pile-log__rows">
          {latest.map((entry) => {
            const copy = formatLogEntry(entry, players);
            return (
              <span key={entry.id} className="gt-pile-log__row">
                <span
                  className={`gt-log-ticker__dot gt-pile-log__dot is-${entry.kind}`}
                  aria-hidden="true"
                />
                <span className="gt-pile-log__text">
                  {copy.title}
                  {copy.sub ? ` · ${copy.sub}` : ''}
                </span>
              </span>
            );
          })}
        </span>
      )}
    </button>
  );
}
