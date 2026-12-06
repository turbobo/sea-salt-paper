import { EMOJIS } from '../emoji';
import { ModalSurface } from './ModalSurface';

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
  return (
    <ModalSurface label="表情" onClose={onClose} initialFocus=".emoji-panel__item" panelClassName="table-sheet__panel emoji-panel">
        <button type="button" className="sheet-close" aria-label="关闭表情" onClick={onClose}>
          ✕
        </button>
        <h3>表情</h3>
        <p className="sheet-hint">点选表情，发送给全桌。</p>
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
    </ModalSurface>
  );
}
