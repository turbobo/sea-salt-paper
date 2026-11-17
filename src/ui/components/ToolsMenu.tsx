import { useState } from 'react';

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
        <div
          className="tools-menu"
          role="dialog"
          aria-modal="true"
          aria-label="更多工具"
          onClick={() => setOpen(false)}
        >
          <div
            className="tools-menu__panel"
            onClick={(event) => event.stopPropagation()}
          >
            {canRestart && (
              <button
                type="button"
                className="tools-menu__item"
                onClick={() => {
                  setOpen(false);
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
                setOpen(false);
                onOpenLog();
              }}
            >
              记 对局日志
            </button>
            <button
              type="button"
              className="tools-menu__item"
              onClick={() => {
                setOpen(false);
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
              onClick={() => setOpen(false)}
            >
              关闭
            </button>
          </div>
        </div>
      )}
    </>
  );
}
