import { getPhaseView, type DemoPhase } from '../screens/game-table-demo';

export function ActionBar({ phase }: { phase: DemoPhase }) {
  const view = getPhaseView(phase);

  if (view.primaryAction === 'wait') {
    return (
      <div className="gt-actions">
        <button type="button" className="paper-btn" disabled>
          等待 {view.waitingFor}…
        </button>
      </div>
    );
  }

  if (view.primaryAction === 'end-last-chance') {
    return (
      <div className="gt-actions">
        <button type="button" className="paper-btn paper-btn--seal">
          结束最后回合
        </button>
      </div>
    );
  }

  return (
    <div className="gt-actions">
      <button type="button" className="paper-btn paper-btn--ghost">
        取弃牌堆
      </button>
      <button type="button" className="paper-btn">
        抽 2 选 1
      </button>
      <button type="button" className="paper-btn paper-btn--seal" disabled={!view.canDeclare}>
        宣言 8 分
      </button>
    </div>
  );
}
