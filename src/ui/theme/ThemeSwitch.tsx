import { useEffect, useRef, useState } from 'react';
import { SKINS, type ThemeMode } from './themes';
import { setThemeMode, useResolvedSkin, useThemeMode } from './theme-store';
import { CardView } from '../components/CardView';
import { UI } from '../i18n/strings.zh';

interface ThemeOption {
  id: ThemeMode;
  label: string;
  desc: string;
}

export function ThemeSwitch({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const mode = useThemeMode();
  const resolved = useResolvedSkin();
  const [open, setOpen] = useState(() => {
    if (defaultOpen) {
      return true;
    }
    try {
      return new URLSearchParams(window.location.search).get('theme') === 'open';
    } catch (error) {
      return false;
    }
  });
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onOutsideClick = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('click', onOutsideClick, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('click', onOutsideClick, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const systemDesc = `${UI.themeCurrent}：${SKINS[resolved].label}（${resolved === 'paper' ? UI.systemLight : UI.systemDark}）`;
  const options: ThemeOption[] = [
    { id: 'system', label: UI.themeSystem, desc: systemDesc },
    { id: 'paper', label: SKINS.paper.label, desc: SKINS.paper.description },
    { id: 'deep', label: SKINS.deep.label, desc: SKINS.deep.description },
  ];

  return (
    <div className="theme-switch" ref={wrapRef}>
      <button
        type="button"
        className="theme-switch__trigger"
        aria-label={UI.theme}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((value) => !value)}
      >
        ◐
      </button>
      {open && (
        <div className="theme-switch__panel" role="radiogroup" aria-label={UI.theme}>
          <h2 className="theme-switch__title">{UI.theme}</h2>
          <p className="theme-switch__hint">{UI.themeHint}</p>
          {options.map((option) => {
            const previewSkin = option.id === 'system' ? resolved : option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={mode === option.id}
                className="theme-option"
                onClick={() => setThemeMode(option.id)}
              >
                <span
                  className={`theme-option__preview ${
                    option.id === 'system' ? 'theme-option__preview--split' : ''
                  }`}
                  data-skin={previewSkin}
                  aria-hidden="true"
                >
                  <CardView type="shell" color="lightOrange" size="mini" compact num="" />
                </span>
                <span className="theme-option__text">
                  <span className="theme-option__name">{option.label}</span>
                  <span className="theme-option__desc">{option.desc}</span>
                </span>
                <span className="theme-option__check" aria-hidden="true">
                  ✓
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
