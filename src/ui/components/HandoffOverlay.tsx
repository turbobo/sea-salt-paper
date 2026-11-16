import { useRef } from 'react';
import { useModalFocus } from '../hooks/useModalFocus';

export function HandoffOverlay({
  name,
  step,
  onReady,
}: {
  name: string;
  step?: string;
  onReady: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const isSelf = name === '你';
  useModalFocus(panelRef);

  return (
    <div
      className="gt-handoff desk-scene"
      role="dialog"
      aria-modal="true"
      aria-label={`轮到${name}，确认后查看手牌`}
    >
      <div ref={panelRef} className="gt-handoff__panel">
        <div className="gt-handoff__eyebrow">本地试玩 · 交换设备</div>
        <div className="gt-handoff__pin">{name.charAt(0)}</div>
        <h2>{isSelf ? '轮到你' : `轮到「${name}」`}</h2>
        <p>
          {isSelf
            ? '点击按钮查看你的手牌，继续这一局。'
            : `请把设备交给${name}，确认屏幕只给自己看后再查看手牌。`}
        </p>
        {step && <div className="gt-handoff__step">{step}</div>}
        <button type="button" className="paper-btn" onClick={onReady}>
          查看手牌
        </button>
      </div>
    </div>
  );
}