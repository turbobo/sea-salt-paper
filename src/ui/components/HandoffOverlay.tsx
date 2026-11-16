import { useEffect, useRef } from 'react';

export function HandoffOverlay({ name, onReady }: { name: string; onReady: () => void }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isSelf = name === '你';

  useEffect(() => {
    buttonRef.current?.focus();
  }, []);

  return (
    <div
      className="gt-handoff desk-scene"
      role="dialog"
      aria-modal="true"
      aria-label={`轮到${name}，确认后查看手牌`}
    >
      <div className="gt-handoff__panel">
        <div className="gt-handoff__eyebrow">本地试玩 · 交换设备</div>
        <div className="gt-handoff__pin">{name.charAt(0)}</div>
        <h2>{isSelf ? '轮到你' : `轮到「${name}」`}</h2>
        <p>
          {isSelf
            ? '点击按钮查看你的手牌，继续这一局。'
            : `请把设备交给${name}，确认屏幕只给自己看后再查看手牌。`}
        </p>
        <button ref={buttonRef} type="button" className="paper-btn" onClick={onReady}>
          查看手牌
        </button>
      </div>
    </div>
  );
}