import { useEffect, useState } from 'react';
import { GameTable } from './GameTable';
import { useGameView } from '../hooks/useGameView';
import {
  StealLessonCoach,
  useStealLessonSpotlight,
} from '../components/StealLessonCoach';
import {
  createStealLessonController,
  type StealLessonStep,
} from '../../tutorial/steal-controller';

function go(hash: string) {
  window.location.hash = hash;
}

export function StealTutorialScreen() {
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
      title="偷牌教学"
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
          onSkip={() => go('#/')}
        />
      }
      onExit={() => go('#/')}
    />
  );
}
