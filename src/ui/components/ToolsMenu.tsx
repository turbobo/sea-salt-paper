import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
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
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="theme-switch__trigger"
        aria-label="更多工具"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="更多工具"
        onClick={() => setOpen(true)}
      >
        ⋯
      </button>
      {open && (
        <ToolsMenuDialog
          anchorRef={triggerRef}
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
  anchorRef,
  canRestart,
  soundEnabled,
  onRestart,
  onOpenLog,
  onOpenEmoji,
  onToggleSound,
  onClose,
}: {
  anchorRef: RefObject<HTMLButtonElement>;
  canRestart: boolean;
  soundEnabled: boolean;
  onRestart: () => void;
  onOpenLog: () => void;
  onOpenEmoji: () => void;
  onToggleSound: () => void;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [isNarrow, setIsNarrow] = useState(() =>
    typeof window === 'undefined'
      ? false
      : window.matchMedia('(max-width: 900px)').matches,
  );
  const [panelOffset, setPanelOffset] = useState({ top: 96, right: 14, width: 176 });
  const close = useCallback(() => onClose(), [onClose]);
  useModalFocus(panelRef, close, '.tools-menu__item');

  useEffect(() => {
    const query = window.matchMedia('(max-width: 900px)');
    const sync = () => setIsNarrow(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  useLayoutEffect(() => {
    const update = () => {
      const rail = document.querySelector('.gt-rail')?.getBoundingClientRect();
      if (rail && rail.width > 0) {
        setPanelOffset({
          top: Math.max(12, Math.round(rail.top)),
          right: Math.max(14, Math.round(window.innerWidth - rail.right)),
          width: Math.round(rail.width),
        });
        return;
      }
      const rect = anchorRef.current?.getBoundingClientRect();
      setPanelOffset({
        top: Math.max(12, Math.round((rect?.bottom ?? 88) + 8)),
        right: rect
          ? Math.max(14, Math.round(window.innerWidth - rect.right))
          : 14,
        width: 176,
      });
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [anchorRef]);

  const style = {
    '--tools-menu-top': `${panelOffset.top}px`,
    '--tools-menu-right': `${panelOffset.right}px`,
    '--tools-menu-width': `${panelOffset.width}px`,
  } as CSSProperties;

  return createPortal(
        <div
          className="tools-menu"
          style={style}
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
            <span className="tools-menu__grab" aria-hidden="true" />
            <div className="tools-menu__head">更多工具</div>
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
            {isNarrow && (
              <button
                type="button"
                className="tools-menu__item tools-menu__item--log"
                onClick={() => {
                  close();
                  onOpenLog();
                }}
              >
                记 对局日志
              </button>
            )}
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
        </div>,
    document.body,
  );
}
