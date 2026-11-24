import { useRef } from 'react';
import { EMOJIS } from '../emoji';
import { useModalFocus } from '../hooks/useModalFocus';

export function EmojiPanel({
  onSend,
  muted,
  onToggleMuted,
  onClose,
}: {
  onSend: (emoji: string) => void;
  muted: boolean;
  onToggleMuted: () => void;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  useModalFocus(panelRef, onClose, '.emoji-panel__item');
  return (
    <div className="table-sheet" role="dialog" aria-modal="true" aria-label="表情">
      <div ref={panelRef} className="table-sheet__panel emoji-panel">
        <button type="button" className="sheet-close" aria-label="关闭表情" onClick={onClose}>
          ✕
        </button>
        <h3>表情</h3>
        <p className="sheet-hint">发送给全桌 · 点任意表情立即发出 · 自己的表情始终显示</p>
        <div className="emoji-panel__grid">
          {EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="emoji-panel__item"
              aria-label={`发送表情 ${emoji}`}
              onClick={() => onSend(emoji)}
            >
              {emoji}
            </button>
          ))}
        </div>
        <div className="emoji-panel__foot">
          <button
            type="button"
            className={`paper-btn paper-btn--ghost${muted ? ' is-on' : ''}`}
            aria-pressed={muted}
            onClick={onToggleMuted}
          >
            {muted ? '已隐藏收到的表情' : '不显示收到的表情'}
          </button>
        </div>
      </div>
    </div>
  );
}
