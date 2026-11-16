import type { TurnNoticeMode } from '../turn-notice-state';

export function TurnNotice({
  mode,
  lastChance,
  canDraw,
  onCta,
  onClose,
}: {
  mode: TurnNoticeMode;
  lastChance: boolean;
  canDraw: boolean;
  onCta: () => void;
  onClose: () => void;
}) {
  const last = lastChance;
  const eyebrow = last ? 'LAST CHANCE' : mode === 'extra' ? 'EXTRA TURN' : 'YOUR TURN';
  const title = last
    ? 'LAST CHANCE · 你的最后回合'
    : mode === 'extra'
      ? '额外回合 · 继续拿牌'
      : canDraw
        ? '轮到你 · 先拿牌'
        : '轮到你 · 继续行动';
  const text = last
    ? '这是你的最后补回合，完成拿牌与行动。'
    : mode === 'extra'
      ? '船只对子让你再行动一次。'
      : canDraw
        ? '从牌库抽 2 选 1，或取弃牌堆顶牌。'
        : '可以打对子、宣言或结束回合。';

  return (
    <div className={`gt-turn-notice${last ? ' gt-turn-notice--last' : ''}`} role="status">
      <div className="gt-turn-notice__pin">你</div>
      <div className="gt-turn-notice__body">
        <div className="gt-turn-notice__eyebrow">{eyebrow}</div>
        <div className="gt-turn-notice__title">{title}</div>
        <div className="gt-turn-notice__text">{text}</div>
      </div>
      <button type="button" className="gt-turn-notice__cta" onClick={onCta}>
        {canDraw ? '去拿牌' : '知道了'}
      </button>
      <button
        type="button"
        className="gt-turn-notice__close"
        aria-label="关闭回合提示"
        onClick={onClose}
      >
        ✕
      </button>
    </div>
  );
}