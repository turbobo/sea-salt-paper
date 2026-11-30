import { useEffect, useState } from 'react';
import { GameTable } from './GameTable';
import { StealRitualLesson } from './StealRitualLesson';
import { useGameView } from '../hooks/useGameView';
import {
  StealLessonCoach,
  useStealLessonSpotlight,
} from '../components/StealLessonCoach';
import {
  createStealLessonController,
  type StealLessonStep,
} from '../../tutorial/steal-controller';

type StealLessonMode = 'random' | 'veil' | 'open';

function go(hash: string) {
  window.location.hash = hash;
}

const LESSONS: Array<{
  mode: StealLessonMode;
  title: string;
  copy: string;
  meta: string;
}> = [
  {
    mode: 'random',
    title: '随机偷牌',
    copy: '打出鲨鱼 + 游泳者，选一名对手，随机拿走 1 张。',
    meta: '2 分钟 · 目标与隐私',
  },
  {
    mode: 'veil',
    title: '牌背仪式',
    copy: '先当偷牌者，再当被偷者；练习整理、封牌、悬起与确认。',
    meta: '3 分钟 · 双角色',
  },
  {
    mode: 'open',
    title: '明牌仪式',
    copy: '同样的双角色流程，但双方都能看到牌面，适合熟人局。',
    meta: '3 分钟 · 双角色',
  },
];

function StealLessonMenu({ onPick, onExit }: {
  onPick: (mode: StealLessonMode) => void;
  onExit: () => void;
}) {
  return (
    <div className="steal-lesson-menu">
      <header className="steal-lesson-menu__top">
        <button type="button" className="gt-back gt-back--button" onClick={onExit}>
          ← 返回大厅
        </button>
        <span>偷牌教学</span>
      </header>
      <main className="steal-lesson-menu__main">
        <div className="steal-lesson-menu__eyebrow">STEAL · LESSON 02</div>
        <h1>偷牌第二课</h1>
        <p className="steal-lesson-menu__lead">
          先选一种规则练习。随机模式教目标和隐私；牌背/明牌模式会分别体验偷牌者和被偷者。
        </p>
        <div className="steal-lesson-menu__cards">
          {LESSONS.map((lesson) => (
            <button
              key={lesson.mode}
              type="button"
              className={`steal-lesson-card${lesson.mode === 'random' ? ' is-random' : ''}`}
              onClick={() => onPick(lesson.mode)}
            >
              <span className="steal-lesson-card__meta">{lesson.meta}</span>
              <b>{lesson.title}</b>
              <small>{lesson.copy}</small>
              <span className="steal-lesson-card__arrow" aria-hidden="true">→</span>
            </button>
          ))}
        </div>
        <a className="steal-lesson-menu__back" href="#/">
          返回大厅
        </a>
      </main>
    </div>
  );
}

function RandomStealLesson({ onExit }: { onExit: () => void }) {
  const [controller] = useState(createStealLessonController);
  const [step, setStep] = useState<StealLessonStep>(1);
  const view = useGameView(controller.session);

  const stealEffect = view.privateState.lastEffect;
  useEffect(() => {
    if (step !== 1 || stealEffect?.type !== 'steal') {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      controller.setStep(2);
      setStep(2);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [controller, step, stealEffect?.type]);

  useStealLessonSpotlight(step);

  const focusPair = () => {
    document
      .querySelector<HTMLElement>('.gt-hand__item[data-card-id^="shark_"]')
      ?.focus({ preventScroll: true });
  };

  return (
    <GameTable
      session={controller.session}
      title="偷牌教学 · 随机"
      skipExitGuard
      tutorialMode
      tutorialCoach={
        <StealLessonCoach
          step={step}
          onPrimary={() => {
            if (step === 1) {
              focusPair();
              return;
            }
            go('#/solo');
          }}
          onSkip={onExit}
        />
      }
      onExit={onExit}
    />
  );
}

export function StealTutorialScreen() {
  const [mode, setMode] = useState<StealLessonMode | null>(null);

  if (!mode) {
    return <StealLessonMenu onPick={setMode} onExit={() => go('#/')} />;
  }
  if (mode === 'random') {
    return <RandomStealLesson onExit={() => go('#/')} />;
  }
  return (
    <StealRitualLesson
      reveal={mode}
      onExit={() => go('#/')}
      onComplete={() => go('#/solo')}
    />
  );
}
