import { useEffect, useRef, useState } from 'react';
import { getStarterColor } from '../../core/starter';
import type { PublicPlayer, StarterReveal } from '../../core/types';
import { COLOR_NAMES } from '../i18n/strings.zh';

const REVEAL_DELAY_MS = 900;
const SHOW_MS = 1600;

export function StarterDraw({
  players,
  reveal,
  onDone,
}: {
  players: readonly PublicPlayer[];
  reveal: StarterReveal;
  onDone: () => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const doneRef = useRef(false);

  useEffect(() => {
    const revealTimer = window.setTimeout(() => setRevealed(true), REVEAL_DELAY_MS);
    const doneTimer = window.setTimeout(() => {
      if (!doneRef.current) {
        doneRef.current = true;
        onDone();
      }
    }, REVEAL_DELAY_MS + SHOW_MS);
    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(doneTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const skip = () => {
    if (!doneRef.current) {
      doneRef.current = true;
      onDone();
    }
  };

  const winner = players[reveal.seat];

  return (
    <div
      className="starter-draw"
      role="dialog"
      aria-modal="true"
      aria-label={`开局抽签：${winner?.name ?? '玩家'} 先手`}
      onClick={skip}
    >
      <div className="starter-draw__stage">
        <div className="starter-draw__eyebrow">ROUND 1 · STARTER DRAW</div>
        <h2 className="starter-draw__title">翻牌定先手</h2>
        <p className="starter-draw__sub">翻到谁的代表色，谁第一轮先拿牌</p>
        <div className="starter-draw__tokens">
          {players.map((player) => {
            const color = getStarterColor(player.seat);
            const isWinner = revealed && player.seat === reveal.seat;
            return (
              <div
                key={player.seat}
                className={`starter-token${isWinner ? ' is-winner' : ''}${revealed && !isWinner ? ' is-dull' : ''}`}
              >
                <div className="starter-token__slot">
                  {isWinner && (
                    <span className={`starter-token__card starter-token__card--${color}`} />
                  )}
                </div>
                <div className="starter-token__name">
                  <span className={`starter-token__dot starter-token__dot--${color}`} />
                  {player.name} · {COLOR_NAMES[color]}
                </div>
              </div>
            );
          })}
        </div>
        {revealed ? (
          <div className="starter-draw__seal" role="status">
            轮到 {winner?.name ?? '玩家'} · 先手
            <small>STARTER · {COLOR_NAMES[reveal.color]}</small>
          </div>
        ) : (
          <p className="starter-draw__hint">点任意处跳过动画</p>
        )}
      </div>
    </div>
  );
}
