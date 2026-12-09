import { useState } from 'react';
import { readHistory, type HistoryEntry } from '../history';
import { PageFrame } from '../components/PageFrame';

function formatTime(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function HistoryRow({ entry }: { entry: HistoryEntry }) {
  return (
    <li className="history__row">
      <div className="history__head">
        <b>胜者 · {entry.winnerName}</b>
        <span>{formatTime(entry.time)}</span>
      </div>
      <div className="history__players">
        {entry.players.map((player) => (
          <span key={player.name} className="history__player">
            {player.name} <b>{player.score}</b> 分
          </span>
        ))}
      </div>
    </li>
  );
}

export function HistoryScreen() {
  const [entries] = useState<HistoryEntry[]>(readHistory);

  return (
    <PageFrame title="战绩回顾">
      <p className="screen-note">最近 {entries.length} 局</p>
      <div className="history__body">
        {entries.length === 0 ? (
          <div className="history__empty">
            <p>暂无战绩。</p>
            <p>完成一局对局后会自动记录在这里。</p>
          </div>
        ) : (
          <ul className="history__list">
            {entries.map((entry) => (
              <HistoryRow key={entry.id} entry={entry} />
            ))}
          </ul>
        )}
      </div>
    </PageFrame>
  );
}
