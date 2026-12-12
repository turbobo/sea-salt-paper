import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useModalFocus } from '../hooks/useModalFocus';
import { copyText } from '../clipboard';

export function CopyButton({
  text,
  children,
  successMessage = '已复制',
  className = 'paper-btn paper-btn--ghost',
  ariaLabel,
}: {
  text: string | (() => string);
  children: ReactNode;
  successMessage?: string;
  className?: string;
  ariaLabel?: string;
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const [manualText, setManualText] = useState('');
  const timerRef = useRef<number | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const closeManual = useCallback(() => setState('idle'), []);

  useModalFocus(panelRef, closeManual, '#manual-copy-text', state === 'manual');

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    const value = typeof text === 'function' ? text() : text;
    const result = await copyText(value);
    clearTimer();
    if (result === 'manual') {
      setManualText(value);
      setState('manual');
      return;
    }
    setState('copied');
    timerRef.current = window.setTimeout(() => {
      setState('idle');
      timerRef.current = null;
    }, 1600);
  };

  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={ariaLabel}
        onClick={() => void handleCopy()}
      >
        {children}
      </button>
      {state === 'copied' && (
        <div className="copy-toast" role="status" aria-live="polite">
          {successMessage}
        </div>
      )}
      {state === 'manual' && (
        <div
          className="table-sheet"
          role="dialog"
          aria-modal="true"
          aria-label="复制内容"
          onPointerDown={closeManual}
        >
          <div
            ref={panelRef}
            className="table-sheet__panel copy-manual"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="sheet-close"
              aria-label="关闭复制窗口"
              onClick={closeManual}
            >
              ✕
            </button>
            <h2 className="copy-manual__title">复制内容</h2>
            <p className="copy-manual__hint">
              浏览器未允许自动复制，请长按或全选下方文本后复制。
            </p>
            <textarea
              id="manual-copy-text"
              className="copy-manual__text"
              value={manualText}
              readOnly
              rows={4}
              onFocus={(event) => event.currentTarget.select()}
            />
            <div className="copy-manual__actions">
              <button type="button" className="paper-btn" onClick={closeManual}>
                完成
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}