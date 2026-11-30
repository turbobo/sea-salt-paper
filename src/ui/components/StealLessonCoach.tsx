import { useEffect } from 'react';
import type { StealLessonStep } from '../../tutorial/steal-controller';

const COPY: Record<
  StealLessonStep,
  { title: string; body: string; why: string; primary: string }
> = {
  1: {
    title: '鲨鱼 + 游泳者 = 偷牌',
    body: '这两张不是同名牌，但能组成偷牌对子。选中它们，点「打对子」，再从两名对手里选一个目标。',
    why: '随机偷 1 张；偷到的牌只有你和被偷者知道。',
    primary: '去选牌',
  },
  2: {
    title: '偷完看隐私',
    body: '结果条带会显示你偷到的牌，被偷者也能看到。其他玩家只看到你打出了偷牌对子，以及双方手牌数变化。',
    why: '牌面不进入公开日志；旁观者看不到牌面。',
    primary: '完成',
  },
};

export function StealLessonCoach({
  step,
  onPrimary,
  onSkip,
}: {
  step: StealLessonStep;
  onPrimary: () => void;
  onSkip: () => void;
}) {
  const copy = COPY[step];
  return (
    <aside
      className="tutorial-coach"
      role="region"
      aria-label={`偷牌教学 ${step} / 2：${copy.title}`}
      aria-live="polite"
    >
      <div className="tutorial-coach__head">
        <span className="tutorial-coach__count">{step} / 2</span>
        <b>{copy.title}</b>
        <button type="button" className="tutorial-coach__skip" onClick={onSkip}>
          跳过
        </button>
      </div>
      <p className="tutorial-coach__body">{copy.body}</p>
      <p className="tutorial-coach__why">为什么：{copy.why}</p>
      <div className="tutorial-coach__foot">
        <span>只教这一步，不锁其他操作</span>
        <button type="button" className="tutorial-coach__primary" onClick={onPrimary}>
          {copy.primary}
        </button>
      </div>
    </aside>
  );
}

export function useStealLessonSpotlight(step: StealLessonStep) {
  useEffect(() => {
    const clear = () => {
      document
        .querySelectorAll('.gt-tutorial-spot')
        .forEach((element) => element.classList.remove('gt-tutorial-spot'));
    };
    clear();
    if (step !== 1) {
      return clear;
    }
    const apply = () => {
      document
        .querySelectorAll(
          '.gt-hand__item[data-card-id^="shark_"], .gt-hand__item[data-card-id^="swimmer_"]',
        )
        .forEach((element) => element.classList.add('gt-tutorial-spot'));
    };
    apply();
    const timer = window.setTimeout(apply, 360);
    return () => {
      window.clearTimeout(timer);
      clear();
    };
  }, [step]);
}
