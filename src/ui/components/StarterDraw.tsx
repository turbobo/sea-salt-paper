import { useEffect, useRef, useState } from 'react';
import { getStarterColor } from '../../core/starter';
import type { PublicPlayer, StarterReveal } from '../../core/types';
import { COLOR_NAMES } from '../i18n/strings.zh';
import { prefersReducedMotion } from '../motion';
import { useModalFocus } from '../hooks/useModalFocus';

const REVEAL_DELAY_MS = 900;
const CONFIRM_DELAY_MS = 1200;
const AUTO_START_MS = 8000;
const EXIT_MS = 240;

export function StarterDraw({
  players,
  reveal,
  viewSeat,
  onDone,
}: {
  players: readonly PublicPlayer[];
  reveal: StarterReveal;
  viewSeat: number;
  onDone: () => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const [confirmReady, setConfirmReady] = useState(false);
  const [closing, setClosing] = useState(false);
  const [autoStarting, setAutoStarting] = useState(false);
  const doneRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  useModalFocus(stageRef, undefined, '.starter-draw__start', confirmReady);

  const reduced = prefersReducedMotion();
  const revealDelay = reduced ? 0 : REVEAL_DELAY_MS;
  const confirmDelay = revealDelay + (reduced ? 0 : CONFIRM_DELAY_MS);
  const winner = players[reveal.seat];
  const isStarter = viewSeat === reveal.seat;

  const finish = (auto = false) => {
    if (doneRef.current) {
      return;
    }
    doneRef.current = true;
    if (auto) {
      setAutoStarting(true);
    }
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onDone();
    }, reduced ? 0 : EXIT_MS);
  };

  useEffect(() => {
    const revealTimer = window.setTimeout(() => setRevealed(true), revealDelay);
    const confirmTimer = window.setTimeout(() => setConfirmReady(true), confirmDelay);
    // 只有先手玩家能自动兜底确认；其他玩家等待公共状态关闭浮层
    const autoTimer = isStarter
      ? window.setTimeout(() => finish(true), confirmDelay + AUTO_START_MS)
      : null;
    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(confirmTimer);
      if (autoTimer !== null) {
        window.clearTimeout(autoTimer);
      }
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={`starter-draw${closing ? ' is-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={`开局抽签：${winner?.name ?? '玩家'} 先手`}
    >
      <div ref={stageRef} className="starter-draw__stage" tabIndex={-1}>
        <div className="starter-draw__eyebrow">第 1 轮 · 抽签定先手</div>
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
          <div className="starter-draw__seal" role="status" aria-live="polite">
            轮到 {winner?.name ?? '玩家'} · 先手
            <small>STARTER · {COLOR_NAMES[reveal.color]}</small>
          </div>
        ) : (
          <p className="starter-draw__hint">正在翻牌定先手…</p>
        )}
        {confirmReady && (
          <div className="starter-draw__action">
            {isStarter ? (
              <button
                type="button"
                className="paper-btn starter-draw__start"
                onClick={() => finish(false)}
                autoFocus
              >
                我来先手
              </button>
            ) : (
              <p className="starter-draw__wait" role="status" aria-live="polite">
                等待 {winner?.name ?? '先手玩家'} 开始<br />
                <small>先手玩家确认后，全桌进入对局</small>
              </p>
            )}
            <p className="starter-draw__hint">
              {autoStarting ? '无操作 · 正在自动开始' : '8 秒无操作将自动开始'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
