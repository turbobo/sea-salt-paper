import { useEffect } from 'react';

export type RitualLessonStep = 1 | 2 | 3 | 4;

const COPY: Record<
  RitualLessonStep,
  { title: string; body: string; why: string; primary: string }
> = {
  1: {
    title: '先当偷牌者',
    body: '选中鲨鱼 + 游泳者，打出后选一名对手；对方整理并封牌后，你才能悬起并确认。整理时注意金色落点章与虚线箭头：那是刚换的位置，换牌记录可以回看。',
    why: '牌背：你只看牌背，被偷者看牌面；换位只公开位置，不公开牌面。',
    primary: '去选牌',
  },
  2: {
    title: '偷牌者视角完成',
    body: '你从对手手里拿到 1 张，牌面只有你们两人看到。现在换你当被偷者，先整理再封牌。',
    why: '被偷者无法拒绝，只能用整理顺序和表情增加互动。',
    primary: '换你被偷',
  },
  3: {
    title: '现在你是被偷者',
    body: '对方已经打出鲨鱼 + 游泳者。整理顺序后封牌；每次换位都会留下落点章与记录，封牌后收起，对方只能看到牌背。',
    why: '封牌不是拒绝，只是仪式流程；超时会自动封牌。',
    primary: '开始整理',
  },
  4: {
    title: '双角色练习完成',
    body: '你体验了偷牌者和被偷者：谁看得到牌面、封牌/悬起/确认的顺序都知道了。',
    why: '牌面只给双方；旁观者只看到动作和手牌数变化。',
    primary: '完成',
  },
};

export function StealRitualLessonCoach({
  step,
  onPrimary,
  onSkip,
}: {
  step: RitualLessonStep;
  onPrimary: () => void;
  onSkip: () => void;
}) {
  const copy = COPY[step];
  return (
    <aside
      className="tutorial-coach"
      role="region"
      aria-label={`偷牌仪式教学 ${step} / 4：${copy.title}`}
      aria-live="polite"
    >
      <div className="tutorial-coach__head">
        <span className="tutorial-coach__count">{step} / 4</span>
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

export function useStealRitualSpotlight(step: RitualLessonStep) {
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
