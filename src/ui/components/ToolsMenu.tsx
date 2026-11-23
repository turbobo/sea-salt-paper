import { useCallback, useRef, useState } from 'react';
import { useModalFocus } from '../hooks/useModalFocus';

export function ToolsMenu({
  canRestart,
  soundEnabled,
  onRestart,
  onOpenLog,
  onOpenEmoji,
  onToggleSound,
}: {
  canRestart: boolean;
  soundEnabled: boolean;
  onRestart: () => void;
  onOpenLog: () => void;
  onOpenEmoji: () => void;
  onToggleSound: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="theme-switch__trigger"
        aria-label="更多工具"
        title="更多工具"
        onClick={() => setOpen(true)}
      >
        ⋯
      </button>
      {open && (
        <ToolsMenuDialog
          canRestart={canRestart}
          soundEnabled={soundEnabled}
          onRestart={onRestart}
          onOpenLog={onOpenLog}
          onOpenEmoji={onOpenEmoji}
          onToggleSound={onToggleSound}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function ToolsMenuDialog({
  canRestart,
  soundEnabled,
  onRestart,
  onOpenLog,
  onOpenEmoji,
  onToggleSound,
  onClose,
}: {
  canRestart: boolean;
  soundEnabled: boolean;
  onRestart: () => void;
  onOpenLog: () => void;
  onOpenEmoji: () => void;
  onToggleSound: () => void;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => onClose(), [onClose]);
  useModalFocus(panelRef, close, '.tools-menu__item');
  return (
        <div
          className="tools-menu"
          role="dialog"
          aria-modal="true"
          aria-label="更多工具"
          onClick={close}
        >
          <div
            ref={panelRef}
            className="tools-menu__panel"
            onClick={(event) => event.stopPropagation()}
          >
            {canRestart && (
              <button
                type="button"
                className="tools-menu__item"
                onClick={() => {
                  close();
                  onRestart();
                }}
              >
                ↻ 新局
              </button>
            )}
            <button
              type="button"
              className="tools-menu__item"
              onClick={() => {
                close();
                onOpenLog();
              }}
            >
              记 对局日志
            </button>
            <button
              type="button"
              className="tools-menu__item"
              onClick={() => {
                close();
                onOpenEmoji();
              }}
            >
              😊 表情
            </button>
            <button
              type="button"
              className="tools-menu__item"
              aria-pressed={soundEnabled}
              onClick={onToggleSound}
            >
              {soundEnabled ? '♪ 音效：开' : '♪ 音效：关'}
            </button>
            <button
              type="button"
              className="tools-menu__item"
              onClick={close}
            >
              关闭
            </button>
          </div>
        </div>
  );
}
