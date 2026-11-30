import { useEffect } from 'react';
import type { RoundResult } from '../../core/types';
import type { TutorialStep } from '../../tutorial/controller';
import { getGoalProgress } from '../round-goal';

const STEP_COPY: Record<
  Exclude<TutorialStep, 6>,
  {
    title: string;
    body: string;
    why: string;
    primary: string;
    dismissOnly?: boolean;
  }
> = {
  1: {
    title: '先认牌桌',
    body: '上面是对手，中间是牌库和两个弃牌堆，下面是你的手牌；右下是本轮分数。先看一圈，再开始拿牌。',
    why: '本轮卡牌分到 7 就能宣言；总分先到 35 / 40 获胜。',
    primary: '开始',
  },
  2: {
    title: '先拿一张牌',
    body: '点牌库抽 2 张，留 1 张、弃 1 张；也可以直接取弃牌堆顶。弃掉的那张和弃牌堆顶会公开。',
    why: '先拿牌，才有机会凑对子；手牌越多，选择越多。',
    primary: '知道了',
    dismissOnly: true,
  },
  3: {
    title: '两张鱼 = 对子',
    body: '选两张同名牌，点“打对子”。鱼对会从牌库再抽 1 张；对子打出后仍在你的桌面，还是算分。',
    why: '对子不只是效果，还是一组分；打出去只是公开并触发效果。',
    primary: '知道了',
    dismissOnly: true,
  },
  4: {
    title: '分数在涨',
    body: '手牌和桌面的牌都算分；本轮卡牌分到 7，就能宣言。颜色奖励只在 LAST CHANCE 结算，先不用记。',
    why: '先看本轮分，不用急着算整局总分；右下同时显示总分目标。',
    primary: '下一步',
  },
  5: {
    title: '7 分，可以停手',
    body: 'STOP 立即结算，只计卡牌分；LAST CHANCE 让对手各补一回合，分最高拿卡牌分 + 颜色奖励。教学局先选 STOP。',
    why: 'STOP 稳，LAST CHANCE 搏；第一局先记住 STOP 就够了。',
    primary: '知道了',
    dismissOnly: true,
  },
};

export function TutorialCoach({
  step,
  anchor,
  onPrimary,
  onDismiss,
  onSkip,
}: {
  step: Exclude<TutorialStep, 6>;
  anchor: 'top' | 'bottom';
  onPrimary: () => void;
  onDismiss: () => void;
  onSkip: () => void;
}) {
  const copy = STEP_COPY[step];
  const handlePrimary = () => {
    if (copy.dismissOnly) {
      onDismiss();
      return;
    }
    onPrimary();
  };

  return (
    <aside
      className="tutorial-coach"
      data-anchor={anchor}
      role="region"
      aria-label={`教学 ${step} / 6：${copy.title}`}
      aria-live="polite"
    >
      <div className="tutorial-coach__head">
        <span className="tutorial-coach__count">{step} / 6</span>
        <b>{copy.title}</b>
        <button type="button" className="tutorial-coach__skip" onClick={onSkip}>
          跳过
        </button>
      </div>
      <p className="tutorial-coach__body">{copy.body}</p>
      <p className="tutorial-coach__why">为什么：{copy.why}</p>
      <div className="tutorial-coach__foot">
        <span>只教这一步，不锁其他操作</span>
        <button type="button" className="tutorial-coach__primary" onClick={handlePrimary}>
          {copy.primary}
        </button>
      </div>
    </aside>
  );
}

export function useTutorialSpotlight(step: TutorialStep) {
  useEffect(() => {
    const clear = () => {
      document
        .querySelectorAll('.gt-tutorial-spot')
        .forEach((element) => element.classList.remove('gt-tutorial-spot'));
    };
    const apply = () => {
      clear();
      const selectors =
        step === 2
          ? ['.gt-deck']
          : step === 3
            ? ['.gt-hand__item[data-card-id^="fish_"]', '.gt-act--duo']
            : step === 4
              ? ['.gt-score']
              : step === 5
                ? ['.gt-act--declare']
                : [];
      selectors.forEach((selector) => {
        document.querySelectorAll(selector).forEach((element) => {
          element.classList.add('gt-tutorial-spot');
        });
      });
    };
    apply();
    // 等 GameTable 的入场动画与阶段渲染落位后再补一次。
    const timer = window.setTimeout(apply, 360);
    return () => {
      window.clearTimeout(timer);
      clear();
    };
  }, [step]);
}

export function TutorialComplete({
  result,
  onStart,
  onReplay,
}: {
  result: RoundResult | null;
  onStart: () => void;
  onReplay: () => void;
}) {
  const entries = result?.entries ?? [];
  const human = entries[0];
  const target = getGoalProgress(0, 2).target;
  return (
    <div className="tutorial-complete" role="dialog" aria-modal="true" aria-label="教学完成">
      <div className="tutorial-complete__scrim" />
      <div className="tutorial-complete__card">
        <div className="tutorial-complete__head">
          <span className="tutorial-complete__stamp">STOP</span>
          <h2>这一轮怎么算</h2>
        </div>
        <p className="tutorial-complete__body">
          亮牌后按收集、对子、倍率、美人鱼算分；本轮分加到总分。先到 {target} 分获胜。
        </p>
        <div className="tutorial-complete__rows">
          {entries.map((entry) => (
            <div className="tutorial-complete__row" key={entry.seat}>
              <div className="tutorial-complete__name">
                <b>{entry.name}</b>
                <span>
                  本轮 {entry.total} 分 · 总分 {entry.scoreAfter}/{target}
                </span>
              </div>
              <div className="tutorial-complete__chips">
                <span>收集 +{entry.breakdown.collection}</span>
                <span>对子 +{entry.breakdown.pairs}</span>
                <span>美人鱼 +{entry.breakdown.mermaids}</span>
                {entry.breakdown.multipliers > 0 && (
                  <span>倍率 +{entry.breakdown.multipliers}</span>
                )}
                <span>颜色 {result?.reason === 'last-chance' ? `+${entry.breakdown.colorBonus}` : '本轮不发'}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="tutorial-complete__learned">
          <b>你学会了</b>
          <span>拿牌</span>
          <span>打对子</span>
          <span>宣言</span>
          <span>看结算</span>
        </div>
        {human && human.total < 7 && (
          <p className="tutorial-complete__note">本轮卡牌分没有达到 7 分，真实对局里需要继续拿牌。</p>
        )}
        <div className="tutorial-complete__actions">
          <button type="button" className="tutorial-complete__primary" onClick={onStart}>
            开始第一局
          </button>
          <button type="button" className="tutorial-complete__ghost" onClick={onReplay}>
            再看一遍
          </button>
        </div>
      </div>
    </div>
  );
}