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
    <li className="screen-card screen-stack">
      <div className="screen-history__head">
        <h2 className="screen-section-title">{entry.winnerName} 获胜</h2>
        <time>{formatTime(entry.time)}</time>
      </div>
      <ul className="screen-members" aria-label="玩家总分">
        {[...entry.players].sort((a, b) => b.score - a.score).map((player, index) => (
          <li key={index}><span>{player.name}</span><b>{player.score} 分</b></li>
        ))}
      </ul>
    </li>
  );
}

export function HistoryScreen() {
  const [entries] = useState<HistoryEntry[]>(readHistory);

  return (
    <PageFrame title="战绩回顾">
        {entries.length === 0 ? (
          <div className="screen-card screen-stack">
            <p>完成第一局后，就能在这里查看战绩。</p>
            <a className="paper-btn" href="#/solo">去人机对战</a>
          </div>
        ) : (
          <ul className="screen-history">
            {entries.map((entry) => (
              <HistoryRow key={entry.id} entry={entry} />
            ))}
          </ul>
        )}
    </PageFrame>
  );
}
