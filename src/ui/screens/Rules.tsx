import { ThemeSwitch } from '../theme/ThemeSwitch';
import { RulesContent } from '../components/RulesContent';
import { UI } from '../i18n/strings.zh';

export function Rules() {
  return (
    <div className="rules-page desk-scene">
      <header className="gt-top">
        <a className="gt-back" href="#/">
          ← {UI.backHome}
        </a>
        <div className="gt-room">{UI.rules}</div>
        <div className="gt-tools">
          <ThemeSwitch />
        </div>
      </header>

      <main className="rules-paper">
        <div className="rules-paper__head">
          <div className="rules-paper__eyebrow">HOW TO PLAY</div>
          <h1>{UI.rulesTitle}</h1>
          <p className="rules-paper__sub">2–4 人 · 一局 3–8 分钟 · 房间码联机</p>
        </div>
        <RulesContent />
      </main>
    </div>
  );
}
