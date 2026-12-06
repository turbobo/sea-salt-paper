import { PageFrame } from '../components/PageFrame';
import { RulesContent } from '../components/RulesContent';
import { UI } from '../i18n/strings.zh';

export function Rules() {
  return (
    <PageFrame title={UI.rules} wide>
      <div className="screen-card">
        <RulesContent />
      </div>
    </PageFrame>
  );
}
