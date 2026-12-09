import { useEffect, useRef, useState } from 'react';
import { UI } from '../i18n/strings.zh';

export function HomeMenu() {
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        if (menuRef.current?.contains(document.activeElement)) {
          triggerRef.current?.focus();
        }
      }
    };
    document.addEventListener('click', onOutsideClick, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onOutsideClick, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <div ref={menuRef} className="home-menu">
      <button
        ref={triggerRef}
        type="button"
        className="home-menu__trigger"
        aria-label="大厅菜单"
        aria-expanded={open}
        aria-controls="home-menu-panel"
        onClick={() => setOpen((current) => !current)}
      >
        <span className="home-menu__icon" aria-hidden="true">
          <span />
        </span>
      </button>
      <nav
        id="home-menu-panel"
        className="home-menu__panel"
        aria-label="大厅导航"
        hidden={!open}
      >
        <a href="#/rules" onClick={close}>
          {UI.viewRules}
        </a>
        <a href="#/history" onClick={close}>
          战绩回顾
        </a>
        {import.meta.env.DEV && (
          <>
            <a href="#/table" onClick={close}>
              {UI.tablePreview}
            </a>
            <a href="#/dev/cards" onClick={close}>
              {UI.devCardsLink}
            </a>
          </>
        )}
      </nav>
    </div>
  );
}