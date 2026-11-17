import { EMOJIS } from '../emoji';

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
    <div className="table-sheet" role="dialog" aria-modal="true" aria-label="表情">
      <div className="table-sheet__panel emoji-panel">
        <h3>表情</h3>
        <p className="sheet-hint">发送给全桌 · 点任意表情立即发出</p>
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
            {muted ? '已静音表情' : '静音表情'}
          </button>
          <button type="button" className="paper-btn" onClick={onClose}>
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}
