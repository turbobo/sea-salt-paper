import type { ReactNode } from 'react';
import { UI } from '../i18n/strings.zh';
import { ThemeSwitch } from '../theme/ThemeSwitch';

export function BackControl({
  onBack,
  label = UI.backHome,
}: {
  onBack?: () => void;
  label?: string;
}) {
  const content = (
    <>
      <span aria-hidden="true">←</span>
      {label}
    </>
  );
  return onBack ? (
    <button type="button" className="screen-back" onClick={onBack}>
      {content}
    </button>
  ) : (
    <a className="screen-back" href="#/">
      {content}
    </a>
  );
}

export function PageFrame({
  title,
  children,
  onBack,
  backLabel,
  wide = false,
  className,
}: {
  title: string;
  children: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  wide?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`screen-page desk-scene${wide ? ' screen-page--wide' : ''}${className ? ` ${className}` : ''}`}
    >
      <header className="screen-page__top">
        <BackControl onBack={onBack} label={backLabel} />
        <ThemeSwitch />
      </header>
      <main className="screen-page__main">
        <h1 className="screen-page__title">{title}</h1>
        {children}
      </main>
    </div>
  );
}