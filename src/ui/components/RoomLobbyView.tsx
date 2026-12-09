import type { ReactNode } from 'react';
import { ThemeSwitch } from '../theme/ThemeSwitch';
import { BackControl } from './PageFrame';

export function RoomPage({
  title,
  eyebrow,
  lead,
  children,
  className,
  paperClassName,
}: {
  title: string;
  eyebrow: string;
  lead: string;
  children: ReactNode;
  className?: string;
  paperClassName?: string;
}) {
  return (
    <div className={`lan-page room-page desk-scene${className ? ` ${className}` : ''}`}>
      <header className="gt-top">
        <BackControl />
        <div className="gt-room">{title}</div>
        <div className="gt-tools">
          <ThemeSwitch />
        </div>
      </header>
      <main className={`lan-paper${paperClassName ? ` ${paperClassName}` : ''}`}>
        <div className="lan-head">
          <div className="lan-eyebrow">{eyebrow}</div>
          <h1>{title}</h1>
          <p>{lead}</p>
        </div>
        {children}
      </main>
    </div>
  );
}