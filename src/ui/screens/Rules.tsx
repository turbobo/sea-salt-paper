import { PageFrame } from '../components/PageFrame';
import { RulesContent } from '../components/RulesContent';
import { UI } from '../i18n/strings.zh';

export function Rules() {
  return (
    <PageFrame title={UI.rulesTitle} wide>
      <div className="rules-paper">
        <div className="rules-paper__head">
          <div className="rules-paper__eyebrow">HOW TO PLAY</div>
          <p className="rules-paper__sub">2–4 人 · 一局 3–8 分钟 · 房间码联机</p>
        </div>
        <RulesContent catalog />
      </div>
    </PageFrame>
  );
}
